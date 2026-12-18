import { bindEffectBoundary, createEffectFetchFn } from './allow-effects.js';
import { createEffectStorage } from './storage-adapter.js';
import { createSubmissionKey } from '../core/browser/submission-key.js';

const endpoint = 'https://europe-west1-irien-465710.cloudfunctions.net/prod-report-for-moderation';

function message(response) {
  if (response.ok) return 'Thanks for your report.';
  if (response.status === 402)
    return 'Insufficient credits. Your report was not sent. Try again after shared credits reset at midnight UTC.';
  if (response.status === 409) return 'This report has already been submitted.';
  return 'Your report could not be submitted. Please try again later.';
}

// Published pages have an inline onclick and no data-variant. Replace it,
// rather than registering a second listener that would submit twice.
export function installVariantReport(link, path) {
  if (!link) return;
  const variant = link.dataset.variant || /^\/p\/(\d+[a-z]+)\.html$/i.exec(path)?.[1];
  let pending = false;
  link.onclick = async event => {
    event.preventDefault();
    if (pending) return;
    pending = true;
    try {
      if (!variant) throw new Error('Missing variant');
      const response = await bindEffectBoundary(async permission => {
        const storage = createEffectStorage(sessionStorage);
        const key = 'anonymousReporterId';
        const id = storage.getItem(key) || createSubmissionKey();
        storage.setItem(permission, key, id);
        return createEffectFetchFn(globalThis.fetch.bind(globalThis))(permission, endpoint, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ variant, anonymousReporterId: id }),
        });
      });
      alert(message(response));
    } catch {
      alert('Unable to confirm your report. Please try again later.');
    } finally {
      pending = false;
    }
  };
}
