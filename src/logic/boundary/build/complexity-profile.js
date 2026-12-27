/** @typedef {{start:number,end:number}|null} NormalizedLineRange */
/**
 * Decode a source and its optional method range.
 * @param {unknown} source Source candidate.
 * @param {{threshold?:number,lineRange?:{start?:string,end?:string}|null}} options Analysis settings.
 * @returns {{ok:true,source:string,threshold:number,lineRange:NormalizedLineRange}|{ok:false,error:Error}} Parsed settings or error.
 */
export function parseProfile(source, options) {
  if (typeof source !== 'string')
    return { ok: false, error: new TypeError('source must be a string') };
  const threshold = options.threshold ?? 2;
  const lineRange = normalizeLineRange(options.lineRange);
  if (lineRange instanceof Error) return { ok: false, error: lineRange };
  return { ok: true, source, threshold, lineRange };
}
/**
 * Normalize an optional CLI line range.
 * @param {{ start?: string, end?: string } | null | undefined} lineRange Candidate line range.
 * @returns {NormalizedLineRange|Error} Parsed line range, or null when omitted.
 */
function normalizeLineRange(lineRange) {
  if (!lineRange) {
    return null;
  }

  const start = Number.parseInt(String(lineRange.start ?? ''), 10);

  const end = Number.parseInt(String(lineRange.end ?? ''), 10);

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 1 ||
    end < start
  ) {
    return new Error(`Invalid line range: ${lineRange.start}:${lineRange.end}`);
  }

  return { start, end };
}

/**
 * Parse complexity profile CLI arguments.
 * @param {string[]} argv CLI arguments after the node/script pair.
 * @returns {Error|{ baselinePath: string, currentPath: string, options: { threshold: number, lineRange: { start: string | undefined, end: string | undefined } | null } }} Parsed arguments.
 */
export function parseArgs(argv) {
  /** @type {{ threshold: number, lineRange: { start: string | undefined, end: string | undefined } | null }} */
  const options = {
    threshold: 2,
    lineRange: null,
  };
  const positional = [];

  let skipNext = false;
  for (const index of Array.from({ length: argv.length }).keys()) {
    if (skipNext) {
      skipNext = false;
      continue;
    }
    const arg = argv[index];

    switch (arg) {
      case '--threshold': {
        const thresholdValue = argv[index + 1];
        options.threshold = Number.parseInt(thresholdValue, 10);
        skipNext = true;
        break;
      }
      case '--lines': {
        const lineArgument = argv[index + 1];
        const [start, end] = String(lineArgument ?? '').split(':');
        options.lineRange = { start, end };
        skipNext = true;
        break;
      }
      default:
        positional.push(arg);
        break;
    }
  }

  if (positional.length !== 2) {
    return new Error(
      'Usage: node src/build/complexity-profile.js [--threshold N] [--lines start:end] <baseline-file> <current-file>'
    );
  }

  if (!Number.isInteger(options.threshold) || options.threshold < 1) {
    return new Error(`Invalid threshold: ${String(options.threshold)}`);
  }

  return {
    baselinePath: positional[0],
    currentPath: positional[1],
    options,
  };
}
