import { createCampaignAct } from '../../../../core/browser/game/neon-covenant/campaign.js';

/**
 * Read the two saved fields against the trusted calendar.
 * @param {unknown} raw Saved act marker.
 * @param {number} shift Current campaign day.
 * @returns {{ok:true,value:ReturnType<typeof createCampaignAct>} | {ok:false,error:'act'}} Canonical marker or a save error.
 */
export function parseCampaignAct(raw, shift) {
  const expected = createCampaignAct(shift);
  const fields = /** @type {{id?:unknown,enteredShift?:unknown} | null} */ (
    raw
  );
  if (
    fields?.id === expected.id &&
    fields.enteredShift === expected.enteredShift &&
    Object.keys(fields).length === 2
  ) {
    return { ok: true, value: expected };
  }
  return { ok: false, error: 'act' };
}

/** @typedef {{world?: {day?:number},lab?:{rulesVersion?:number,campaignAct?:ReturnType<typeof createCampaignAct>},toast?:string}} SavedCampaign */

/**
 * Upgrade rules-eight saves with a date-derived act and no invented history.
 * @param {SavedCampaign} state Portable campaign.
 * @returns {SavedCampaign} Rules-nine campaign or untouched input.
 */
export function migrateCampaignAct(state) {
  const day = state.world?.day ?? 0;
  if (
    state.lab?.rulesVersion !== 8 ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 29
  )
    return state;
  return {
    ...state,
    lab: { ...state.lab, rulesVersion: 9, campaignAct: createCampaignAct(day) },
    toast:
      'Campaign chapters unlocked. Your current shift and every prior ledger entry are preserved.',
  };
}
