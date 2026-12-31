import { chatView } from '../logic/core/browser/chat-view.js';
/** @typedef {{messages: Array<{role: string, content: string}>, pending: boolean, error: string}} ChatState */

/**
 * Render an in-memory chat state into the page's message and status controls.
 * @param {ChatState} state Current controller state.
 * @param {HTMLElement} messagesNode Message list element.
 * @param {HTMLElement} statusNode Status element.
 * @param {HTMLButtonElement} sendButton Submit button.
 * @returns {void} Updates visible chat state.
 */
export function renderOpenAIChatState(
  state,
  messagesNode,
  statusNode,
  sendButton
) {
  messagesNode.replaceChildren(
    ...state.messages.map(message => {
      const item = messagesNode.ownerDocument.createElement('li');
      item.dataset.role = message.role;
      item.textContent = message.content;
      return item;
    })
  );
  const view = chatView(state);
  statusNode.textContent = view.text;
  statusNode.dataset.error = view.error;
  sendButton.disabled = view.disabled;
}
