/**
 * Scope an attempt key to the verified author and bind it to normalized input.
 * @param {{hashUsageRequest?: (value: string) => string, randomUUID: () => string}} deps Submission dependencies.
 * @param {unknown} key Caller-supplied retry key.
 * @param {object} data Normalized persisted content.
 * @param {Array<string|null>} scope Namespaced authenticated identity.
 * @returns {{id: string, metadata?: {requestFingerprint: string}}|null} Submission identity.
 */
export function createSubmissionAttempt(deps, key, data, scope) {
  const hash = deps.hashUsageRequest;
  if (!hash) return { id: deps.randomUUID() };
  if (
    typeof key !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key)
  )
    return null;

  return {
    id: hash(JSON.stringify([...scope, key.toLowerCase()])),
    metadata: { requestFingerprint: hash(JSON.stringify(data)) },
  };
}
