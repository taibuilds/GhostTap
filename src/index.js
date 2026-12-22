import { requireOptionalNativeModule } from 'expo';
import { DevSettings, Dimensions, Keyboard, Platform } from 'react-native';

import { connect } from './connection.js';

const native = requireOptionalNativeModule('GhostTap');

function requireNative() {
  if (!native) {
    throw new Error(
      'This build does not contain the GhostTap native module. Make a new development build and install it.'
    );
  }
  return native;
}

const builtIn = {
  ping: () => {
    const { width, height } = Dimensions.get('screen');
    return { platform: `${Platform.OS} ${Platform.Version}`, native: native != null, width, height };
  },
  tree: async () => ({
    nodes: JSON.parse(await requireNative().getViewTree()),
    keyboard: Keyboard.metrics() ?? null,
  }),
  screenshot: async ({ scale }) => JSON.parse(await requireNative().screenshot(scale ?? 1)),
  touch: ({ fingers }) => requireNative().sendTouch(fingers),
  type: ({ text, point, clear, submit }) =>
    requireNative().insertText(text ?? '', point ?? [], clear ?? false, submit ?? false),
  hideKeyboard: () => Keyboard.dismiss(),
  reload: () => {
    setTimeout(() => DevSettings.reload(), 100);
  },
};

export function startGhostTap(commands = {}) {
  if (!__DEV__ || Platform.OS !== 'ios') return;

  const { url, bundleLoadedFromServer } =
    require('react-native/Libraries/Core/Devtools/getDevServer').default();
  if (!bundleLoadedFromServer) return;

  globalThis.__ghostTap?.stop();
  globalThis.__ghostTap = connect({
    devServerUrl: url,
    clientId: `${Platform.OS}-${Math.random().toString(36).slice(2, 6)}`,
    handlers: { ...builtIn, ...commands },
  });
}
