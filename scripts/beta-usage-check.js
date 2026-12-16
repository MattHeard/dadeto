import assert from 'node:assert/strict';

const explicit = [
  'prod-get-author-uuid-v2',
  'prod-submit-new-page',
];
const handlers = [
  ...explicit,
  'prod-billing-packages',
  'prod-billing-purchase-status',
  'prod-submit-new-story',
  'prod-assign-moderation-job',
  'prod-get-moderation-variant',
  'prod-submit-moderation-rating',
  'prod-report-for-moderation',
];

const flags = ['USAGE', 'STORY', 'ASSIGNMENT', 'REVIEW', 'RATING', 'REPORT']
  .map(kind => 'DENDRITE_' + kind + '_CHARGING_ENABLED');

flags.push('DENDRITE_BILLING_READS_ENABLED');

// Request only state and charging flags from both Cloud Functions generations.
export const projection = 'json(name,state,status,' + flags.flatMap(flag => [
  'environmentVariables.' + flag,
  'serviceConfig.environmentVariables.' + flag,
]).join(',') + ')';

export function verifyUsageOff(functions) {
  const remaining = new Set(handlers);
  for (const fn of functions) {
    const name = fn.name.split('/').pop();
    if (handlers.includes(name)) {
      assert.ok(remaining.delete(name), 'Duplicate handler ' + name);
      assert.equal(fn.state ?? fn.status, 'ACTIVE', 'Inactive handler ' + name);
    }
    if (explicit.includes(name)) {
      const env = fn.serviceConfig?.environmentVariables ?? fn.environmentVariables;
      assert.equal(env?.DENDRITE_USAGE_CHARGING_ENABLED, 'false', 'Check usage switch on ' + name);
    }
    for (const env of [fn.environmentVariables, fn.serviceConfig?.environmentVariables]) {
      for (const flag of flags) {
        const value = env?.[flag];
        if (value !== undefined) assert.equal(value, 'false', name + ' requires ' + flag + ' off');
      }
    }
  }
  assert.equal(remaining.size, 0, 'Missing handlers ' + [...remaining].join(', '));
}

export function verifyUsageOn(functions) {
  const expected = new Map([
    ['prod-get-author-uuid-v2', 'DENDRITE_USAGE_CHARGING_ENABLED'],
    ['prod-submit-new-page', 'DENDRITE_USAGE_CHARGING_ENABLED'],
    ['prod-billing-packages', 'DENDRITE_BILLING_READS_ENABLED'],
    ['prod-billing-purchase-status', 'DENDRITE_BILLING_READS_ENABLED'],
    ['prod-submit-new-story', 'DENDRITE_STORY_CHARGING_ENABLED'],
    ['prod-assign-moderation-job', 'DENDRITE_ASSIGNMENT_CHARGING_ENABLED'],
    ['prod-get-moderation-variant', 'DENDRITE_REVIEW_CHARGING_ENABLED'],
    ['prod-submit-moderation-rating', 'DENDRITE_RATING_CHARGING_ENABLED'],
    ['prod-report-for-moderation', 'DENDRITE_REPORT_CHARGING_ENABLED'],
  ]);
  for (const fn of functions) {
    const name = fn.name.split('/').pop();
    if (!handlers.includes(name)) continue;
    const flag = expected.get(name);
    assert.ok(flag, 'Duplicate handler ' + name);
    assert.equal(fn.state ?? fn.status, 'ACTIVE', 'Inactive handler ' + name);
    const env = fn.serviceConfig?.environmentVariables ?? fn.environmentVariables;
    assert.equal(env?.[flag], 'true', name + ' requires ' + flag + ' on');
    expected.delete(name);
  }
  assert.equal(expected.size, 0, 'Missing handlers ' + [...expected.keys()].join(', '));
}
