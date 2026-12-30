/**
 * @template T
 * @param {{get:(key:string)=>T|undefined}} env Toy dependencies.
 * @param {string} name Requested capability.
 * @returns {{ok:true,value:T}|{ok:false,error:string}} Helper lookup outcome.
 */
function lookup(env, name) {
  const value = env.get(name);
  return value
    ? { ok: true, value }
    : { ok: false, error: `${name} helper is missing` };
}

/**
 * @template T
 * @param {{get:(key:string)=>T|undefined}} env Toy dependencies.
 * @param {string} name Requested capability.
 * @returns {T} Required helper.
 */
function requireHelper(env, name) {
  const result = lookup(env, name);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/**
 * @param {string} input Ignored toy input.
 * @param {{get:(key:string)=>(()=>number)|undefined}} env Injected random number source.
 * @returns {number} One sample from the supplied source.
 */
export function rand(input, env) {
  return requireHelper(env, 'getRandomNumber')();
}

/**
 * Returns a UUID string using the provided environment accessor.
 * @param {unknown} input - Unused input value.
 * @param {{get:(key:string)=>(()=>string)|undefined}} env - Environment with a `getUuid` method.
 * @returns {string} Generated UUID.
 */
export function uuidToy(input, env) {
  return requireHelper(env, 'getUuid')();
}

/**
 * Encodes a string to Base64 using the environment helper.
 * @param {string} input - String to encode.
 * @param {{get:(key:string)=>((value:string)=>string)|undefined}} env - Environment map with `encodeBase64`.
 * @returns {string} The Base64 encoded string.
 */
export function encodeBase64(input, env) {
  return requireHelper(env, 'encodeBase64')(input);
}
