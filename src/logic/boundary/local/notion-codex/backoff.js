import { asNullableInteger } from '../values.js';

/**
 * Apply the idle polling defaults independently to both bounds.
 * @param {{initialExponent?:unknown,maxExponent?:unknown}} settings Backoff configuration.
 * @returns {{min:number,max:number}} Integer bounds in configured order.
 */
export function parseBackoffBounds(settings) {
  const min = asNullableInteger(settings.initialExponent) ?? 0;
  return { min, max: asNullableInteger(settings.maxExponent) ?? min };
}

/**
 * Interpret persisted state as a first idle poll or a repeated idle poll.
 * @param {unknown} value Last stored exponent.
 * @returns {{kind:'initial'} | {kind:'repeat', previous:number}} Poll state.
 */
export function parseIdlePoll(value) {
  const previous = asNullableInteger(value);
  return previous === null ? { kind: 'initial' } : { kind: 'repeat', previous };
}
