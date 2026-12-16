# Production usage preparation

The original preflight missed the two billing reads. Their flag has a
different name and their dedicated identity needs its own price grant.
Check all nine handlers and keep the production page pilot off while
staging the registry. Run the isolated Stripe workflow before enabling
debits. Never assume a green purchase check exercises exhausted pools.
