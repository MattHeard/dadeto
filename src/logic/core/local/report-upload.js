/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {{ok: boolean, status: number}} UploadResponse */
/** @typedef {{method: 'POST', headers: Record<string, string>, body: Uint8Array<ArrayBuffer>}} UploadRequest */
/** @typedef {(permission: AllowEffects, url: string, init: UploadRequest) => Promise<UploadResponse>} UploadFetch */
/** @typedef {{statFn: (permission: AllowEffects, path: string) => {isDirectory: () => boolean}|Promise<{isDirectory: () => boolean}>, readDirFn: (permission: AllowEffects, path: string) => string[]|Promise<string[]>, readFileFn: (permission: AllowEffects, path: string) => Uint8Array<ArrayBuffer>|Promise<Uint8Array<ArrayBuffer>>}} ArtifactFiles */

/** @typedef {{fileSystem: ArtifactFiles, pathModule: {join: (...parts: string[]) => string, basename: (path: string) => string}, fetchFn: UploadFetch}} UploadDependencies */

/**
 * Create new report objects without remote reads, listings, or deletion.
 * @param {UploadDependencies} dependencies File and transport operations.
 * @returns {(permission: AllowEffects, target: import('../../../../types/report-upload').UploadTarget, token: import('../../../../types/report-upload').Nonempty) => Promise<number>} Upload selected files and return their count.
 */
export function createReportWriter({ fileSystem, pathModule, fetchFn }) {
  return async (permission, target, token) => {
    const writeObject = createObjectWriter(
      permission,
      fetchFn,
      target.bucketName,
      token
    );
    let uploaded = 0;
    for (const localPath of target.paths) {
      const before = uploaded;
      await visit(
        localPath,
        `${target.prefix}/${pathModule.basename(localPath)}`
      );
      if (uploaded === before)
        throw new Error(`Cloud report artifact is empty: ${localPath}`);
    }
    return uploaded;

    /**
     * @param {string} localPath Source file or directory.
     * @param {string} objectName Exact destination object name.
     * @returns {Promise<void>} Uploads a file or recursively visits a directory.
     */
    async function visit(localPath, objectName) {
      const stat = await fileSystem.statFn(permission, localPath);
      if (stat.isDirectory()) {
        for (const name of await fileSystem.readDirFn(permission, localPath))
          await visit(
            pathModule.join(localPath, name),
            `${objectName}/${name}`
          );
        return;
      }
      const body = await fileSystem.readFileFn(permission, localPath);
      await writeObject(objectName, body);
      uploaded += 1;
    }
  };
}

/**
 * Bind one invocation's credentials and transport to per-file object creation.
 * @param {AllowEffects} permission Invocation permission.
 * @param {UploadFetch} fetchFn Permission-aware HTTP seam.
 * @param {string} bucketName Destination bucket.
 * @param {string} token Short-lived invocation credential.
 * @returns {(objectName: string, body: Uint8Array<ArrayBuffer>) => Promise<void>} Writes a new object or rejects without exposing credentials.
 */
function createObjectWriter(permission, fetchFn, bucketName, token) {
  return async (objectName, body) => {
    const url = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucketName)}/o?uploadType=media&name=${encodeURIComponent(objectName)}&ifGenerationMatch=0`;
    let response;
    try {
      response = await fetchFn(permission, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': contentType(objectName),
        },
        body,
      });
    } catch {
      throw new Error(`Cloud report transport failed: ${objectName}`);
    }
    if (!response.ok)
      throw new Error(
        `Cloud report upload failed (HTTP ${response.status}): ${objectName}`
      );
  };
}

/**
 * @param {string} objectName Destination file name.
 * @returns {string} MIME type for report rendering or download.
 */
function contentType(objectName) {
  const types = /** @type {Record<string, string>} */ ({
    html: 'text/html; charset=utf-8',
    json: 'application/json',
    png: 'image/png',
    svg: 'image/svg+xml',
    webm: 'video/webm',
    zip: 'application/zip',
    txt: 'text/plain; charset=utf-8',
    log: 'text/plain; charset=utf-8',
  });
  return (
    types[objectName.slice(objectName.lastIndexOf('.') + 1)] ??
    'application/octet-stream'
  );
}
