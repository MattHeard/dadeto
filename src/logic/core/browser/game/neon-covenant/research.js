import { LAB_CONTENT } from './content.js';
/** @typedef {{settings: Record<string,string>, milestones: string[]}} Program */
/** @typedef {{research:Record<string,number>}} Progress */
/** @typedef {{programs:Record<string,Program>, focus:string}} ActiveLab */
/** @typedef {typeof LAB_CONTENT.researchSettings[string][string]} Option */

const PROGRAMS = LAB_CONTENT.projects;

/**
 * Resolve a bounded setting from trusted authorship, not portable-save content.
 * @param {string} project Program identifier.
 * @param {string} axis Configuration dimension.
 * @returns {Record<string, Option>} Allowed choices, or an empty catalogue.
 */
export function researchOptions(project, axis) {
  if (axis === 'specialization') return PROGRAMS[project].specialties;
  if (Object.hasOwn(LAB_CONTENT.researchSettings, axis))
    return LAB_CONTENT.researchSettings[axis];
  return {};
}

/**
 * Derive earned training milestones without confusing training with deployment.
 * @param {string} id Program identifier.
 * @param {number} progress Saved research progress.
 * @returns {string[]} Earned prototype, pilot and release-readiness milestones.
 */
export function earned(id, progress) {
  return Object.entries(PROGRAMS[id].milestones)
    .filter(([, threshold]) => progress >= threshold)
    .map(([name]) => name);
}

/**
 * Reconstruct conservative defaults without rewriting an inherited ledger.
 * @param {Progress} lab Ledger with existing progress.
 * @returns {Record<string,Program>} Independent program records.
 */
export function createPrograms(lab) {
  return Object.fromEntries(
    Object.keys(PROGRAMS).map(id => [id, programRecord(id, lab)])
  );
}

/**
 * Initialize one program independently of its inherited financial records.
 * @param {string} id Authored program.
 * @param {Progress} lab Existing research ledger.
 * @returns {Program} Mutable settings and earned milestones.
 */
function programRecord(id, lab) {
  return {
    settings: {
      size: 'standard',
      hosting: 'local',
      specialization: Object.keys(PROGRAMS[id].specialties)[0],
      oversight: 'assisted',
    },
    milestones: earned(id, lab.research[id]),
  };
}

/**
 * Combine documented configuration factors for the active research program.
 * @param {ActiveLab} lab Persistent ledger.
 * @returns {{compute: number, pace: number, hazard: number, fee: number}} Operating effects.
 */
export function researchEffects(lab) {
  const settings = lab.programs[lab.focus].settings;
  const effects = { compute: 1, pace: 1, hazard: 0, fee: 0 };
  for (const [axis, value] of Object.entries(settings)) {
    const option = researchOptions(lab.focus, axis)[value];
    effects.compute *= option.compute;
    effects.pace *= option.pace;
    effects.hazard += option.hazard;
    effects.fee += option.fee;
  }
  return effects;
}

/**
 * Charge recurring hosting for every configured program, even when focus changes.
 * @param {ActiveLab} lab Persistent ledger.
 * @returns {number} Disclosed total hosting bill.
 */
export function hostingCost(lab) {
  return Object.values(lab.programs).reduce(
    (total, program) =>
      total +
      LAB_CONTENT.researchSettings.hosting[program.settings.hosting].fee,
    0
  );
}

/**
 * Commit one disclosed setting and invalidate only that program's sign-off.
 * @param {ActiveLab & {cash:number,evaluated:Record<string,number>}} lab Mutable order clone.
 * @param {{axis:string,value:string,option:Option}} choice Authored setting for this project.
 * @returns {string} Acceptance or rejection explanation.
 */
export function configureResearch(lab, choice) {
  const { axis, value, option } = choice;
  const program = lab.programs[lab.focus];
  if (program.settings[axis] === value)
    return 'This setting is already active.';
  const cost = option.cost;
  if (lab.cash < cost) return `Need ${cost}k credits. Setting rejected.`;
  lab.cash -= cost;
  program.settings[axis] = value;
  lab.evaluated[lab.focus] = 0;
  return `${option.name}: ${cost}k; hosting ${hostingCost(lab)}k each shift. Only this program needs renewed evaluation.`;
}

/**
 * Publish newly crossed milestones once, including several crossed in one shift.
 * @param {Progress & {programs:Record<string,Program>}} lab Settled research ledger.
 * @param {string[]} report Financial and research explanations.
 * @returns {void} Updates authored milestone records and the report.
 */
export function settleResearch(lab, report) {
  for (const id of Object.keys(PROGRAMS)) {
    const program = lab.programs[id];
    const milestones = earned(id, lab.research[id]);
    const newlyEarned = milestones.filter(
      name => !program.milestones.includes(name)
    );
    for (const name of newlyEarned)
      report.push(
        `${PROGRAMS[id].name}: ${name} training milestone reached. Evaluation is still required before deployment.`
      );
    program.milestones = milestones;
  }
}

/**
 * Report each program's distinct question and the next visible milestone.
 * @param {Progress & ActiveLab} lab Current ledger.
 * @returns {{text: string}[]} Authored identity and actual milestone explanations.
 */
export function researchPages(lab) {
  const id = lab.focus;
  const project = PROGRAMS[id];
  return [
    { text: project.identity },
    {
      text: `Training ${lab.research[id]}/${project.target}. Prototype ${project.milestones.prototype}, pilot ${project.milestones.pilot}, release-ready ${project.milestones.release}. Earned: ${lab.programs[id].milestones.join(', ') || 'none yet'}. A milestone never skips evaluation.`,
    },
    ...Object.entries(lab.programs[id].settings).map(([axis, value]) => ({
      text: `${axis}: ${researchOptions(id, axis)[value].name}. ${researchOptions(id, axis)[value].detail}`,
    })),
    {
      text: `Hosting bill ${hostingCost(lab)}k per shift across every configured program, including inactive projects. Changing one setting costs one attention plus its disclosed credits and invalidates only that program's evaluation.`,
    },
  ];
}
