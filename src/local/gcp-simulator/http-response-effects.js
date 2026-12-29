/** @typedef {import('../../core/local/gcp-simulator/simulator.js').SimulatorHttp} SimulatorHttp */

/** @type {SimulatorHttp['setHttpResponseHeader']} */
export function setHttpResponseHeader(permission, response, name, value) {
  void permission;
  response.set(name, value);
}

/** @type {SimulatorHttp['sendHttpResponse']} */
export function sendHttpResponse(permission, response, result) {
  void permission;
  const target = response.status(result.status);
  target[result.method](result.body);
}

/** @type {SimulatorHttp['createResponseEffects']} */
export function createResponseEffects(response) {
  return {
    setHeader(permission, name, value) {
      void permission;
      return response.setHeader?.(name, value);
    },
    setStatus(permission, status) {
      void permission;
      return response.status(status);
    },
    sendJson(permission, body, status) {
      void permission;
      const target = status === undefined ? response : response.status(status);
      return target.json(body);
    },
  };
}

/** @type {SimulatorHttp['createErrorLogger']} */
export function createErrorLogger(logger) {
  return (permission, message, error) => {
    void permission;
    logger?.error?.(message, error);
  };
}
