import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseReportPath, parseReportDocument } from '../logic/boundary/local/algzoo-report.js';

/** @typedef {import('../logic/core/local/algzoo-report.js').CommandOutput} CommandOutput */
/** @typedef {{readFile: (path: string) => string, writeStdout: (text: string) => void, writeStderr: (text: string) => void, setExitCode: (code: number) => void}} ReportIO */

/**
 * @param {ReportIO} io File and process operations.
 * @param {{usage: string, readError: string, decode: (input: unknown) => CommandOutput}} command Report settings.
 * @returns {(args: string[]) => void} Command entrypoint.
 */
export function createReportCommand(io, command) {
  const emit = (/** @type {CommandOutput} */ output) => {
    if (output.exitCode === 0) io.writeStdout(output.text);
    else io.writeStderr(output.text);
    io.setExitCode(output.exitCode);
  };
  return args => {
    const path = parseReportPath(args);
    if (!path.ok) return emit({ exitCode: 2, text: command.usage });
    const error = /** @type {const} */ ({ exitCode: 1, text: command.readError });
    let text;
    try {
      text = io.readFile(path.value);
    } catch {
      return emit(error);
    }
    const result = parseReportDocument(text, command.decode);
    emit(result.ok ? result.value : error);
  };
}

/** @param {string} url Module URL. @param {(io: ReportIO) => (args: string[]) => void} createCommand Report factory. @returns {void} */
export function runReportCli(url, createCommand) {
  if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === url) {
    createCommand({
      readFile: path => readFileSync(path, 'utf8'),
      writeStdout: text => process.stdout.write(text),
      writeStderr: text => process.stderr.write(text),
      setExitCode: code => { process.exitCode = code; },
    })(process.argv.slice(2));
  }
}
