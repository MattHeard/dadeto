# Harness

Run `npm run build:browser` and serve the generated public directory. Open
`/billing-cost-calculator/` and check that the default output contains
`"candidatePriceCredits": 17`. Replace the input with `{` and submit to verify
that the output clears and an error appears. Restore the sample and submit
to verify recovery.

Run the shared pricing regression with
`node scripts/run-jest.js --runInBand test/core/cloud/billing/cost-registry-core.test.js`.
