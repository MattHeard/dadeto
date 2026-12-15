The first production purchase issued credits from payment_intent.succeeded before the Checkout completion arrived. The verified completion was marked ignored for issuance but retained the USD 10.00 subtotal, USD 1.90 tax and USD 11.90 total. A read-only local check matched those values to the purchase and the audit gross.

Match the signed session to the purchase and payment intent before comparing gross charges or prorating refunds. Keep credit pricing based on the subtotal. Missing or inconsistent evidence blocks refunds for purchases with a Checkout session. Legacy purchases without a session retain their original price basis.

Run the checkout-total and billing-runtime-core Jest suites. After rollout verify a fresh audit with zero discrepancies. A prior suspension stays latched for operator review. No live refund was requested.

Release test 49597611825 sent a second signed completion with only session ID, paid status and purchase ID. Counting events blocked the refund. Require at least one valid breakdown, accept identical totals and ignore a matching amount-free notification. Conflicting totals still block settlement. Exercise this with the existing Stripe browser test.
