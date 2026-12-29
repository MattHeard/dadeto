import { calculateAlgZooM16x10ActivationTrace } from '../logic/core/interpretability/algZooReplay.js';
import {
  parseReplayIndices,
  parseReplayInput,
} from '../logic/boundary/interpretability/algZooReplay.js';

/**
 * Validate and replay the full pinned M16,10 hidden-state trace.
 * @param {unknown} input Candidate scalar sequence.
 * @param {unknown} fixture Candidate pinned tensor fixture.
 * @returns {number[][]} Time-major activations, with ten rows of sixteen units.
 */
export function replayAlgZooM16x10ActivationTrace(input, fixture) {
  const parsed = parseReplayInput(input, fixture);
  if (!parsed.ok) throw new TypeError(parsed.error);
  return calculateAlgZooM16x10ActivationTrace(parsed.value);
}

/**
 * Validate and replay one pinned hidden-state activation.
 * @param {unknown} input Candidate scalar sequence.
 * @param {unknown} fixture Candidate pinned tensor fixture.
 * @param {unknown} neuronIndex Candidate hidden-neuron index.
 * @param {unknown} timeStep Candidate recurrent time step.
 * @returns {number} Captured ReLU hidden-state activation.
 */
export function replayAlgZooM16x10Activation(
  input,
  fixture,
  neuronIndex,
  timeStep
) {
  const parsed = parseReplayIndices(neuronIndex, timeStep);
  if (!parsed.ok) throw new RangeError(parsed.error);
  return replayAlgZooM16x10ActivationTrace(input, fixture)[
    parsed.value.timeStep
  ][parsed.value.neuronIndex];
}
