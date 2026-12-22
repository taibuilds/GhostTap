import { decodeRequest, encodeResponse, RELAY_PATH } from './protocol.js';

const FIRST_RETRY_MS = 500;
const MAX_RETRY_MS = 5000;

export function connect({ devServerUrl, clientId, handlers }) {
  const url = devServerUrl.replace(/^http/, 'ws').replace(/\/+$/, '') + RELAY_PATH;
  let socket = null;
  let retryTimer;
  let retryDelay = FIRST_RETRY_MS;
  let stopped = false;
  let queue = Promise.resolve();

  async function run(request) {
    const reply = { id: request.id, from: clientId };
    try {
      if (!Object.hasOwn(handlers, request.command)) {
        const known = Object.keys(handlers).join(', ');
        throw new Error(`Unknown command "${request.command}". This app has: ${known}`);
      }
      return { ...reply, ok: true, result: await handlers[request.command](request.params ?? {}) };
    } catch (error) {
      return { ...reply, ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  function open() {
    const current = new WebSocket(url);
    socket = current;

    current.onopen = () => {
      retryDelay = FIRST_RETRY_MS;
    };
    current.onmessage = (event) => {
      const request = decodeRequest(event.data);
      if (!request || (request.to && request.to !== clientId)) return;

      const answer = async () => {
        const response = await run(request);
        if (current.readyState === WebSocket.OPEN) current.send(encodeResponse(response));
      };
      if (request.command === 'ping') answer();
      else queue = queue.then(answer);
    };
    current.onerror = () => {};
    current.onclose = () => {
      if (stopped || socket !== current) return;
      retryTimer = setTimeout(open, retryDelay);
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
    };
  }

  open();

  return {
    stop() {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
    },
  };
}
