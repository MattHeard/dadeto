import * as core from '../../core/build/textUtils.js';

/**
 * Preserve the public text utilities' empty result for non-string inputs.
 * @template T
 * @param {(text: string) => T} analyze Trusted text operation.
 * @returns {(input: unknown) => T} Operation accepting arbitrary input.
 */
function withTextInput(analyze) {
  return input => analyze(typeof input === 'string' ? input : '');
}

export const analyzeText = withTextInput(core.analyzeText);
export const analyzeTitle = withTextInput(core.analyzeTitle);
export const averageWordsPerSentence = withTextInput(
  core.averageWordsPerSentence
);
export const countSentences = withTextInput(core.countSentences);
export const countWords = withTextInput(core.countWords);
export const findLongestSentence = withTextInput(core.findLongestSentence);
