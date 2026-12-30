// Toy: Base64 Encoder
// (string input, env) -> string (Base64 encoded)

/**
 * Encodes a string to Base64 using the environment helper.
 * @param {string} input - String to encode.
 * @param {ReadonlyMap<string, (value: string) => string>} env - Environment map with `encodeBase64`.
 * @returns {string} The Base64 encoded string.
 */
export function encodeBase64(input, env) {
  const encodeBase64 = env.get('encodeBase64');
  if (!encodeBase64) {
    throw new Error('encodeBase64 helper is missing');
  }
  return encodeBase64(input);
}
