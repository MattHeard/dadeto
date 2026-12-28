import { normalizeStringArray } from '../../logic/boundary/local/values.js';
import { parseNotionToken } from '../../logic/boundary/local/notion-codex/token.js';

/**
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   tokenEnvNames?: string[]
 * }} [options] Token resolution options.
 * @returns {{ token: string, envName: string }} Resolved token.
 */
export function resolveNotionApiToken(options = {}) {
  const env = options.env ?? process.env;
  const names = normalizeStringArray(options.tokenEnvNames, [
    'NOTION_API_KEY',
    'NOTION_TOKEN',
  ]);
  const result = parseNotionToken(env, names);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
