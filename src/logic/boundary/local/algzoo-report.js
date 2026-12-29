/**
 * @param {string[]} args CLI arguments after the script name.
 * @returns {{ok: true, value: string} | {ok: false, error: 'usage'}} Single report path.
 */
export function parseReportPath(args) {
  return args.length === 1
    ? { ok: true, value: args[0] }
    : { ok: false, error: 'usage' };
}

/**
 * Parse a stored document before applying the report-specific decoder.
 * @template T
 * @param {string} text File contents.
 * @param {(parsedInput: unknown) => T} decode Report decoder.
 * @returns {{ok: true, value: T} | {ok: false, error: 'json'}} Decoded document or syntax failure.
 */
export function parseReportDocument(text, decode) {
  let parsedInput;
  try {
    parsedInput = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json' };
  }
  return { ok: true, value: decode(parsedInput) };
}
