import {
  parseUploadTarget,
  parseUploadToken,
} from '../logic/boundary/local/report-upload.js';
import { createReportWriter } from '../logic/core/local/report-upload.js';

/** @typedef {import('../../types/allow-effects').AllowEffects} AllowEffects */
/**
 * @param {import('../logic/core/local/report-upload.js').UploadDependencies & {getAccessTokenFn: (permission: AllowEffects) => string|Promise<string>}} dependencies Permission-aware upload operations.
 * @returns {(permission: AllowEffects, options: import('../../types/report-upload').UploadOptions) => Promise<number>} Upload selected reports.
 */
export function createPlaywrightArtifactUploader(dependencies) {
  const uploadReport = createReportWriter(dependencies);
  return async (permission, options) => {
    const target = parseUploadTarget(options);
    if (!target.ok) throw new Error(target.error);
    let raw;
    try {
      raw = await dependencies.getAccessTokenFn(permission);
    } catch {
      // Discard provider errors that can contain credentials.
    }
    const token = parseUploadToken(raw);
    if (!token.ok) throw new Error(token.error);
    return uploadReport(permission, target.value, token.value);
  };
}
