<p align="center">
  <img src=".github/ghosttap-banner.svg" alt="GhostTap. Lets coding agents use your Expo app on a real iPhone" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo_SDK-57%2B-26262d" alt="Expo SDK 57 or newer">
  <img src="https://img.shields.io/badge/platform-iOS-26262d" alt="iOS">
  <img src="https://img.shields.io/badge/works_from-Windows_%7C_macOS_%7C_Linux-26262d" alt="Works from Windows, macOS and Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-26262d" alt="MIT license"></a>
</p>

AI coding agents can write your app, but they usually can't see it running. So you end up opening each screen, tapping around and describing what's broken.

**GhostTap gives your agent eyes and a finger.** It can look at your Expo app on your real iPhone, tap buttons, type, scroll and take screenshots. It can check its own work before telling you it's done.

- **No cable and no Mac.** Your phone and computer just need to be on the same Wi-Fi.
- **No extra server.** GhostTap uses the Expo dev server you already run.
- **Works with any agent** that can run terminal commands, such as Claude Code, Codex or Cursor.
- **Touches, not shortcuts.** Taps go through iOS like a finger would, instead of calling your `onPress` directly.
- **Development only.** It stays out of your release builds.

> [!NOTE]
> GhostTap is an early release. It was pulled out of an app where it worked on one iPhone running iOS 27, and this packaged version has not been through a device build yet. If something breaks, please open an issue.

## See it in action

You ask your agent:

> Add a username screen, then check on my phone that it works.

After writing the code, the agent looks at the screen:

```console
$ npx ghosttap tree
text "Edit username" @196,155 346x40
input "username" value="sam" @219,384 301x59 [focused]
button "Continue" @197,465 357x59
```

Then it tries the screen out:

```console
$ npx ghosttap type "ghost" --text "username" --clear
$ npx ghosttap tap --text "Continue" --shot
```

`--shot` saves a screenshot, so the agent can see the result and fix anything that looks wrong.

## Install

You need Expo SDK 57 or newer, a development build and Node 22 or newer. GhostTap has native code, so it does not work in Expo Go.

**1. Add the package**

```
npm install github:taibuilds/GhostTap
```

**2. Start it in your root layout**

```js
if (__DEV__) {
  require('ghosttap').startGhostTap();
}
```

Keep the `if (__DEV__)` and `require`. Together they keep GhostTap out of your release JavaScript.

**3. Make a new development build and install it**

```
eas build --platform ios --profile development
```

**4. Start the dev server and open the app**

```
npx expo start --dev-client
```

Then, in a second terminal, check that your phone is listed:

```
npx ghosttap apps
```

## Tell your agent about it

Add this to your `AGENTS.md` or `CLAUDE.md`:

```md
## Checking your work on the phone

The app is open on a real iPhone. After changing the UI, check it there:

- `npx ghosttap tree` lists what is on screen. Start here, it is cheaper than a screenshot.
- `npx ghosttap screenshot` saves a PNG and prints its path.
- `npx ghosttap tap --text "Continue" --shot` taps, then takes a screenshot.
- `npx ghosttap --help` shows the rest.

Do not buy anything, sign out, delete data or submit forms unless asked.
```

## Commands

| Command | What it does |
| --- | --- |
| `tree` | Lists what is on screen, with tap positions |
| `screenshot` | Saves a PNG and prints its path |
| `tap --text "Save"` | Taps by text. Also `--id save` or `tap 180 420` |
| `longpress --id card` | Presses and holds |
| `swipe up` | Swipes. Also `swipe 300 400 50 400` |
| `type "hello" --id name` | Focuses a field and types |
| `wait --text "Done"` | Waits for something to appear, or go with `--gone` |
| `hide-keyboard` | Closes the keyboard |
| `reload` | Reloads the app and waits for it to come back |
| `call <name> key=value` | Runs one of your own commands |
| `apps` | Lists connected phones |

Add `--shot` to take a screenshot after an action, or `--json` for JSON output. If your dev server is not on port 8081, pass `--url` or set `GHOSTTAP_URL`.

## Your own commands

Give your agent shortcuts, such as jumping straight to a screen:

```js
if (__DEV__) {
  const { router } = require('expo-router');
  require('ghosttap').startGhostTap({
    open: ({ path }) => router.navigate(`/${path}`),
  });
}
```

```
npx ghosttap call open path=settings
```

Leave out the leading slash. Git Bash on Windows rewrites arguments that start with one.

## How it works

```mermaid
flowchart LR
  A[Your agent] --> B[ghosttap command]
  B --> C[Expo dev server]
  C -- Wi-Fi --> D[Your app]
  D --> E[Reads the screen or taps]
```

The app connects to the dev server it was loaded from. The CLI sends a command through that server, and the native module reads the screen or creates the touch.

## Limits

- iOS only.
- It only controls your app. Permission popups, Apple sign-in, the purchase sheet and the keyboard are out of reach.
- Video, camera and some blur effects can be blank in screenshots.
- SwiftUI content is missing from `tree`. Tap it by position instead.
- The app must be open and the phone unlocked.
- Touches use private Apple APIs, so an iOS update can break them. You get an error message if a needed API is gone.
- Anyone who can reach your dev server can send commands. Use it on networks you trust.

## Release builds

Private APIs are not allowed on the App Store, so GhostTap has three guards: the native module is only linked in Debug builds, its native code is wrapped in `#if DEBUG`, and `if (__DEV__)` drops the JavaScript.

To check an `.ipa` yourself, this should print `0`:

```
unzip -p app.ipa 'Payload/*' | grep -ac GhostTapModule
```

## Development

```
npm install
npm test
```

The tests run the CLI and connection code against a fake phone. They do not cover `ios/`, so try native changes on a device.

## License

MIT. `ios/SyntheticTouch.m` is adapted from [KIF](https://github.com/kif-framework/KIF), under the [Apache License 2.0](licenses/KIF-LICENSE.txt).
