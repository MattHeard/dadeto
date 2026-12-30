import { safeJsonParse, deepClone } from './browser-core.js';
import { parseSectionInput } from '../../logic/boundary/browser/section-input.js';
import {
  deepMerge,
  isSectionRecord,
} from '../../logic/core/browser/section-data.js';

/** @typedef {import('../../logic/core/browser/section-data.js').SectionData} SectionData */
/** @typedef {Map<string, (...args: never[]) => unknown>} SectionSetterEnv */

/**
 * @param {string} section Data section to update.
 * @returns {(input:string,env:SectionSetterEnv)=>string} Setter for the selected section.
 */
export function createSectionSetter(section) {
  return (input, env) => {
    const parsed = parseSectionInput(safeJsonParse(input));
    if (!parsed.ok) return parsed.error;
    const read = env.get('getData');
    const write = env.get('setLocalTemporaryData');
    try {
      const data = deepClone(
        /** @type {SectionData} */ (typeof read === 'function' ? read() : {})
      );
      const current = data[section];
      data[section] = deepMerge(
        isSectionRecord(current) ? current : {},
        parsed.value
      );
      if (typeof write === 'function')
        /** @type {(data:SectionData)=>void} */ (write)(data);
      const name = section.charAt(0).toUpperCase() + section.slice(1);
      return `Success: ${name} data deep merged.`;
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred.';
      return `Error updating ${section} data: ${detail}`;
    }
  };
}
export const setOutput = createSectionSetter('output');
export const setTemporary = createSectionSetter('temporary');
