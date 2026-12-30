import { safeJsonParse, deepClone } from '../core/browser/browser-core.js';
import { createSectionUpdater } from '../logic/boundary/browser/section-input.js';

/**
 * @param {string} section Data section to update.
 * @returns {ReturnType<typeof createSectionUpdater>} Setter using browser JSON utilities.
 */
export function createSectionSetter(section) {
  return createSectionUpdater(section, safeJsonParse, deepClone);
}
export const setOutput = createSectionSetter('output');
export const setTemporary = createSectionSetter('temporary');
