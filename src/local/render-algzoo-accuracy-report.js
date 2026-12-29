import { renderAlgZooWholeModelAccuracyReportV1 } from '../core/interpretability/algZooAccuracyReport/index.js';
import { accuracyOutput } from '../logic/core/local/algzoo-report.js';
import { createReportCommand, runReportCli } from './algzoo-report-command.js';

/**
 * @param {import('./algzoo-report-command.js').ReportIO} io Report dependencies.
 * @returns {(args: string[]) => void} Report command.
 */
export function createAlgZooAccuracyReportCommandHandle(io) {
  return createReportCommand(io, {
    usage: 'Usage: node src/local/render-algzoo-accuracy-report.js <accuracy-report.json>\n',
    readError: 'Could not read or parse the accuracy report JSON.\n',
    decode: input => accuracyOutput(renderAlgZooWholeModelAccuracyReportV1(input)),
  });
}

runReportCli(import.meta.url, createAlgZooAccuracyReportCommandHandle);
