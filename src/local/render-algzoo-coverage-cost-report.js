import { analyzeAlgZooCoverageCostTrendV1 } from '../core/interpretability/algZooCoverageCostAnalysis/index.js';
import { renderAlgZooCoverageCostReportV1 } from '../core/interpretability/algZooCoverageCostReport/index.js';
import { coverageCostOutput } from '../logic/core/local/algzoo-report.js';
import { createReportCommand, runReportCli } from './algzoo-report-command.js';

/**
 * @param {import('./algzoo-report-command.js').ReportIO & {renderReport?: typeof renderAlgZooCoverageCostReportV1}} io Report dependencies.
 * @returns {(args: string[]) => void} Report command.
 */
export function createAlgZooCoverageCostReportCommandHandle(io) {
  const render = io.renderReport ?? renderAlgZooCoverageCostReportV1;
  return createReportCommand(io, {
    usage: 'Usage: node src/local/render-algzoo-coverage-cost-report.js <locked-pairs.json>\n',
    readError: 'Could not read or parse the locked pair JSON.\n',
    decode: input => coverageCostOutput(analyzeAlgZooCoverageCostTrendV1(input), render),
  });
}

runReportCli(import.meta.url, createAlgZooCoverageCostReportCommandHandle);
