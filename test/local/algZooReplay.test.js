import { readFileSync } from 'node:fs';
import {
  replayAlgZooM16x10Activation,
  replayAlgZooM16x10ActivationTrace,
} from '../../src/local/algZooReplay.js';

const fixture = JSON.parse(
  readFileSync(
    new URL(
      '../fixtures/interpretability/alg-zoo-m16-10.json',
      import.meta.url
    ),
    'utf8'
  )
);
const input = [0.11, -0.23, 0.71, 0.18, 0.44, -0.52, 0.92, 0.31, 0.63, -0.07];

describe('validated pinned AlgZoo replay boundary', () => {
  it('rejects invalid sequences and pinned tensor shapes or values', () => {
    expect(() => replayAlgZooM16x10ActivationTrace('invalid', fixture)).toThrow(
      TypeError
    );
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input.slice(1), fixture)
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(
        [...input.slice(0, 9), Number.NaN],
        fixture
      )
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, { parameters: {} })
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, {
        parameters: {
          ...fixture.parameters,
          inputToHidden: {
            values: fixture.parameters.inputToHidden.values.slice(1),
          },
        },
      })
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, {
        parameters: {
          ...fixture.parameters,
          inputToHidden: {
            values: [
              ...fixture.parameters.inputToHidden.values.slice(0, 15),
              Infinity,
            ],
          },
        },
      })
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, {
        parameters: {
          ...fixture.parameters,
          recurrent: { values: fixture.parameters.recurrent.values.slice(1) },
        },
      })
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, {
        parameters: {
          ...fixture.parameters,
          recurrent: {
            values: [
              ...fixture.parameters.recurrent.values.slice(0, 255),
              Infinity,
            ],
          },
        },
      })
    ).toThrow(TypeError);
    expect(() =>
      replayAlgZooM16x10ActivationTrace(input, {
        parameters: {
          ...fixture.parameters,
          inputToHidden: { values: 'invalid' },
        },
      })
    ).toThrow(TypeError);
  });

  it('rejects invalid scalar replay indices', () => {
    expect(() => replayAlgZooM16x10Activation(input, fixture, -1, 0)).toThrow(
      RangeError
    );
    expect(() => replayAlgZooM16x10Activation(input, fixture, 16, 0)).toThrow(
      RangeError
    );
    expect(() => replayAlgZooM16x10Activation(input, fixture, 0, 10)).toThrow(
      RangeError
    );
    expect(() => replayAlgZooM16x10Activation(input, fixture, 0, 0.5)).toThrow(
      RangeError
    );
  });
});

it('rejects missing tensors and sparse or non-array sequences with precise diagnostics', () => {
  for (const bad of [Array(10), '1234567890', null, Array(11).fill(0)]) {
    expect(() => replayAlgZooM16x10ActivationTrace(bad, fixture)).toThrow(
      'A finite ten-value input sequence is required.'
    );
  }
  for (const bad of [
    null,
    {},
    { parameters: {} },
    { parameters: { recurrent: fixture.parameters.recurrent } },
    { parameters: { inputToHidden: fixture.parameters.inputToHidden } },
  ]) {
    expect(() => replayAlgZooM16x10ActivationTrace(input, bad)).toThrow(
      'Pinned input and recurrent tensors are required.'
    );
  }
});

it('checks coordinates before tensors and rejects coercible and fractional indices', () => {
  for (const bad of ['1', 1.5, -1, 16, NaN]) {
    expect(() => replayAlgZooM16x10Activation(null, null, bad, 0)).toThrow(
      'Neuron index must be between 0 and 15.'
    );
  }
  for (const bad of ['1', 1.5, -1, 10, NaN]) {
    expect(() => replayAlgZooM16x10Activation(null, null, 0, bad)).toThrow(
      'Time step must be between 0 and 9.'
    );
  }
});
