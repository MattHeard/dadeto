/** @typedef {import('../../../../types/atlas-journey').JourneyOptions} JourneyOptions */
/**
 * Parse the local JSON command's name/value arguments.
 * @param {string[]} args Command-line arguments.
 * @returns {{valid: true, options: JourneyOptions} | {valid: false, errors: [{code: 'unknown-option' | 'option-value-required' | 'duplicate-option' | 'bundle-and-author-required'}]}} Parsed options or usage error.
 */
export function parseAtlasResearchJourneyArgs(args) {
  const supported = new Set([
    '--bundle',
    '--author-id',
    '--design-id',
    '--agent-id',
    '--created-at',
  ]);
  /** @type {Partial<JourneyOptions> & Record<string, string>} */
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const name = args[index];
    const value = args[index + 1];
    if (!supported.has(name))
      return { valid: false, errors: [{ code: 'unknown-option' }] };
    if (!value || value.startsWith('--')) {
      return { valid: false, errors: [{ code: 'option-value-required' }] };
    }
    const key = name.slice(2).replaceAll('-', '_');
    if (options[key])
      return { valid: false, errors: [{ code: 'duplicate-option' }] };
    options[key] = value;
  }
  if (!options.bundle || !options.author_id) {
    return { valid: false, errors: [{ code: 'bundle-and-author-required' }] };
  }
  return { valid: true, options: /** @type {JourneyOptions} */ (options) };
}
