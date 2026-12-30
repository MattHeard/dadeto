import { jsonCanonicalizer } from '../browser/toys/2026-07-04/jsonCanonicalizer.js';

/**
 * @typedef {{ capabilityId: string, input: string }} CapabilityInvocation
 * Input for invoking one registered capability.
 */

/**
 * @typedef {{ id: string, name: string, description: string, inputType: string, outputType: string }} CapabilityDescription
 * Public description of an allowlisted capability.
 */

/** @typedef {'INVALID_INVOCATION'|'UNKNOWN_CAPABILITY'} CapabilityErrorCode */

/** @typedef {Error & { code: CapabilityErrorCode }} CapabilityInvocationError */

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   description: string,
 *   inputType: string,
 *   outputType: string,
 *   invoke: (input: string) => string,
 * }} RegisteredCapability
 */

/** @type {Map<string, RegisteredCapability>} */
const capabilityRegistry = new Map([
  [
    'JSON1',
    Object.freeze({
      id: 'JSON1',
      name: 'JSON Canonicalizer',
      description:
        'Canonicalize valid JSON by recursively sorting object keys while preserving array order.',
      inputType: 'string',
      outputType: 'string',
      invoke: jsonCanonicalizer,
    }),
  ],
]);

/**
 * List the registered capabilities without exposing implementation functions.
 * @returns {Array<CapabilityDescription>} Safe public capability metadata.
 */
export function listCapabilities() {
  return Array.from(capabilityRegistry.values(), capability => ({
    id: capability.id,
    name: capability.name,
    description: capability.description,
    inputType: capability.inputType,
    outputType: capability.outputType,
  }));
}

/**
 * @param {unknown} raw Untrusted invocation.
 * @returns {{ok:true,value:CapabilityInvocation}|{ok:false,error:string}} Parsed invocation or failure message.
 */
function parseInvocation(raw) {
  const invalid = /** @type {const} */ ({
    ok: false,
    error:
      'Capability invocation must include a capability ID and string input.',
  });
  if (raw !== null && typeof raw === 'object') {
    const candidate = /** @type {Record<string,unknown>} */ (raw);
    if (
      typeof candidate.capabilityId === 'string' &&
      typeof candidate.input === 'string'
    ) {
      return {
        ok: true,
        value: { capabilityId: candidate.capabilityId, input: candidate.input },
      };
    }
  }
  return invalid;
}

/**
 * @param {unknown} raw Untrusted invocation.
 * @returns {{ok:true,value:string}|{ok:false,error:CapabilityInvocationError}} Result or structured invocation error.
 */
function runCapability(raw) {
  const parsed = parseInvocation(raw);
  if (!parsed.ok) {
    const error = /** @type {CapabilityInvocationError} */ (
      new Error(parsed.error)
    );
    error.name = 'CapabilityInvocationError';
    error.code = 'INVALID_INVOCATION';
    return { ok: false, error };
  }

  const invocation = parsed.value;
  const capability = capabilityRegistry.get(invocation.capabilityId);
  if (!capability) {
    const error = /** @type {CapabilityInvocationError} */ (
      new Error('Unknown capability ID.')
    );
    error.name = 'CapabilityInvocationError';
    error.code = 'UNKNOWN_CAPABILITY';
    return { ok: false, error };
  }

  return { ok: true, value: capability.invoke(invocation.input) };
}

/**
 * Invoke one explicitly registered capability.
 * @param {unknown} raw Invocation request.
 * @returns {string} Capability output.
 * @throws {CapabilityInvocationError} For invalid requests and unknown IDs.
 */
export function invokeCapability(raw) {
  const result = runCapability(raw);
  if (!result.ok) throw result.error;
  return result.value;
}
