import { mergeFields } from '../../core/browser/section-data.js';
/** @typedef {import('../../core/browser/section-data.js').SectionData} SectionData */

/**
 * @param {unknown} value Candidate nested value.
 * @returns {SectionData|undefined} Fields available for merging.
 */
export function parseSectionRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? /** @type {SectionData} */ (value)
    : undefined;
}

/**
 * @param {SectionData} target Existing fields.
 * @param {SectionData} source Fields with unknown nested values.
 * @returns {SectionData} Updated section.
 */
export function deepMerge(target, source) {
  return mergeFields(target, source, parseSectionRecord);
}

/**
 * @param {{ok:true,data:unknown}|{ok:false,message:string}} parsed JSON decoder result.
 * @returns {{ok:true,value:SectionData}|{ok:false,error:string}} Valid patch or user-facing message.
 */
export function parseSectionInput(parsed) {
  if (!parsed.ok) return { ok: false, error: parsed.message };
  const value = parseSectionRecord(parsed.data);
  if (!value)
    return { ok: false, error: 'Error: Input JSON must be a plain object.' };
  return { ok: true, value };
}
