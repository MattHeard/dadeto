/**
 * Select the configured Firestore database, preserving nonblank IDs verbatim.
 * @param {{DATABASE_ID?: unknown, DENDRITE_ENVIRONMENT?: unknown}} environment Runtime settings.
 * @returns {string | undefined} Named database or undefined for the default client.
 */
export function parseDatabaseId(environment) {
  const id = environment.DATABASE_ID ?? environment.DENDRITE_ENVIRONMENT;
  return typeof id === 'string' && id.trim() !== '' && id !== '(default)'
    ? id
    : undefined;
}
