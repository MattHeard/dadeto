/**
 * @param {{timestamp: string, jsonPayload: Record<string, any>}[]} entries Projected writing activity.
 * @param {string} observationDate UTC cohort date.
 * @param {string} cutoff Exclusive log cutoff.
 * @param {string} requestedIntent Writing intent.
 * @returns {object} Aggregate counts with identifiers removed.
 */
export function summarizeWritingObservations(
  entries,
  observationDate,
  cutoff,
  requestedIntent
) {
  if (!['start-story', 'write-story-page'].includes(requestedIntent)) {
    throw new TypeError('Expected start-story or write-story-page');
  }
  const windowStart = new Date(`${observationDate}T00:00:00Z`);
  if (
    Number.isNaN(Number(windowStart)) ||
    windowStart.toISOString().slice(0, 10) !== observationDate
  ) {
    throw new TypeError('Expected an observation date in YYYY-MM-DD format');
  }
  const windowEnd = new Date(Number(windowStart) + 86_400_000);
  const cutoffTime = new Date(cutoff);
  if (
    Number.isNaN(Number(cutoffTime)) ||
    cutoffTime < windowEnd ||
    cutoffTime.toISOString() !== cutoff
  ) {
    throw new TypeError(
      'Expected a UTC ISO cutoff at or after the end of the observation day'
    );
  }
  if (!Array.isArray(entries))
    throw new TypeError('Expected a JSON array of log entries');

  const stages = ['enqueue', 'process', 'render-variant'];
  if (requestedIntent === 'start-story') stages.push('render-contents');
  /**
   * @param {unknown} value Logged integer.
   * @returns {value is number} Whether the count is usable.
   */
  const isCount = value =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  /**
   * @param {unknown} value Opaque identifier.
   * @returns {value is string} Whether the identifier is a UUID.
   */
  const isUuid = value =>
    typeof value === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

  const outputMeters = [
    'objectsWritten',
    'htmlBytesWritten',
    'invalidationsAttempted',
    'invalidationsAccepted',
  ];
  const readMeters = ['pointLookups', 'queries', 'documentsReturned'];
  const attempts = new Map();
  for (const { timestamp, jsonPayload: event } of entries) {
    const loggedAt = new Date(timestamp);
    if (typeof timestamp !== 'string' || Number.isNaN(Number(loggedAt))) {
      throw new TypeError('Missing or invalid log timestamp');
    }
    if (loggedAt < windowStart || loggedAt >= cutoffTime) continue;
    const {
      event: eventName,
      schemaVersion,
      intentId,
      correlationId,
      attemptId,
      stage,
      writeCompleted,
      completed,
      elapsedMs,
      attemptedWrites,
      confirmedWrites,
    } = event;
    const readUsage = readMeters.map(meter => event[meter]);
    const hasReadUsage = readUsage.some(value => value !== undefined);
    const outputUsage = outputMeters.map(meter => event[meter]);
    const variantUsage =
      stage === 'render-variant' ? outputUsage.slice(0, 2) : [];
    const hasVariantUsage = variantUsage.some(value => value !== undefined);
    const hasOutputUsage = (
      stage === 'render-variant' ? outputUsage.slice(2) : outputUsage
    ).some(value => value !== undefined);
    const returned = stage === 'enqueue' ? writeCompleted : completed;
    const hasWrites =
      attemptedWrites !== undefined || confirmedWrites !== undefined;
    if (
      eventName !== 'dendrite.intent.observation' ||
      schemaVersion !== 1 ||
      intentId !== requestedIntent ||
      !stages.includes(stage) ||
      !isUuid(correlationId) ||
      !isUuid(attemptId) ||
      typeof returned !== 'boolean' ||
      !isCount(elapsedMs) ||
      (hasReadUsage &&
        (stage !== 'render-contents' || !readUsage.every(isCount))) ||
      (hasOutputUsage &&
        (stage !== 'render-contents' ||
          !outputUsage.every(isCount) ||
          event.invalidationsAccepted > event.invalidationsAttempted)) ||
      (hasVariantUsage && !variantUsage.every(isCount)) ||
      (hasWrites &&
        (!['process', 'render-variant'].includes(stage) ||
          !isCount(attemptedWrites) ||
          !isCount(confirmedWrites) ||
          confirmedWrites > attemptedWrites))
    ) {
      throw new TypeError('Invalid story creation observation');
    }
    const observation = {
      correlationId,
      stage,
      returned,
      elapsedMs,
      attemptedWrites,
      confirmedWrites,
      readUsage: hasReadUsage ? readUsage : null,
      variantUsage: hasVariantUsage ? variantUsage : null,
      outputUsage: hasOutputUsage ? outputUsage : null,
      inEnqueueWindow: stage === 'enqueue' && loggedAt < windowEnd,
    };
    const existing = attempts.get(attemptId);
    if (existing && JSON.stringify(existing) !== JSON.stringify(observation)) {
      throw new Error('Conflicting story observations for one attempt');
    }
    attempts.set(attemptId, observation);
  }

  /** @type {Map<string, Set<string>>} */
  const cohort = new Map();
  for (const observation of attempts.values()) {
    if (observation.inEnqueueWindow) {
      cohort.set(observation.correlationId, new Set());
    }
  }
  const totals = Object.fromEntries(
    stages.map(stage => [stage, { attempts: 0, returned: 0, elapsedMs: 0 }])
  );
  const indexOutputs = Object.fromEntries(
    outputMeters.map(meter => [meter, 0])
  );
  const indexReads = Object.fromEntries(readMeters.map(meter => [meter, 0]));
  let indexAttemptsWithoutReadCounts = 0;
  let indexAttemptsWithoutOutputCounts = 0;
  const variantOutputs = {
    attemptedWrites: 0,
    confirmedWrites: 0,
    objectsWritten: 0,
    htmlBytesWritten: 0,
    attemptsWithoutCounts: 0,
  };
  let attemptedProcessorWrites = 0;
  let confirmedProcessorWrites = 0;
  let processorAttemptsWithoutWriteCounts = 0;
  for (const observation of attempts.values()) {
    const {
      correlationId,
      stage,
      returned,
      elapsedMs,
      attemptedWrites,
      confirmedWrites,
    } = observation;
    const returnedStages = cohort.get(correlationId);
    if (
      !returnedStages ||
      (stage === 'enqueue' && !observation.inEnqueueWindow)
    )
      continue;
    totals[stage].attempts++;
    totals[stage].returned += Number(returned);
    totals[stage].elapsedMs += elapsedMs;
    if (returned) returnedStages.add(stage);
    if (stage === 'render-contents') {
      indexAttemptsWithoutReadCounts += Number(observation.readUsage === null);
      readMeters.forEach((meter, index) => {
        indexReads[meter] += observation.readUsage?.[index] ?? 0;
      });
      indexAttemptsWithoutOutputCounts += Number(
        observation.outputUsage === null
      );
      outputMeters.forEach((meter, index) => {
        indexOutputs[meter] += observation.outputUsage?.[index] ?? 0;
      });
    }
    if (stage === 'render-variant') {
      variantOutputs.attemptedWrites += attemptedWrites ?? 0;
      variantOutputs.confirmedWrites += confirmedWrites ?? 0;
      variantOutputs.objectsWritten += observation.variantUsage?.[0] ?? 0;
      variantOutputs.htmlBytesWritten += observation.variantUsage?.[1] ?? 0;
      variantOutputs.attemptsWithoutCounts += Number(
        observation.variantUsage === null || attemptedWrites === undefined
      );
    }
    if (stage === 'process') {
      attemptedProcessorWrites += attemptedWrites ?? 0;
      confirmedProcessorWrites += confirmedWrites ?? 0;
      processorAttemptsWithoutWriteCounts += Number(
        attemptedWrites === undefined
      );
    }
  }

  const withoutReturnedStage = Object.fromEntries(
    stages.map(stage => [
      stage,
      [...cohort.values()].filter(returned => !returned.has(stage)).length,
    ])
  );
  return {
    schemaVersion: 1,
    intentId: requestedIntent,
    observationDate,
    cutoff,
    submissions: cohort.size,
    withoutReturnedStage,
    stages: totals,
    variantOutputs,
    attemptedProcessorWrites,
    confirmedProcessorWrites,
    processorAttemptsWithoutWriteCounts,
    ...(requestedIntent === 'start-story' && {
      indexReads,
      indexAttemptsWithoutReadCounts,
      indexOutputs,
      indexAttemptsWithoutOutputCounts,
    }),
  };
}
