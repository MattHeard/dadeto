/**
 * @param {string} input Ignored toy input.
 * @param {ReadonlyMap<string, () => number>} env Injected random number source.
 * @returns {number} One sample from the supplied source.
 */
export function rand(input, env) {
  const getRandomNumber = env.get('getRandomNumber');
  if (!getRandomNumber) {
    throw new Error('getRandomNumber helper is missing');
  }
  return getRandomNumber();
}
