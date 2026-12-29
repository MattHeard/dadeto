/** @typedef {import('../../../../types/report-upload').Nonempty} Nonempty */
/**
 * @param {import('../../../../types/report-upload').UploadOptions} options Raw destination and report paths.
 * @returns {import('../../../../types/report-upload').Parsed<import('../../../../types/report-upload').UploadTarget>} Normalized destination and nonempty selection.
 */
export function parseUploadTarget({ bucketName, prefix, paths }) {
  const normalized = prefix.trim().replace(/^\/+|\/+$/g, '');
  if (!bucketName.trim() || !normalized)
    return {
      ok: false,
      error: 'Report upload requires a bucket and a unique nonempty prefix.',
    };
  if (!paths.length)
    return { ok: false, error: 'No report artifacts were selected.' };
  return {
    ok: true,
    value: {
      bucketName: /** @type {Nonempty} */ (bucketName),
      prefix: /** @type {Nonempty} */ (normalized),
      paths: /** @type {[string,...string[]]} */ (paths),
    },
  };
}

/**
 * @param {unknown} raw Credential command output.
 * @returns {import('../../../../types/report-upload').Parsed<Nonempty>} Trimmed credential or safe diagnostic.
 */
export function parseUploadToken(raw) {
  const token = typeof raw === 'string' ? raw.trim() : '';
  return token
    ? { ok: true, value: /** @type {Nonempty} */ (token) }
    : { ok: false, error: 'Could not obtain report upload credentials.' };
}
