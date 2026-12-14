The old offers endpoint also handled refunds. A 30-day Cloud Run request
log search found no production POSTs to prod-billing-packages. Sandbox
49246891122 passed the hosted payment assertions with the split routes.
Pin refunds v1 alongside the verified checkout release. Check both read
functions for the reads identity and absence of Stripe secrets after deploy.
Keep shared grants until rollback and remaining consumers are checked.
