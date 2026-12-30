/** @typedef {Record<string,unknown>} SectionData */

/**
 * @param {SectionData} target Current fields.
 * @param {SectionData} source Fields to apply.
 * @param {(value:unknown)=>SectionData|undefined} fields Extract mergeable fields.
 * @returns {SectionData} Updated record with arrays replaced in full.
 */
export function mergeFields(target, source, fields) {
  const output = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const previous = fields(target[key]);
    const patch = fields(value);
    output[key] =
      previous && patch ? mergeFields(previous, patch, fields) : value;
  }
  return output;
}
