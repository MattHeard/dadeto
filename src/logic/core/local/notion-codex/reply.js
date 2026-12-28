const CHUNK_SIZE = 1800;

/**
 * Format a marked Codex comment in Notion rich text chunks.
 * @param {{runId: string, message: string}} options Reply content.
 * @returns {Array<{type:'text', text:{content:string}}>} Ordered comment fragments.
 */
export function buildReplyRichText({ runId, message }) {
  const comment = `Codex reply ${runId}\n\n${message}`.trim();
  const length = Math.ceil(comment.length / CHUNK_SIZE);
  return Array.from({ length }, (_, index) => {
    const start = index * CHUNK_SIZE;
    const content = comment.slice(start, start + CHUNK_SIZE);
    return { type: 'text', text: { content } };
  });
}

/**
 * Prepare the Notion comment endpoint payload.
 * @param {{pageId:string,runId:string,message:string}} reply Validated reply.
 * @returns {{parent:{page_id:string},rich_text:ReturnType<typeof buildReplyRichText>}} Comment payload.
 */
export function buildReplyPayload(reply) {
  const pageIdKey = 'page_id';
  const richTextKey = 'rich_text';
  return {
    parent: { [pageIdKey]: reply.pageId },
    [richTextKey]: buildReplyRichText(reply),
  };
}
