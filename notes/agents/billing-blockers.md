# Checkout ownership and pending refunds

The sandbox refund previously raced a paid status lookup. Put the hold on the purchase lot inside the refund transaction. Filter held lots after legacy migration to avoid turning the same money back into spendable credits. A prior reservation may return credits during the hold. Track those returns and reverse only the original quote. Keep ambiguous responses held for provider reconciliation. A matching failed or canceled event releases the hold.

The first-checkout fixture now uses a separate verified UID with no seeded ownership. Expect a null overview balance before checkout and zero after cancellation. Existing ownership wins and inconsistent customer links fail closed. Keep the paid fixture separate and poll status while the refund is in progress to detect regressions.

Both cloud retries stopped at the single-element price locator before payment. Check rendered text across visible frames for the exact package amount before Pay. Keep the merchant price and settlement checks independent.
