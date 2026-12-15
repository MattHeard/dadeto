# Google sign-in session storage

The mobile menu stayed signed out after Google authentication. The credential
callback used the two-argument Storage contract with an adapter that consumed
the first argument as an effect permission. Pass native session storage to
Google auth and keep the permission-aware adapter for author UUID caching.
Exercise the actual credential callback in test/browser/googleAuth.test.js
with a synthetic Firebase result and isolate the cached Google client per test.
Build Dendrite and then cloud to verify infra/googleAuth.js. Confirm sign-in,
same-tab refresh and sign-out on the production phone before resuming checkout.
