import { GoogleAuth } from 'google-auth-library';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const auth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const query = readFileSync(
  new URL('./billing-usage.sql', import.meta.url),
  'utf8'
);
const billing = {
  query,
  sha256: createHash('sha256').update(query).digest('hex'),
};
export const evidenceClient = {
  request: async options => (await auth.getClient()).request(options),
  billing,
};
