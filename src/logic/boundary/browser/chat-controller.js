import { chatFailure } from '../../core/browser/chat-failure.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

/** @typedef {{role: 'user'|'assistant', content: string}} OpenAIChatMessage */
/** @typedef {{messages: OpenAIChatMessage[], pending: boolean, error: string}} OpenAIChatState */
/** @typedef {{ok: boolean, status: number, json: () => Promise<unknown>}} ChatResponse */

/**
 * Create a browser chat controller that retries uncertain sends with the same
 * idempotency key and keeps conversation data in memory only.
 * @param {{getEndpoint: () => Promise<string>, getIdToken: () => string|null|Promise<string|null>, signIn: () => Promise<unknown>, createIdempotencyKey: () => string, bindEffectBoundary: (handler: (permission: AllowEffects) => Promise<ChatResponse>) => Promise<ChatResponse>, postMessage: (permission: AllowEffects, endpoint: string, token: string, idempotencyKey: string, messages: OpenAIChatMessage[]) => Promise<ChatResponse>, onStateChange?: (state: OpenAIChatState) => void}} deps Browser dependencies.
 * @returns {{getState: () => OpenAIChatState, send: (text: string) => Promise<'sent'|'failed'|'rejected'>}} Chat commands and state.
 */
export function createOpenAIChatController(deps) {
  /** @type {OpenAIChatState} */
  let state = { messages: [], pending: false, error: '' };
  /** @type {{content: string, idempotencyKey: string, messages: OpenAIChatMessage[]}|null} */
  let retryAttempt = null;

  /**
   * Publish a partial state update.
   * @param {Partial<OpenAIChatState>} next Updated state values.
   * @returns {void} Publishes a state change.
   */
  function publish(next) {
    state = { ...state, ...next };
    deps.onStateChange?.(getState());
  }

  /** @returns {OpenAIChatState} Current state snapshot. */
  function getState() {
    return {
      ...state,
      messages: state.messages.map(message => ({ ...message })),
    };
  }

  /**
   * Send a user message or retry its uncertain prior attempt.
   * @param {string} text User message.
   * @returns {Promise<'sent'|'failed'|'rejected'>} Send result.
   */
  async function send(text) {
    const content = typeof text === 'string' ? text.trim() : '';
    if (state.pending || !content) return 'rejected';
    if (retryAttempt && retryAttempt.content !== content) {
      publish({ error: 'Retry the previous message before sending another.' });
      return 'rejected';
    }

    const resolved = await resolveAccess(deps);
    if (!resolved.ok) {
      publish({ error: resolved.error });
      return 'failed';
    }
    const access = resolved.value;
    if (!access.token) {
      await deps.signIn();
      publish({ error: 'Sign in to send a message.' });
      return 'failed';
    }
    retryAttempt ??= {
      content,
      idempotencyKey: deps.createIdempotencyKey(),
      messages: [...state.messages.slice(-10), { role: 'user', content }],
    };
    publish({ pending: true, error: '' });
    return submitMessage(deps, access, retryAttempt, publish);
  }

  /**
   * Send one request through the injected permission boundary.
   * @param {typeof deps} dependencies Browser dependencies.
   * @param {{endpoint: string, token: string}} access Authenticated request config.
   * @param {NonNullable<typeof retryAttempt>} attempt Idempotent request.
   * @param {(next: Partial<OpenAIChatState>) => void} update State publisher.
   * @returns {Promise<'sent'|'failed'>} Outcome.
   */
  async function submitMessage(dependencies, access, attempt, update) {
    try {
      const response = await dependencies.bindEffectBoundary(permission =>
        dependencies.postMessage(
          permission,
          access.endpoint,
          access.token,
          attempt.idempotencyKey,
          attempt.messages
        )
      );
      const body = await response.json();
      if (!response.ok) return handleChatError(body, response.status, update);
      const reply = responseField(body, 'reply');
      const content = typeof reply === 'string' ? reply.trim() : '';
      if (!content) {
        update({
          pending: false,
          error: 'The chat response was incomplete. Retry it.',
        });
        return 'failed';
      }
      retryAttempt = null;
      update({
        messages: [...attempt.messages, { role: 'assistant', content }],
        pending: false,
        error: '',
      });
      return 'sent';
    } catch {
      update({
        pending: false,
        error: 'The reply could not be confirmed. Retry the same message.',
      });
      return 'failed';
    }
  }

  /**
   * Resolve the current endpoint and signed-in identity.
   * @param {typeof deps} dependencies Browser dependencies.
   * @returns {Promise<{ok:true,value:{endpoint:string,token:string}}|{ok:false,error:string}>} Endpoint and current identity token.
   */
  async function resolveAccess(dependencies) {
    try {
      const [endpoint, token] = await Promise.all([
        dependencies.getEndpoint(),
        dependencies.getIdToken(),
      ]);
      if (typeof endpoint === 'string' && endpoint) {
        return {
          ok: true,
          value: { endpoint, token: typeof token === 'string' ? token : '' },
        };
      }
    } catch {
      // Lookup failures and missing configuration share the same public message.
    }
    return { ok: false, error: 'The chat service is not configured.' };
  }

  /**
   * Preserve uncertain requests for a same-key retry.
   * @param {unknown} body Error body.
   * @param {number} status HTTP status.
   * @param {(next: Partial<OpenAIChatState>) => void} update State publisher.
   * @returns {'failed'} Error result.
   */
  function handleChatError(body, status, update) {
    const code = responseField(body, 'error');
    const errorCode = typeof code === 'string' ? code : 'chat_unavailable';
    const failure = chatFailure(status, errorCode);
    if (failure.resetAttempt) retryAttempt = null;
    update({ pending: false, error: failure.message });
    return 'failed';
  }

  return { getState, send };
}

/**
 * @param {unknown} body Decoded service response.
 * @param {'reply'|'error'} field Requested property.
 * @returns {unknown} Field from an object response, absent for non-records.
 */
function responseField(body, field) {
  return body !== null && typeof body === 'object' && !Array.isArray(body)
    ? /** @type {Record<string,unknown>} */ (body)[field]
    : undefined;
}
