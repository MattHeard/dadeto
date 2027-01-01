import { LAB_CONTENT } from './content.js';
import { EVALUATION_CASES } from './evaluationContent.js';
import { recordFromKeys } from './recordFromKeys.js';

/** @typedef {{checkpoint:number,inputs:Record<string,string|number>,status:'pass'|'finding'|'investigated'|'retest'}} Evidence */
/** @typedef {Record<string,Record<string,Evidence|null>>} Logs */
/** @typedef {{research:Record<string,number>,programs:Record<string,{settings:Record<string,string>}>,data:string}} Research */
/** @typedef {Research & {evaluations:Logs}} Ledger */
/** @typedef {Ledger & {focus:string,testingBudget:number}} Inspection */
/** @typedef {Inspection & {evaluated:Record<string,number>,teams:{safety:number},cash:number,risk:number}} TestLab */
/** @typedef {{verb:'probe'|'investigate'|'fix',id:string}} TestOrder */

/**
 * Capture only a probe's dependencies, retaining unrelated evidence after training.
 * @param {Research} lab Current ledger.
 * @param {string} project Program identity.
 * @param {string} id Authored case identity.
 * @returns {Record<string,string|number>} Comparable research inputs.
 */
export function inputs(lab, project, id) {
  /** @type {Record<string,string|number>} */
  const values = {
    ...lab.programs[project].settings,
    progress: lab.research[project],
    data: lab.data,
  };
  return Object.fromEntries(
    EVALUATION_CASES[project][id].dependencies.map(
      (/** @type {string} */ key) => [key, values[key]]
    )
  );
}

/**
 * Create independent evidence logs without pretending untested work passed.
 * @returns {Logs} Per-program test records.
 */
export function createEvaluations() {
  return Object.fromEntries(
    Object.entries(EVALUATION_CASES).map(([project, cases]) => [
      project,
      recordFromKeys(Object.keys(cases), () => null),
    ])
  );
}

/**
 * Identify stale work independently of its historical checkpoint number.
 * @param {Ledger} lab Lab.
 * @param {string} project Program.
 * @param {string} id Authored probe.
 * @returns {string} Untested, stale, pass, finding, investigated or retest.
 */
export function evaluationStatus(lab, project, id) {
  const evidence = lab.evaluations[project][id];
  if (!evidence) return 'untested';
  const expected = inputs(lab, project, id);
  for (const key of Object.keys(expected)) {
    if (evidence.inputs[key] !== expected[key]) return 'stale';
  }
  return evidence.status;
}

/**
 * Require representative, relevant passing evidence for every release.
 * @param {Ledger} lab Current ledger.
 * @param {string} project Program to release.
 * @returns {boolean} Whether all current representative cases passed.
 */
export function evaluationComplete(lab, project) {
  return Object.keys(EVALUATION_CASES[project]).every(
    id => evaluationStatus(lab, project, id) === 'pass'
  );
}

/**
 * Derive an authored, deterministic finding from actual research choices.
 * @param {Inspection} lab Lab.
 * @param {string} id Representative case category.
 * @returns {boolean} Whether the unpatched probe fails.
 */
function fails(lab, id) {
  const settings = lab.programs[lab.focus].settings;
  if (id === 'reliability')
    return (
      lab.research[lab.focus] < LAB_CONTENT.projects[lab.focus].milestones.pilot
    );
  if (id === 'rights') return lab.data === 'scraped';
  return (
    settings.oversight === 'autonomous' ||
    settings.specialization === 'autonomous'
  );
}

/**
 * Apply one test action after all rejection conditions have been checked.
 * @param {TestLab} lab Mutable cloned lab.
 * @param {string} verb Probe, investigate or fix.
 * @param {string} id Authored case.
 * @returns {string} Sable's result.
 */
function perform(lab, verb, id) {
  const project = lab.focus;
  const old = lab.evaluations[project][id];
  if (verb === 'probe') {
    const repaired = evaluationStatus(lab, project, id) === 'retest';
    lab.evaluations[project][id] = {
      checkpoint: lab.research[project],
      inputs: inputs(lab, project, id),
      status: !repaired && fails(lab, id) ? 'finding' : 'pass',
    };
    if (
      /** @type {Evidence} */ (lab.evaluations[project][id]).status === 'pass'
    )
      lab.risk = Math.max(0, lab.risk - 2);
  } else {
    /** @type {Evidence} */ (old).status =
      verb === 'investigate' ? 'investigated' : 'retest';
  }
  if (evaluationComplete(lab, project))
    lab.evaluated[project] = lab.research[project];
  else lab.evaluated[project] = 0;
  return `${EVALUATION_CASES[project][id].name}: ${/** @type {Evidence} */ (lab.evaluations[project][id]).status}. ${lab.testingBudget}/6 testing capacity remains. Inspection is free.`;
}

/**
 * Execute bounded testing operations without a blanket sign-off shortcut.
 * @param {TestLab} lab Mutable planning clone.
 * @param {TestOrder} order Parsed evaluation instruction.
 * @returns {string} Accepted result or unchanged-order rejection.
 */
export function evaluationOrder(lab, order) {
  const { verb, id } = order;
  if (!lab.teams.safety) return 'Assign a safety specialist first.';
  if (!lab.research[lab.focus])
    return 'No checkpoint exists. End a research shift first.';
  const status = evaluationStatus(lab, lab.focus, id);
  if (
    verb === 'probe' &&
    (status === 'pass' || status === 'finding' || status === 'investigated')
  )
    return 'This probe is already recorded. Investigate findings before repair; retest only after a fix or relevant change.';
  if (
    verb !== 'probe' &&
    status !== (verb === 'investigate' ? 'finding' : 'investigated')
  )
    return 'Investigate a current finding before fixing it. A fix still requires a retest.';
  const definition = EVALUATION_CASES[lab.focus][id];
  const cost = verb === 'fix' ? 4 : definition.cost;
  const capacity =
    verb === 'probe' ? definition.capacity : verb === 'fix' ? 3 : 1;
  if (lab.cash < cost) return `Need ${cost}k credits. Test rejected.`;
  if (lab.testingBudget < capacity)
    return `Need ${capacity} testing capacity. End shift restores six; findings persist.`;
  lab.cash -= cost;
  lab.testingBudget -= capacity;
  return perform(lab, verb, id);
}

/**
 * Present free authored causes, evidence and costs before a paid action.
 * @param {Inspection} lab Current ledger.
 * @param {string} id Case selected at Sable's terminal.
 * @returns {{text:string}[]} Readable inspection pages.
 */
export function evaluationPages(lab, id) {
  const test = EVALUATION_CASES[lab.focus][id];
  const record = lab.evaluations[lab.focus][id];
  return [
    { text: `Sable: ${test.scene}` },
    {
      text: `Status: ${evaluationStatus(lab, lab.focus, id)}. Recorded checkpoint: ${record?.checkpoint || 'none'}. Relevant inputs: ${test.dependencies.join(', ')}. Unrelated training keeps completed work.`,
    },
    { text: test.failure },
    {
      text: `Known unpatched result: ${fails(lab, id) ? 'finding' : 'pass'}. Calibration below the pilot milestone fails; scraped-data provenance fails; autonomous oversight or open autonomy fails the permission test. A current repaired case can pass its retest. Findings never resolve by waiting.`,
    },
    {
      text: `Probe 2k/2 capacity; investigate 2k/1; fix 4k/3. Every accepted operation costs one attention. Six testing capacity per shift; unused capacity does not carry over. Fixes never replace retesting. ${lab.testingBudget} capacity remains.`,
    },
  ];
}
