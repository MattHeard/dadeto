import { getAllowedOrigins } from '../../src/cloud/cors-config.js';

const productionOrigins = [
  'https://mattheard.net',
  'https://dendritestories.co.nz',
  'https://www.dendritestories.co.nz',
];

describe('getAllowedOrigins', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.DENDRITE_ENVIRONMENT;
    delete process.env.PLAYWRIGHT_ORIGIN;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns production origins when environment is prod', () => {
    process.env.DENDRITE_ENVIRONMENT = 'prod';

    expect(getAllowedOrigins(process.env)).toEqual(productionOrigins);
  });

  it('returns playwright origin for t- environments when defined', () => {
    process.env.DENDRITE_ENVIRONMENT = 't-example';
    process.env.PLAYWRIGHT_ORIGIN = 'http://playwright.test';

    expect(getAllowedOrigins(process.env)).toEqual(['http://playwright.test']);
  });

  it('returns an empty list when playwright origin is missing for t- environments', () => {
    process.env.DENDRITE_ENVIRONMENT = 't-example';

    expect(getAllowedOrigins(process.env)).toEqual([]);
  });

  it('throws when the deployment environment is unsupported', () => {
    process.env.DENDRITE_ENVIRONMENT = 'dev';

    expect(() => getAllowedOrigins(process.env)).toThrow(
      'Unsupported DENDRITE_ENVIRONMENT value: dev. Expected prod or t-*.'
    );
  });

  it('throws when the required deployment environment is unset', () => {
    expect(() => getAllowedOrigins(process.env)).toThrow(
      'DENDRITE_ENVIRONMENT is required to resolve allowed origins.'
    );
  });
});

it('rejects missing and malformed deployment names without normalizing them', () => {
  for (const variables of [
    null,
    undefined,
    { DENDRITE_ENVIRONMENT: 123 },
    { DENDRITE_ENVIRONMENT: '   ' },
  ]) {
    expect(() => getAllowedOrigins(variables)).toThrow(
      'DENDRITE_ENVIRONMENT is required to resolve allowed origins.'
    );
  }
  for (const name of [' prod ', 'xt-example', 'test']) {
    expect(() => getAllowedOrigins({ DENDRITE_ENVIRONMENT: name })).toThrow(
      `Unsupported DENDRITE_ENVIRONMENT value: ${name}. Expected prod or t-*.`
    );
  }
});
it('keeps test overrides separate from production and ignores non-string or empty origins', () => {
  for (const origin of ['', 123, ['abc']]) {
    expect(
      getAllowedOrigins({
        DENDRITE_ENVIRONMENT: 't-',
        PLAYWRIGHT_ORIGIN: origin,
      })
    ).toEqual([]);
  }
  expect(
    getAllowedOrigins({ DENDRITE_ENVIRONMENT: 'prod', PLAYWRIGHT_ORIGIN: 'x' })
  ).toEqual(productionOrigins);
  expect(
    getAllowedOrigins({ DENDRITE_ENVIRONMENT: 't-x', PLAYWRIGHT_ORIGIN: 'x' })
  ).toEqual(['x']);
});
