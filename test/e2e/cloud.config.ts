import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const chromiumArgs = [
  '--headless=new',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--use-gl=swiftshader',
];

const extraChromiumArgs = (process.env.CHROMIUM_EXTRA_ARGS || '')
  .split(' ')
  .filter(Boolean);

const apiBaseUrl = process.env.API_BASE_URL;
const allowedPorts = apiBaseUrl
  ? new Set(
      [
        new URL(apiBaseUrl).port,
        new URL(
          process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL ?? apiBaseUrl
        ).port,
      ].filter(Boolean)
    )
  : new Set();

if (allowedPorts.size > 0) {
  extraChromiumArgs.push(
    `--explicitly-allowed-ports=${[...allowedPorts].join(',')}`
  );
}

export default defineConfig({
  testDir: '.',
  testIgnore: ['**/local/**'],
  outputDir: resolve('test-results'),
  reporter: [
    ['list'],
    [
      'json',
      { outputFile: resolve('test-results/stripe-playwright-results.json') },
    ],
    ['html', { outputFolder: resolve('playwright-report'), open: 'never' }],
  ],
  workers: 1,
  testMatch: [
    '**/api-key-credit-v2.spec.ts',
    '**/dendrite-fixture.spec.ts',
    '**/new-story.spec.ts',
    '**/payment-webhook.spec.ts',
    '**/stripe-real-payment.spec.ts',
    '**/search-function.spec.ts',
    '**/get-author-uuid-v2.spec.ts',
    '**/tetracube.spec.ts',
    '**/paint-layout.spec.ts',
    '**/duospace.spec.ts',
    '**/supply-chain-nowcasting.spec.ts',
  ],
  projects: [
    {
      name: 'chromium',
      use: {
        launchOptions: { args: [...chromiumArgs, ...extraChromiumArgs] },
      },
    },
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL,
  },
});
