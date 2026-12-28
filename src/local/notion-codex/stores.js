import {
  normalizeNotionCodexState,
  normalizeNotionCodexOutcome,
} from '../../logic/boundary/local/notion-storage.js';
import { createJsonFiles } from './jsonFiles.js';

/** @typedef {Parameters<typeof createJsonFiles>[0]} FileEffects */

/**
 * @param {FileEffects & {statePath:string,pathModule:{dirname:(path:string)=>string}}} options State dependencies.
 * @returns {{readState:()=>Promise<ReturnType<typeof normalizeNotionCodexState>>, writeState:(value:unknown)=>Promise<void>}} Poll state access.
 */
export function createNotionCodexStateStore(options) {
  const files = createJsonFiles(options);
  const { statePath, pathModule } = options;
  const file = () => statePath;
  const dir = () => pathModule.dirname(statePath);
  const parse = normalizeNotionCodexState;
  return {
    readState: () => files.read(file, parse, () => parse(null)),
    writeState: state => files.write(dir, file, () => parse(state)),
  };
}

/**
 * @param {FileEffects & {outcomeDir:string,pathModule:{join:(...parts:string[])=>string}}} options Outcome dependencies.
 * @returns {{readOutcome:(id:string)=>Promise<ReturnType<typeof normalizeNotionCodexOutcome>|null>, writeOutcome:(id:string,value:unknown)=>Promise<void>}} Run outcome access.
 */
export function createNotionCodexOutcomeStore(options) {
  const files = createJsonFiles(options);
  const dir = () => options.outcomeDir;
  const file = (/** @type {string} */ id) => () =>
    options.pathModule.join(dir(), `${id.replaceAll(':', '-')}.json`);
  const parse = normalizeNotionCodexOutcome;
  return {
    readOutcome: id => files.read(file(id), parse, () => null),
    writeOutcome: (id, value) => files.write(dir, file(id), () => parse(value)),
  };
}
