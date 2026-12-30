import { isSectionRecord } from '../../core/browser/section-data.js';
/** @typedef {import('../../core/browser/section-data.js').SectionData} SectionData */

/**
 * @param {{ok:true,data:unknown}|{ok:false,message:string}} parsed JSON decoder result.
 * @returns {{ok:true,value:SectionData}|{ok:false,error:string}} Valid patch or user-facing message.
 */
export function parseSectionInput(parsed) {
  if (!parsed.ok) return { ok: false, error: parsed.message };
  if (!isSectionRecord(parsed.data))
    return { ok: false, error: 'Error: Input JSON must be a plain object.' };
  return { ok: true, value: parsed.data };
}
