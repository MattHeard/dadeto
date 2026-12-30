import {
  mergeFields,
  bindSectionSetter,
} from '../../core/browser/section-data.js';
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
function parseSectionInput(parsed) {
  if (!parsed.ok) return { ok: false, error: parsed.message };
  const value = parseSectionRecord(parsed.data);
  if (!value)
    return { ok: false, error: 'Error: Input JSON must be a plain object.' };
  return { ok: true, value };
}

/**
 * @param {string} section Name of the section being updated.
 * @param {(text:string)=>{ok:true,data:unknown}|{ok:false,message:string}} decode JSON decoder.
 * @param {(data:SectionData)=>SectionData} clone Isolate previously stored data.
 * @returns {ReturnType<typeof bindSectionSetter>} Section updater.
 */
export function createSectionUpdater(section, decode, clone) {
  return bindSectionSetter(section, {
    parse: input => parseSectionInput(decode(input)),
    clone,
    merge: (current, patch) =>
      deepMerge(parseSectionRecord(current) ?? {}, patch),
  });
}
