/** @typedef {import('../../../../types/algzoo-replay').ReplayInput} ReplayInput */
/** @typedef {import('../../../../types/algzoo-replay').Neuron} Neuron */
/** @typedef {import('../../../../types/algzoo-replay').TimeStep} TimeStep */

/**
 * @template {number} N
 * @param {unknown} values Candidate sequence.
 * @param {N} length Required number of entries.
 * @param {string} error Diagnostic for this vector.
 * @returns {{ok:true,value:import('../../../../types/algzoo-replay').FiniteVector<N>}|{ok:false,error:string}} Checked vector or shape error.
 */
function finiteVector(values, length, error) {
  if (!Array.isArray(values) || values.length !== length)
    return { ok: false, error };
  /** @type {readonly number[]} */
  const copy = Array.from(values);
  if (!copy.every(Number.isFinite)) return { ok: false, error };
  return {
    ok: true,
    value:
      /** @type {import('../../../../types/algzoo-replay').FiniteVector<N>} */ (
        copy
      ),
  };
}

/**
 * @param {unknown} input Candidate input sequence.
 * @param {unknown} fixture Pinned model data.
 * @returns {{ok:true,value:ReplayInput}|{ok:false,error:string}} Checked input and tensors or a diagnostic.
 */
export function parseReplayInput(input, fixture) {
  const sequence = finiteVector(
    input,
    10,
    'A finite ten-value input sequence is required.'
  );
  if (!sequence.ok) return sequence;
  const error = 'Pinned input and recurrent tensors are required.';
  const parameters =
    /** @type {{parameters?:{inputToHidden?:{values?:unknown}, recurrent?:{values?:unknown}}}|null} */ (
      fixture
    )?.parameters;
  const recurrent = parameters?.recurrent?.values;
  const inputWeights = finiteVector(
    parameters?.inputToHidden?.values,
    16,
    error
  );
  if (!inputWeights.ok) return inputWeights;
  const recurrentWeights = finiteVector(recurrent, 256, error);
  if (!recurrentWeights.ok) return recurrentWeights;
  return {
    ok: true,
    value: {
      input: sequence.value,
      inputWeights: inputWeights.value,
      recurrentWeights: recurrentWeights.value,
    },
  };
}

/**
 * @param {unknown} neuronIndex Candidate hidden unit.
 * @param {unknown} timeStep Candidate sequence position.
 * @returns {{ok:true,value:{neuronIndex:Neuron,timeStep:TimeStep}}|{ok:false,error:string}} Bounded coordinates or a diagnostic.
 */
export function parseReplayIndices(neuronIndex, timeStep) {
  if (
    typeof neuronIndex !== 'number' ||
    neuronIndex % 1 !== 0 ||
    neuronIndex < 0 ||
    neuronIndex >= 16
  )
    return { ok: false, error: 'Neuron index must be between 0 and 15.' };
  if (
    typeof timeStep !== 'number' ||
    timeStep % 1 !== 0 ||
    timeStep < 0 ||
    timeStep >= 10
  )
    return { ok: false, error: 'Time step must be between 0 and 9.' };
  return {
    ok: true,
    value: {
      neuronIndex: /** @type {Neuron} */ (neuronIndex),
      timeStep: /** @type {TimeStep} */ (timeStep),
    },
  };
}
