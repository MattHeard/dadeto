import { requireString } from '../../core/local/config-utils.js';
import { createJsonPostOptions } from '../../core/index.js';
import { buildReplyPayload } from '../../logic/core/local/notion-codex/reply.js';
import { parseNotionResponse } from '../../logic/boundary/local/notion-codex/response.js';

const DEFAULT_NOTION_VERSION = '2026-03-11';
const NOTION_API_BASE_URL = 'https://api.notion.com/v1';

/**
 * @param {{
 *   pageId: string,
 *   runId: string,
 *   message: string,
 *   token: string,
 *   notionVersion?: string,
 *   fetchImpl: (permission: import('../../../types/allow-effects').AllowEffects, ...args: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>,
 *   bindEffectBoundary: import('../../../types/allow-effects').AllowEffectsBoundary,
 * }} options Comment options.
 * @returns {Promise<unknown>} Notion API response payload.
 */
export async function appendNotionCodexReply(options) {
  const pageId = requireString(options.pageId, 'pageId');
  const runId = requireString(options.runId, 'runId');
  const message = requireString(options.message, 'message');
  const token = requireString(options.token, 'token');
  if (typeof options.fetchImpl !== 'function') {
    throw new Error(
      'A fetch implementation is required to call the Notion API.'
    );
  }

  const response = await options.bindEffectBoundary(permission =>
    options.fetchImpl(
      permission,
      `${NOTION_API_BASE_URL}/comments`,
      createJsonPostOptions(buildReplyPayload({ pageId, runId, message }), {
        Authorization: `Bearer ${token}`,
        'Notion-Version': options.notionVersion ?? DEFAULT_NOTION_VERSION,
      })
    )
  );

  const result = parseNotionResponse(
    response.ok,
    response.status,
    await response.text()
  );
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
