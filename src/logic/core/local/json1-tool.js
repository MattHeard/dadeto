/**
 * Bind the MCP tool to the fixed JSON1 capability. The local schema supplies
 * a string, which can still contain malformed JSON for JSON1 to report.
 * @param {(request: {capabilityId: 'JSON1', input: string}) => string} invokeCapability Shared capability dispatcher.
 * @returns {(args: {input: string}) => {content: [{type: 'text', text: string}]}} Text response handler.
 */
export function createJson1Tool(invokeCapability) {
  return ({ input }) => {
    const capabilityId = 'JSON1';
    const output = invokeCapability({ capabilityId, input });
    return {
      content: [
        { type: 'text', text: JSON.stringify({ capabilityId, output }) },
      ],
    };
  };
}
