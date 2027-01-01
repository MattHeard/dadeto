import { LAB_CONTENT } from './content.js';

/** @typedef {{programs: Record<string, {milestones: string[]}>, deployed: string[], fulfilled: string[]}} SceneEvidence */
/** @typedef {typeof LAB_CONTENT.acts[number]} Act */

/** @type {Record<string, (lab: SceneEvidence, shift: number) => boolean>} */
const CHAPTER_SCENES = {
  prototype: lab =>
    Object.values(lab.programs).some(program =>
      program.milestones.includes('prototype')
    ),
  users: lab => lab.deployed.length > 0,
  sharedRecord: (lab, shift) => shift >= 14 && lab.fulfilled.length > 0,
};

/** @type {Record<string, string>} */
const SCENE_LABELS = {
  prototype: 'Ada / first prototype',
  users: 'Mae / first users',
  sharedRecord: 'Archive / ownership register',
};

/**
 * Resolve the authored act containing a campaign shift.
 * @param {number} shift Current 1-based shift.
 * @returns {Act} Authored act, clamped to the campaign bounds.
 */
export function actForShift(shift) {
  const bounded = Math.max(1, Math.min(28, shift));
  const acts = LAB_CONTENT.acts;
  return (
    acts.find(act => bounded >= act.startShift && bounded <= act.endShift) ||
    acts[0]
  );
}

/**
 * Create persistent identity for the act in which the campaign currently sits.
 * @param {number} shift Current 1-based shift.
 * @returns {{id: string, enteredShift: number}} Saved act marker.
 */
export function createCampaignAct(shift) {
  const act = actForShift(shift);
  return { id: act.id, enteredShift: act.startShift };
}

/**
 * Advance the act marker once when settlement crosses an authored boundary.
 * @param {{campaignAct?: {id: string}}} lab Settled mutable campaign ledger.
 * @param {number} nextShift Shift that becomes active after settlement.
 * @returns {{campaignAct: {id: string, enteredShift: number}, act: Act, changed: boolean}} Transition result.
 */
export function advanceCampaignAct(lab, nextShift) {
  const act = actForShift(nextShift);
  const campaignAct = createCampaignAct(nextShift);
  return {
    campaignAct,
    act,
    changed: lab.campaignAct?.id !== campaignAct.id,
  };
}

/**
 * List authored archive scenes unlocked by earned campaign evidence.
 * @param {SceneEvidence} lab Current ledger.
 * @param {number} shift Current 1-based shift.
 * @returns {string[]} Unlocked scene identifiers in authored order.
 */
export function availableChapterScenes(lab, shift) {
  return Object.entries(CHAPTER_SCENES)
    .filter(([, unlocked]) => unlocked(lab, shift))
    .map(([id]) => id);
}

/**
 * Resolve a compact authored name for an unlocked archive scene.
 * @param {string} id Authored scene identifier.
 * @returns {string} Visible handheld choice label.
 */
export function chapterSceneLabel(id) {
  return SCENE_LABELS[id] || 'Unknown chapter scene';
}
