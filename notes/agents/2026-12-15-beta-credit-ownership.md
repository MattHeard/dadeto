# First operator checkout

Both 09:11 and 09:13 UTC POSTs returned 403. The production database had
no ownership links, purchases or checkout budget. Sandbox tests seed links
and therefore missed this prerequisite. The UI now distinguishes an unlinked
account from a transient failure.

After normal approval, Firebase verification and package checks, only the
production ADMIN_UID can initialize its own missing account. Firestore creates
the ownership link and a random, zero-credit record in one transaction. Existing
links remain authoritative. A customer without a link needs manual review.
Never infer ownership from existing balances, email or browser parameters.

Keep approval off during deployment. Test the first checkout with the operator
and cancel before payment. Verify one link, a zero balance and no payment.
Cancellation does not release a pending slot until expiry. Other beta users
still require separately verified enrollment before expanding access.
