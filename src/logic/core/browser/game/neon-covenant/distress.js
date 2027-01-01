import { LAB_CONTENT } from './content.js';

/** @typedef {{status:'clear'|'open'|'stabilized'|'expired',openedShift:number|null,shiftsRemaining:number}} Episode */
/** @typedef {{id:string,signedShift:number}} Note */
/** @typedef {{distress:Episode,rescueFinancing:Note|null}} RescueState */

export const WINDOW_LENGTH = 2;

/**
 * Create the durable record for a financial-distress episode.
 * @returns {{status: 'clear', openedShift: null, shiftsRemaining: number}} Clear initial state.
 */
export function createDistress() {
  return { status: 'clear', openedShift: null, shiftsRemaining: 0 };
}

/**
 * Apply one authored emergency note to an open distress episode.
 * @param {RescueState & {cash:number,debt:number,stakeholderStanding:Record<string,number>}} lab Mutable cloned ledger.
 * @param {string} id Authored offer identifier.
 * @param {number} shift Current playable shift.
 * @returns {string} Terms accepted or the exact rejection reason.
 */
export function rescueOrder(lab, id, shift) {
  const offer = LAB_CONTENT.rescueOffers[id];
  if (lab.distress.status !== 'open')
    return 'No distress window is open. No financing or ownership changes.';
  if (lab.rescueFinancing)
    return 'One rescue note is already signed. No further financing is available.';
  if (!offer) return 'Unknown financing offer. No ledger changes.';
  lab.cash += offer.advance;
  lab.debt += offer.repayment;
  for (const [stakeholder, change] of Object.entries(offer.standing))
    lab.stakeholderStanding[stakeholder] = Math.max(
      0,
      Math.min(100, lab.stakeholderStanding[stakeholder] + change)
    );
  lab.rescueFinancing = { id, signedShift: shift };
  return `${offer.name} signed: +${offer.advance}k now, ${offer.repayment}k due at shift 28. ${offer.ownership}`;
}

/**
 * Open, stabilize, or expire the two-settlement intervention window.
 * @param {{distress:Episode,cash:number}} lab Settled mutable ledger.
 * @param {number} nextShift Shift that would follow this settlement.
 * @param {string[]} report Mutable settlement report.
 * @returns {boolean} Whether the two-shift window expired while cash stayed negative.
 */
export function advanceDistress(lab, nextShift, report) {
  const record = lab.distress;
  if (lab.cash >= 0) {
    if (record.status === 'open') {
      lab.distress = { ...record, status: 'stabilized', shiftsRemaining: 0 };
      report.push('RUNWAY STABILIZED. The intervention window is closed.');
    }
    return false;
  }
  if (record.status === 'clear' || record.status === 'stabilized') {
    lab.distress = {
      status: 'open',
      openedShift: nextShift,
      shiftsRemaining: WINDOW_LENGTH,
    };
    report.push(
      `CASH BELOW ZERO. Emergency options remain for ${WINDOW_LENGTH} shifts before insolvency.`
    );
    return false;
  }
  if (record.status === 'expired') return true;
  const shiftsRemaining = Math.max(0, record.shiftsRemaining - 1);
  if (shiftsRemaining === 0) {
    lab.distress = { ...record, status: 'expired', shiftsRemaining };
    report.push('RESCUE WINDOW EXPIRED. Insolvency follows this report.');
    return true;
  }
  lab.distress = { ...record, shiftsRemaining };
  report.push(
    `DISTRESS: ${shiftsRemaining} intervention shift remains before insolvency.`
  );
  return false;
}

/**
 * Add the signed rescue's ownership consequence to a resolution epilogue.
 * @param {{rescueFinancing?: {id:string}|null}} lab Final campaign ledger.
 * @returns {string} Authored ownership consequence or no added paragraph.
 */
export function rescueConsequence(lab) {
  const id = lab.rescueFinancing?.id;
  return id ? LAB_CONTENT.rescueOffers[id].ownership : '';
}
