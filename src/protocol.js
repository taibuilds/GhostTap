export const RELAY_PATH = '/expo-dev-plugins/broadcast';

const PLUGIN_NAME = 'ghosttap';

export const encodeRequest = (request) => encode('request', request);
export const encodeResponse = (response) => encode('response', response);

export const decodeRequest = (data) => decode('request', data);
export const decodeResponse = (data) => decode('response', data);

function encode(method, payload) {
  return JSON.stringify({ messageKey: { pluginName: PLUGIN_NAME, method }, payload });
}

function decode(method, data) {
  if (typeof data !== 'string') return null;
  try {
    const message = JSON.parse(data);
    const key = message?.messageKey;
    return key?.pluginName === PLUGIN_NAME && key.method === method ? message.payload : null;
  } catch {
    return null;
  }
}
