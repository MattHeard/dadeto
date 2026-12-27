/** @type {import('../../core/build/process-utils.js').ProcessReaders} */
export const processReaders = {
  child(child) {
    if (child && typeof child.kill === 'function')
      return { terminate: child.kill.bind(child, 'SIGTERM') };
    return {};
  },
  files(fs) {
    if (typeof fs.utimes === 'function') return { update: fs.utimes.bind(fs) };
    return {};
  },
  error(error) {
    let message = String(error);
    if (error instanceof Error) message = error.message;
    return message;
  },
  stream(stream) {
    if (!stream || typeof stream.on !== 'function') return undefined;
    return {
      encode:
        typeof stream.setEncoding === 'function'
          ? stream.setEncoding.bind(stream)
          : undefined,
      on(event, handler) {
        if (event === 'data') stream.on(event, chunk => handler(String(chunk)));
        else stream.on(event, () => handler(''));
      },
    };
  },
};
