/**
 * Determine whether a close event should be ignored after fail-fast aborts.
 * @param {boolean} aborted Whether the run has aborted.
 * @param {boolean} failFast Whether fail-fast mode is enabled.
 * @param {Array<{ name: string }>} failures Recorded failures.
 * @param {string} commandName Current command name.
 * @returns {boolean} Whether the close event should be ignored.
 */
export function shouldIgnoreClosedChild(
  aborted,
  failFast,
  failures,
  commandName
) {
  if (!aborted || !failFast || failures.length === 0) return false;
  return failures[0].name !== commandName;
}

/**
 * Run an async callback for every entry in parallel.
 * @template T
 * @param {T[]} entries Entries to process.
 * @param {(entry: T) => Promise<unknown>} iterator Async callback.
 * @returns {Promise<unknown[]>} Results from every callback.
 */
export function runEntriesInParallel(entries, iterator) {
  if (entries.length === 0) return Promise.resolve([]);
  return Promise.all(entries.map(iterator));
}

/**
 * Render a command descriptor for compatibility callers.
 * @param {{ command?: string, name: string }} command Command descriptor.
 * @returns {string} Display command.
 */
function defaultRenderCommand(command) {
  if (command.command) return command.command;
  return command.name;
}

/**
 * @typedef {object} ChildCloseRunState
 * @property {Map<string, object>} activeChildren Active child processes.
 * @property {{ settled: boolean, timeoutId: ReturnType<typeof setTimeout> | null }} state Promise settlement and timeout state.
 * @property {boolean} aborted Whether fail-fast handling has aborted the run.
 * @property {boolean} failFast Whether fail-fast mode is enabled.
 * @property {Array<{ name: string }>} failures Recorded command failures.
 */

/**
 * @typedef {object} ChildCloseCompletion
 * @property {{ name: string, command: string, args: string[] }} command Closing command descriptor.
 * @property {number} startedAt Command start time.
 * @property {number | null} exitCode Process exit code.
 * @property {string | null} signal Process close signal.
 * @property {{write:(text:string)=>void}} stderr Standard error stream.
 */

/**
 * @typedef {object} ChildCloseHandlers
 * @property {() => number} now Clock helper.
 * @property {(writer: ChildCloseCompletion['stderr'], event: CloseResult & {type:'check-success'})=>void} emitEvent Success event emitter.
 * @property {(result: CloseResult, abort:boolean)=>void} finishWithFailure Failure settlement handler.
 * @property {(value:undefined)=>void} resolve Close promise resolver.
 * @property {(command:ChildCloseCompletion['command'])=>string} [renderCommand] Command renderer.
 */

/**
 * Build the result payload for a closed child process.
 * @param {ChildCloseCompletion} completion Process close-event data.
 * @param {ChildCloseHandlers} handlers Clock and command-rendering callbacks.
 * @returns {{ name: string, command: string, exitCode: number | null, signal: string | null, durationMs: number }} Close result payload.
 */
const createChildCloseResult = (completion, handlers) => ({
  name: completion.command.name,
  command: (handlers.renderCommand ?? defaultRenderCommand)(completion.command),
  exitCode: completion.exitCode,
  signal: completion.signal,
  durationMs: Math.max(0, handlers.now() - completion.startedAt),
});

/**
 * Handle a child-process close event using lifecycle, completion, and effect inputs.
 * @param {(timer:ChildCloseRunState['state']['timeoutId'])=>void} cancel Cancel a pending timeout.
 * @param {ChildCloseRunState} run Run lifecycle state.
 * @param {ChildCloseCompletion} completion Process close-event data.
 * @param {ChildCloseHandlers} handlers Clock and outcome callbacks.
 * @returns {void} Nothing.
 */
export function settleChild(cancel, run, completion, handlers) {
  run.activeChildren.delete(completion.command.name);
  if (run.state.settled) {
    handlers.resolve(undefined);
    return;
  }
  cancel(run.state.timeoutId);
  if (
    shouldIgnoreClosedChild(
      run.aborted,
      run.failFast,
      run.failures,
      completion.command.name
    )
  ) {
    handlers.resolve(undefined);
    return;
  }
  const result = createChildCloseResult(completion, handlers);
  if (closeOutcome(completion).success) {
    run.state.settled = true;
    handlers.emitEvent(completion.stderr, {
      type: 'check-success',
      ...result,
    });
    handlers.resolve(undefined);
    return;
  }
  run.state.settled = true;
  handlers.finishWithFailure(result, true);
  handlers.resolve(undefined);
}

/** @typedef {ReturnType<typeof createChildCloseResult>} CloseResult */

/**
 * Buffer stream fragments until a line or end of stream arrives.
 * @param {(line:string)=>void} writer Destination.
 * @returns {{data:(chunk:string)=>void,flush:()=>void}} Line handlers.
 */
function createLineWriter(writer) {
  const bufferState = { text: '' };
  /** @param {string} chunk Decoded fragment. */
  const data = chunk => {
    bufferState.text += chunk;
    const lines = bufferState.text.split(/\r?\n/);
    bufferState.text = /** @type {string} */ (lines.pop());
    for (const line of lines) if (line.length > 0) writer(line);
  };
  const flush = () => {
    if (bufferState.text.length === 0) return;
    writer(bufferState.text);
    bufferState.text = '';
  };
  return { data, flush };
}

/**
 * Classify a child that exited normally or was terminated by a signal.
 * @param {ChildCloseCompletion} completion Close event.
 * @returns {{success:boolean}} Whether the command completed successfully.
 */
function closeOutcome(completion) {
  return { success: completion.exitCode === 0 && completion.signal === null };
}

/**
 * Bind optional process facilities after their capabilities have been decoded.
 * @param {ProcessReaders} readers Readers for child, file and stream handles.
 * @returns {{abortRemainingChildren:typeof abortRemainingChildren, writeStableFileTimestamp:typeof writeStableFileTimestamp, forwardStreamLines:typeof forwardStreamLines,buildSpawnFailure:typeof buildSpawnFailure}} Operations for the command runner.
 */
export function createProcessTools(readers) {
  /**
   * Abort every active child process except the named one.
   * @param {Map<string, { kill?: (signal?: string) => boolean }>} activeChildren Active child map.
   * @param {string} exemptName Command name to keep alive.
   * @returns {void}
   */
  function abortRemainingChildren(activeChildren, exemptName) {
    for (const [name, child] of activeChildren.entries()) {
      if (name === exemptName) continue;
      readers.child(child).terminate?.();
    }
  }

  /**
   * Set the deterministic timestamp used for copied files.
   * @param {{ utimes?: (target: string, atime: Date, mtime: Date) => Promise<void> }} fsPromises Filesystem promises.
   * @param {string} target Copied file path.
   * @returns {Promise<void>} Resolves after timestamp update.
   */
  async function writeStableFileTimestamp(fsPromises, target) {
    const { update } = readers.files(fsPromises);
    if (!update) return;
    const stableTimestamp = new Date('2000-01-01T00:00:00.000Z');
    await update(target, stableTimestamp, stableTimestamp);
  }
  /**
   * Build a structured failure payload for a child-process spawn error.
   * @param {{ name: string, command: string, args: string[] }} command Command.
   * @param {number} startedAt Start timestamp.
   * @param {unknown} error Spawn error.
   * @param {() => number} now Clock helper.
   * @returns {{ name: string, command: string, exitCode: number, signal: null, durationMs: number, error: string }} Failure payload.
   */
  function buildSpawnFailure(command, startedAt, error, now) {
    const errorMessage = readers.error(error);
    return {
      name: command.name,
      command: [command.command, ...command.args].join(' '),
      exitCode: 1,
      signal: null,
      durationMs: Math.max(0, now() - startedAt),
      error: errorMessage,
    };
  }
  /**
   * Forward a stream's lines to a writer callback.
   * @param {{ on: (event: string, handler: (...args: unknown[]) => unknown) => unknown, setEncoding?: (encoding: string) => void } | null | undefined} stream Stream to forward.
   * @param {(line: string) => void} writer Line writer callback.
   * @returns {void}
   */
  function forwardStreamLines(stream, writer) {
    const source = readers.stream(stream);
    if (!source) return;
    source.encode?.('utf8');
    const { data, flush } = createLineWriter(writer);
    source.on('data', data);
    source.on('end', flush);
    source.on('close', flush);
  }

  return {
    abortRemainingChildren,
    writeStableFileTimestamp,
    forwardStreamLines,
    buildSpawnFailure,
  };
}
/** @typedef {{on:(event:string,handler:(...args:unknown[])=>unknown)=>unknown,setEncoding?:(encoding:string)=>void}} Stream */
/** @typedef {{child:(child:{kill?:(signal?:string)=>boolean})=>{terminate?:()=>boolean},files:(fs:{utimes?:(file:string,atime:Date,mtime:Date)=>Promise<void>})=>{update?:(file:string,atime:Date,mtime:Date)=>Promise<void>},error:(error:unknown)=>string,stream:(stream:Stream|null|undefined)=>{on:(event:string,handler:(chunk:string)=>void)=>void,encode?:(encoding:string)=>void}|undefined}} ProcessReaders */
