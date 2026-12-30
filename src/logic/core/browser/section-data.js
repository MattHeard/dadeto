/** @typedef {Record<string,unknown>} SectionData */

/**
 * @param {unknown} value Candidate nested value.
 * @returns {value is SectionData} Whether to merge fields instead of replacing the value.
 */
export function isSectionRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {SectionData} target Current fields.
 * @param {SectionData} source Fields to apply.
 * @returns {SectionData} Updated record with arrays replaced in full.
 */
export function deepMerge(target, source) {
  const output = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const previous = target[key];
    output[key] =
      isSectionRecord(previous) && isSectionRecord(value)
        ? deepMerge(previous, value)
        : value;
  }
  return output;
}
