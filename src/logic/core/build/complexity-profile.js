import { PARSER_OPTIONS } from './parser-options.js';

/**
 * @typedef {{ name: string, lineStart: number, lineEnd: number, cyclomatic: number }} ComplexityMethod
 * @typedef {{ name: string, lineStart: number, lineEnd: number, cyclomatic: number, excess: number }} MethodProfile
 * @typedef {{ start: number, end: number } | null} NormalizedLineRange
 * @typedef {{ methods: ComplexityMethod[] }} ComplexityReport
 * @typedef {{ threshold: number, lineRange: NormalizedLineRange, methods: MethodProfile[], summary: Record<string, number> }} ComplexityProfile
 * @typedef {(source: string, options?: { threshold?: number, lineRange?: { start?: string, end?: string } | null }) => ComplexityProfile} BuildComplexityProfile
 */

/**
 * Check whether a method overlaps the requested line range.
 * @param {ComplexityMethod} method Method metric.
 * @param {NormalizedLineRange} lineRange Optional filter range.
 * @returns {boolean} True when the method should be included.
 */
function isMethodWithinRange(method, lineRange) {
  if (!lineRange) {
    return true;
  }

  return method.lineStart <= lineRange.end && method.lineEnd >= lineRange.start;
}

/**
 * Convert analyzer method output into a compact profile row.
 * @param {ComplexityMethod} method Method metric.
 * @param {number} threshold Warning threshold.
 * @returns {MethodProfile} Method profile.
 */
function toMethodProfile(method, threshold) {
  const excess = Math.max(method.cyclomatic - threshold, 0);

  return {
    name: method.name,
    lineStart: method.lineStart,
    lineEnd: method.lineEnd,
    cyclomatic: method.cyclomatic,
    excess,
  };
}

/**
 * Build method metrics after source and range normalization.
 * @param {{ analyzeModule: (source: string, options: object, parserOptions: object) => ComplexityReport }} analyzer Complexity analyzer.
 * @param {{source:string,threshold:number,lineRange:NormalizedLineRange}} input Normalized input.
 * @returns {ComplexityProfile} Ordered profile.
 */
export function profileSource(analyzer, { source, threshold, lineRange }) {
  const report = analyzer.analyzeModule(source, {}, PARSER_OPTIONS);
  /** @type {ComplexityMethod[]} */
  const reportMethods = report.methods;
  const methods = reportMethods
    .filter(method => isMethodWithinRange(method, lineRange))
    .map(method => toMethodProfile(method, threshold))
    .sort((left, right) => {
      if (right.excess !== left.excess) {
        return right.excess - left.excess;
      }

      if (right.cyclomatic !== left.cyclomatic) {
        return right.cyclomatic - left.cyclomatic;
      }

      return left.lineStart - right.lineStart;
    });

  return {
    threshold,
    lineRange,
    methods,
    summary: buildProfileSummary(methods),
  };
}

/**
 * Build aggregate complexity summary values.
 * @param {MethodProfile[]} methods Profile rows.
 * @returns {Record<string, number>} Summary metrics.
 */
function buildProfileSummary(methods) {
  return {
    methodCount: methods.length,
    warningCount: methods.filter(method => method.excess > 0).length,
    peakCyclomatic: methods.reduce(
      (peak, method) => Math.max(peak, method.cyclomatic),
      0
    ),
    totalExcess: methods.reduce((total, method) => total + method.excess, 0),
  };
}

/**
 * Compute one summary delta.
 * @param {{ summary: Record<string, number> }} baseline Baseline profile.
 * @param {{ summary: Record<string, number> }} current Current profile.
 * @param {string} key Summary key.
 * @returns {number} Current value minus baseline value.
 */
function summarizeDelta(baseline, current, key) {
  return current.summary[key] - baseline.summary[key];
}

/**
 * Classify a numeric delta.
 * @param {number} delta Numeric delta.
 * @returns {'improved' | 'worse' | 'unchanged'} Direction label.
 */
function classifyChange(delta) {
  if (delta < 0) {
    return 'improved';
  }

  if (delta > 0) {
    return 'worse';
  }

  return 'unchanged';
}

/**
 * Compare two complexity profiles.
 * @param {{ summary: Record<string, number> }} baseline Baseline profile.
 * @param {{ summary: Record<string, number> }} current Current profile.
 * @returns {object} Summary comparison.
 */
export function compareComplexityProfiles(baseline, current) {
  const warningDelta = summarizeDelta(baseline, current, 'warningCount');
  const peakDelta = summarizeDelta(baseline, current, 'peakCyclomatic');
  const excessDelta = summarizeDelta(baseline, current, 'totalExcess');

  return {
    baseline: baseline.summary,
    current: current.summary,
    delta: {
      warningCount: warningDelta,
      peakCyclomatic: peakDelta,
      totalExcess: excessDelta,
    },
    assessment: {
      warningCount: classifyChange(warningDelta),
      peakCyclomatic: classifyChange(peakDelta),
      totalExcess: classifyChange(excessDelta),
    },
  };
}

/**
 * Create the CLI runner.
 * @param {object} root0 Runtime dependencies.
 * @param {BuildComplexityProfile} root0.buildComplexityProfile Profile builder.
 * @param {(filePath: string) => string} root0.readSource Source reader.
 * @param {{ write: (output: string) => void }} root0.stdout Output stream.
 * @param {()=>{baselinePath:string,currentPath:string,options:{threshold:number,lineRange:{start?:string,end?:string}|null}}} root0.readArgs Parsed CLI arguments.
 * @returns {() => void} CLI runner.
 */
export function createRunFromCli({
  buildComplexityProfile,
  readSource,
  stdout,
  readArgs,
}) {
  return function runFromCli() {
    const { baselinePath, currentPath, options } = readArgs();
    const baselineProfile = buildComplexityProfile(
      readSource(baselinePath),
      options
    );
    const currentProfile = buildComplexityProfile(
      readSource(currentPath),
      options
    );
    const comparison = compareComplexityProfiles(
      baselineProfile,
      currentProfile
    );

    stdout.write(
      `${JSON.stringify(
        {
          baselinePath,
          currentPath,
          profileOptions: {
            threshold: baselineProfile.threshold,
            lineRange: baselineProfile.lineRange,
          },
          comparison,
          baselineMethods: baselineProfile.methods,
          currentMethods: currentProfile.methods,
        },
        null,
        2
      )}\n`
    );
  };
}
