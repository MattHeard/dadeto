/** Checked dimensions for the pinned M16,10 recurrent model. */
export type FiniteVector<N extends number> = readonly number[] & {
  readonly length: N;
};
export interface ReplayInput {
  input: FiniteVector<10>;
  inputWeights: FiniteVector<16>;
  recurrentWeights: FiniteVector<256>;
}
export type TimeStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type Neuron = TimeStep | 10 | 11 | 12 | 13 | 14 | 15;
