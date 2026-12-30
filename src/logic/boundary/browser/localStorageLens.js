import { createStorageLens, mapLens } from '../../core/browser/storageLens.js';

/**
 * @typedef {{getItem:(key:string)=>string|null, setItem:(key:string,value:string)=>void, removeItem:(key:string)=>void}} StoragePort
 * @typedef {(message:string,error:unknown)=>void} LogFailure
 */

/**
 * @template T
 * @param {()=>T} operation A fallible conversion or injected storage call.
 * @returns {{ok:true,value:T}|{ok:false,error:unknown}} Result with the original error.
 */
function attempt(operation) {
  try {
    return { ok: true, value: operation() };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * @template T
 * @param {()=>T} operation Operation with a null fallback.
 * @param {LogFailure} logError Report the failure to the caller.
 * @param {string} message Context for the failure.
 * @returns {T|null} The result or null on failure.
 */
function readOrReport(operation, logError, message) {
  const result = attempt(operation);
  if (result.ok) return result.value;
  logError(message, result.error);
  return null;
}

/**
 * @param {{storage:StoragePort|null,logError?:LogFailure}} options Injected storage and diagnostic callback.
 * @returns {import('../../core/browser/storageLens.js').StorageLens<unknown>} JSON storage lens.
 */
export function createLocalStorageLens({ storage, logError = () => {} }) {
  const raw = createStorageLens(
    key =>
      storage
        ? readOrReport(
            () => storage.getItem(key),
            logError,
            `Failed to read from localStorage key "${key}":`
          )
        : null,
    (key, value) => {
      if (!storage) return;
      readOrReport(
        () =>
          value === null
            ? storage.removeItem(key)
            : storage.setItem(key, value),
        logError,
        'Failed to persist permanent data:'
      );
    }
  );
  return mapLens(
    raw,
    text =>
      !text
        ? null
        : readOrReport(
            () => JSON.parse(text),
            logError,
            'Failed to read permanent data:'
          ),
    value =>
      value === null || value === undefined
        ? null
        : readOrReport(
            () => JSON.stringify(value),
            logError,
            'Failed to serialize JSON for storage:'
          )
  );
}
