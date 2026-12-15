import { projection, verifyUsageOff } from '../../scripts/beta-usage-check.js';

/**
 * @returns {object[]} Active production handlers with charging disabled.
 */
function inventory() {
  const off = { DENDRITE_USAGE_CHARGING_ENABLED: 'false' };
  return [
    {
      name: 'projects/example/locations/europe-west1/functions/prod-get-author-uuid-v2',
      state: 'ACTIVE',
      serviceConfig: { environmentVariables: { ...off } },
    },
    {
      name: 'prod-submit-new-page',
      status: 'ACTIVE',
      environmentVariables: off,
    },
    ...[
      'billing-packages',
      'billing-purchase-status',
      'submit-new-story',
      'assign-moderation-job',
      'get-moderation-variant',
      'submit-moderation-rating',
      'report-for-moderation',
    ].map(id => ({ name: `prod-${id}`, status: 'ACTIVE' })),
  ];
}

it('accepts explicit off and omitted opt-in flags across both generations', () => {
  expect(() => verifyUsageOff(inventory())).not.toThrow();
});

it.each(['USAGE', 'STORY', 'ASSIGNMENT', 'REVIEW', 'RATING', 'REPORT'])(
  'checks %s on both generations, including additional handlers',
  kind => {
    const flag = `DENDRITE_${kind}_CHARGING_ENABLED`;
    const environmentVariables = { [flag]: 'true' };
    for (const [prefix, config] of [
      ['', { environmentVariables }],
      ['serviceConfig.', { serviceConfig: { environmentVariables } }],
    ]) {
      expect(projection).toContain(`${prefix}environmentVariables.${flag}`);
      expect(() =>
        verifyUsageOff([...inventory(), { name: 'prod-other', ...config }])
      ).toThrow(flag);
    }
  }
);

it('rejects missing, duplicate, inactive and incomplete inventory', () => {
  const rows = inventory();
  expect(() => verifyUsageOff(rows.slice(1))).toThrow('Missing handlers');
  expect(() => verifyUsageOff([...rows, rows[1]])).toThrow('Duplicate');
  rows[2].status = 'FAILED';
  expect(() => verifyUsageOff(rows)).toThrow('Inactive');
  delete rows[0].serviceConfig;
  expect(() => verifyUsageOff(rows)).toThrow('Check usage switch');
});

it('detects separately enabled billing reads', () => {
  const rows = inventory();
  const flag = 'DENDRITE_BILLING_READS_ENABLED';
  expect(projection).toContain(flag);
  rows[2].serviceConfig = { environmentVariables: { [flag]: 'true' } };
  expect(() => verifyUsageOff(rows)).toThrow(flag);
});
