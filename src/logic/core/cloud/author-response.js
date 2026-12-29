/**
 * Build the stable success response for author UUID callers.
 * @param {string} uuid Author UUID.
 * @returns {{status: 200, body: {uuid: string}}} HTTP response.
 */
export function createAuthorUuidResponse(uuid) {
  return { status: 200, body: { uuid } };
}

/**
 * Return a UUID only after billing settlement is confirmed.
 * @param {string} uuid Stored author UUID.
 * @param {boolean} settled Whether the operation is settled.
 * @returns {{status:503,body:{error:'operation_settlement_pending'}}|ReturnType<typeof createAuthorUuidResponse>} Operation response.
 */
export function operationResponse(uuid, settled) {
  if (!settled)
    return { status: 503, body: { error: 'operation_settlement_pending' } };
  return createAuthorUuidResponse(uuid);
}
