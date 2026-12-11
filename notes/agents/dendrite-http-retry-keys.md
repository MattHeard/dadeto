# Retry keys in the isolated Dendrite browser

Run 48802754262 timed out before the story POST and left the first moderation
page displayed. The Playwright artifact pw-logs.json showed randomUUID was
unavailable on the HTTP proxy. Generate opaque keys from four Web Crypto
random words per attempt and retain them across retries. Exercise new-story
and dendrite-fixture on the cloud proxy without a UUID shim.

The first fix joined four decimal words, which passed browser mocks but failed
the server UUID grammar. The shared submission-key module formats 16 random
bytes as UUIDv4. The submission-key Jest test calls the actual server validator.
The cloud probe also checks both moderation debits against the page snapshot.
