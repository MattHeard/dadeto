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

/** @typedef {{ok:true,value:SectionData}|{ok:false,error:string}} SectionPatch */
/** @typedef {{get(key:'getData'):(()=>SectionData)|undefined, get(key:'setLocalTemporaryData'):((data:SectionData)=>void)|undefined}} SectionSetterEnv */

/**
 * @param {string} section Data section to update.
 * @param {{parse:(input:string)=>SectionPatch, clone:(data:SectionData)=>SectionData, merge:(current:unknown,patch:SectionData)=>SectionData}} operations Section operations.
 * @returns {(input:string,env:SectionSetterEnv)=>string} Setter for the selected section.
 */
export function bindSectionSetter(section, operations) {
  return (input, env) => {
    const parsed = operations.parse(input);
    if (!parsed.ok) return parsed.error;
    const read = env.get('getData');
    const write = env.get('setLocalTemporaryData');
    try {
      const data = operations.clone(typeof read === 'function' ? read() : {});
      const current = data[section];
      data[section] = operations.merge(current, parsed.value);
      if (typeof write === 'function') write(data);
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
