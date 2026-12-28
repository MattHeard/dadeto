import { parseFunctionEndpointLineage as decodeLineage } from '../../logic/boundary/build/function-endpoint-lineage.js';
import { parseFunctionEndpointRegistry as decodeRegistry } from '../../logic/boundary/build/function-endpoint-registry.js';
export { functionEndpointLineageTestOnly } from '../../logic/boundary/build/function-endpoint-lineage.js';

/**
 * Preserve the deployment scripts' exception-based failure contract.
 * @template T
 * @param {{ok:true,value:T}|{ok:false,error:unknown}} result Decoded evidence.
 * @returns {T} Accepted evidence.
 */
function requireEvidence(result) {
  if (!result.ok) throw result.error;
  return result.value;
}

/**
 * Read the production registry for deployment scripts.
 * @param {string} source Registry JSON.
 * @returns {Extract<ReturnType<typeof decodeRegistry>,{ok:true}>['value']} Registry data.
 */
export function parseFunctionEndpointRegistry(source) {
  return requireEvidence(decodeRegistry(source));
}

/**
 * Read a deployment record using its platform digest dependency.
 * @param {Parameters<typeof decodeLineage>} args Lineage parser arguments.
 * @returns {Extract<ReturnType<typeof decodeLineage>,{ok:true}>['value']} Deployment lineage.
 */
export function parseFunctionEndpointLineage(...args) {
  return requireEvidence(decodeLineage(...args));
}
