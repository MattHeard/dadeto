const HIDDEN_SIZE = 16;

/**
 * Compute all recurrent hidden-state activations for the pinned M16,10 model.
 * @param {import('../../../../types/algzoo-replay').ReplayInput} replay Checked input and tensors.
 * @returns {number[][]} Ten rows of sixteen float32 activations.
 */
export function calculateAlgZooM16x10ActivationTrace({
  input,
  inputWeights,
  recurrentWeights,
}) {
  let state = inputWeights.map(() => 0);
  return input.map(value => {
    state = inputWeights.map((weight, neuron) => {
      const sum = state.reduce(
        (accumulator, activation, previous) => {
          const product = Math.fround(
            activation * recurrentWeights[neuron * HIDDEN_SIZE + previous]
          );
          return Math.fround(accumulator + product);
        },
        Math.fround(value * weight)
      );
      return Math.max(0, sum);
    });
    return state;
  });
}
