# Initial variant render correlation

Use creation metadata only on the absent-to-present variant transition.
A later moderation change or dirty-marker update can touch the same
document, so neither should inherit the older writing intent.
