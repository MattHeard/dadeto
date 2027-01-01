import { LAB_CONTENT } from '../../../../core/browser/game/neon-covenant/content.js';
import {
  createDistress,
  WINDOW_LENGTH,
} from '../../../../core/browser/game/neon-covenant/distress.js';
import { migrateCampaignAct } from './campaign.js';

/** @typedef {import('../../../../core/browser/game/neon-covenant/distress.js').RescueState} RescueState */

/**
 * Read a historical shift in the playable calendar.
 * @param {unknown} day Saved shift.
 * @param {number} shift Current shift.
 * @returns {number|null} Historical shift or rejection.
 */
function readShift(day, shift) {
  const n = /** @type {number} */ (day);
  return Number.isInteger(n) && n >= 1 && n <= shift ? n : null;
}

/**
 * Recover a signed note by authored identifier without trusting saved terms.
 * @param {unknown} raw Saved financing.
 * @param {number} shift Current shift.
 * @returns {RescueState['rescueFinancing']|undefined} Signed note, no note, or invalid data.
 */
function readNote(raw, shift) {
  if (raw === null) return null;
  const note = /** @type {{id?:unknown,signedShift?:unknown}|undefined} */ (
    raw
  );
  if (!note) return undefined;
  const signedShift = readShift(note.signedShift, shift);
  if (
    signedShift === null ||
    Object.keys(note).length !== 2 ||
    typeof note.id !== 'string' ||
    !Object.hasOwn(LAB_CONTENT.rescueOffers, note.id)
  )
    return undefined;
  return { id: note.id, signedShift };
}

/**
 * Parse a portable intervention window and its financing together.
 * @param {unknown} raw Saved ledger.
 * @param {number} shift Current shift.
 * @returns {{ok:true,value:RescueState}|{ok:false,error:'distress'}} Canonical rescue state or rejection.
 */
export function parseDistress(raw, shift) {
  const failure = /** @type {const} */ ({ ok: false, error: 'distress' });
  const lab =
    /** @type {{distress?:Partial<RescueState['distress']>,rescueFinancing?:unknown}|null} */ (
      raw
    );
  const record = lab?.distress;
  if (!record || Object.keys(record).length !== 3) return failure;
  const rescueFinancing = readNote(lab.rescueFinancing, shift);
  if (rescueFinancing === undefined) return failure;
  const { status, shiftsRemaining } = record;
  if (status === 'clear') {
    if (record.openedShift !== null || shiftsRemaining !== 0) return failure;
    return { ok: true, value: { distress: createDistress(), rescueFinancing } };
  }
  const openedShift = readShift(record.openedShift, shift);
  if (openedShift === null) return failure;
  if (status === 'open') {
    const remaining = readShift(shiftsRemaining, WINDOW_LENGTH);
    if (remaining === null) return failure;
    return {
      ok: true,
      value: {
        distress: { status, openedShift, shiftsRemaining: remaining },
        rescueFinancing,
      },
    };
  }
  if (
    (status !== 'stabilized' && status !== 'expired') ||
    shiftsRemaining !== 0
  )
    return failure;
  return {
    ok: true,
    value: {
      distress: { status, openedShift, shiftsRemaining },
      rescueFinancing,
    },
  };
}

/** @typedef {Parameters<typeof migrateCampaignAct>[0] & {lab?:Partial<RescueState>}} PortableCampaign */

/**
 * Upgrade a rules-nine ledger without inventing distress or financing history.
 * @param {PortableCampaign} state Portable saved campaign.
 * @returns {PortableCampaign} Rules-ten campaign or untouched input.
 */
export function migrateDistress(state) {
  if (state.lab?.rulesVersion === 8) state = migrateCampaignAct(state);
  if (state.lab?.rulesVersion !== 9) return state;
  const migrated = {
    ...state,
    lab: {
      ...state.lab,
      rulesVersion: 10,
      distress: createDistress(),
      rescueFinancing: null,
    },
    toast:
      'Runway intervention is available if cash falls below zero. Existing balances and history are preserved.',
  };
  return migrated;
}
