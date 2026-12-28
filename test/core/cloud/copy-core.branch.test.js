import { parseCopyPlan } from '../../../src/logic/boundary/build/copy-plan.js';

describe('declared copy plans', () => {
  test.each([undefined, {}, { files: [] }, { files: 'single.js' }])(
    'skips inactive declaration %j',
    plan => {
      expect(parseCopyPlan(plan)).toBeNull();
    }
  );
  test('retains the declared batch and directory metadata', () => {
    const plan = { files: ['foo.js'], sourceDir: 'src', targetDir: 'infra' };
    expect(parseCopyPlan(plan).plan).toBe(plan);
  });
});
