<p align="center">
  <img src=".github/ghosttap-banner.svg" alt="GhostTap. Lets coding agents use your Expo app on a real iPhone" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo_SDK_57%2B-0E9F6E?style=for-the-badge&logo=expo&logoColor=white" alt="Expo SDK 57 or newer">
  <img src="https://img.shields.io/badge/iPhone-0284C7?style=for-the-badge&logo=apple&logoColor=white" alt="iPhone">
  <img src="https://img.shields.io/badge/Windows_%7C_macOS_%7C_Linux-4F46E5?style=for-the-badge" alt="Works from Windows, macOS and Linux">
  <img src="https://img.shields.io/badge/No_cable-7C3AED?style=for-the-badge" alt="No cable needed">
  <a href="LICENSE"><img src="https://img.shields.io/badge/MIT_license-C026D3?style=for-the-badge" alt="MIT license"></a>
</p>

I build my apps with AI coding agents, on Windows, with a real iPhone and no Mac. My agents could write a whole screen, but they couldn't see it. I still had to open the app, tap around and describe what was broken.

So I made GhostTap. **It gives my agent eyes and a finger.** It can look at my app on my iPhone, tap buttons, type, swipe and take screenshots, then fix what's wrong before telling me it's done.

- **No cable and no Mac.** I keep my phone and computer on the same Wi-Fi, and that's it.
- **No extra server.** I used the Expo dev server that's already running.
- **Works with any agent** that can run terminal commands, like Claude Code, Codex or Cursor.
- **Touches, not shortcuts.** I send taps through iOS like a finger would, instead of calling your `onPress` directly.
- **Development only.** I keep it out of release builds.

> [!NOTE]
> This is an early release. I pulled GhostTap out of my own app, where it worked on my iPhone running iOS 27. I haven't put this packaged version through a device build yet. If something breaks for you, please open an issue and I'll take a look.

## Install

You need an Expo app on SDK 57 or newer, Node 22 or newer, and an iPhone. It won't work in Expo Go, because GhostTap has native code.

### The easy way: let your agent do it

Paste this into your coding agent:

```text
Install GhostTap in this Expo app so you can see and use the app on my iPhone.
Read https://github.com/taibuilds/GhostTap first, then:

1. Check that this project uses Expo SDK 57 or newer and Node 22 or newer. Stop and tell me if not.
2. Run: npm install github:taibuilds/GhostTap
3. Add this to the root layout, or to the entry file if there is no root layout:
   if (__DEV__) {
     require('ghosttap').startGhostTap();
   }
   Keep the __DEV__ check and the require, so it stays out of release builds.
4. Check that expo-dev-client is installed and eas.json has a development profile. Set them up if not.
5. Add the "Checking your work on the phone" section from the GhostTap README to AGENTS.md or CLAUDE.md.
6. Show me what you changed, then ask me before starting an EAS build.
```

### By hand

**1. Install it**

```sh
npm install github:taibuilds/GhostTap
```

**2. Start it in your root layout** (usually `app/_layout.tsx` or `src/app/_layout.tsx`)

```js
if (__DEV__) {
  require('ghosttap').startGhostTap();
}
```

**3. Make a development build and install it on your iPhone**

```sh
npx expo install expo-dev-client
eas build --platform ios --profile development
```

You only do this once. You need a new build only when GhostTap's native code changes.

**4. Start your dev server and open the app on your phone**

```sh
npx expo start --dev-client
```

**5. Check that it's connected**, in a second terminal

```sh
npx ghosttap apps
```

You should see your iPhone in the list. If you do, you're done.

<details>
<summary><b>It's not working?</b></summary>

<br>

| What you see | What to do |
| --- | --- |
| `No apps connected` | Unlock your phone, open the development build, and make sure it loaded from this dev server |
| `No dev server at ...` | Start it with `npx expo start --dev-client`. If it isn't on port 8081, add `--url http://localhost:PORT` |
| `no native module: rebuild needed` | Your build was made before you installed GhostTap. Repeat step 3 |
| `The app is not in the foreground` | Open the app, or close the system popup that's covering it |
| `2 apps are connected` | Pick one with `--device`, using an ID from `npx ghosttap apps` |

</details>

## Prompts to try

Once your phone shows up in `npx ghosttap apps`, paste any of these into your agent.

**Try it out**

```text
Use GhostTap to look at my app on my iPhone. Run `npx ghosttap --help` first.
Then run `npx ghosttap tree`, take a screenshot, and tell me what's on the screen.
Open two or three other screens, and tell me if anything looks broken or out of place.
Don't buy anything, sign out, delete data or submit forms.
```

**Check something you just built**

```text
Check the change you just made on my iPhone with GhostTap.
Open the screen, use it like a real person would, and take a screenshot after each step.
Fix anything that looks wrong and check it again before telling me it's done.
Don't buy anything, sign out, delete data or submit forms.
```

**Understand how it works**

```text
Read the README and source code at https://github.com/taibuilds/GhostTap.
Explain in simple words how a tap gets from the terminal to my iPhone,
what it can't do, and how it stays out of my release builds.
```

## Make your agent remember it

I keep this in my `AGENTS.md`, so my agent checks its work without me asking. It works in `CLAUDE.md` too:

```md
## Checking your work on the phone

The app is open on a real iPhone. After changing the UI, check it there:

- `npx ghosttap tree` lists what is on screen. Start here, it is cheaper than a screenshot.
- `npx ghosttap screenshot` saves a PNG and prints its path.
- `npx ghosttap tap --text "Continue" --shot` taps, then takes a screenshot.
- `npx ghosttap --help` shows the rest.

Do not buy anything, sign out, delete data or submit forms unless asked.
```

## What your agent sees

I made the output short, so it doesn't eat up your agent's context:

```console
$ npx ghosttap tree
text "Edit username" @196,155 346x40
input "username" value="sam" @219,384 301x59 [focused]
button "Continue" @197,465 357x59
```

From there it can type, tap and look at the result:

```console
$ npx ghosttap type "ghost" --text "username" --clear
$ npx ghosttap tap --text "Continue" --shot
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

Add `--shot` to take a screenshot after an action, or `--json` for JSON output. If your dev server isn't on port 8081, pass `--url` or set `GHOSTTAP_URL`.

## Add your own commands

I use this to let my agent jump straight to a screen instead of tapping its way there:

```js
if (__DEV__) {
  const { router } = require('expo-router');
  require('ghosttap').startGhostTap({
    open: ({ path }) => router.navigate(`/${path}`),
  });
}
```

```sh
npx ghosttap call open path=settings
```

Leave out the leading slash. I learned the hard way that Git Bash on Windows rewrites arguments that start with one.

## How it works

```mermaid
flowchart LR
  A[Your agent] --> B[ghosttap command]
  B --> C[Expo dev server]
  C -- Wi-Fi --> D[Your app]
  D --> E[Reads the screen or taps]
```

Your app already talks to the Expo dev server it was loaded from, so I send commands through that same server. Inside the app, a small native module reads the screen or creates the touch.

## What it can't do

I'd rather you know these up front:

- It's iOS only.
- It only controls your own app. Permission popups, Apple sign-in, the purchase sheet and the keyboard are out of reach.
- Video, camera and some blur effects can be blank in screenshots.
- SwiftUI content is missing from `tree`. Your agent can still tap it by position.
- The app has to be open and the phone unlocked.
- I use private Apple APIs for the touches, so an iOS update can break them. You get an error message if a needed API is gone.
- Anyone who can reach your dev server can send commands, so use it on networks you trust.

## Is it safe for my App Store build?

Apple doesn't allow private APIs on the App Store, so I added three guards:

1. The native module is only linked in Debug builds.
2. The native code is wrapped in `#if DEBUG`.
3. `if (__DEV__)` drops the JavaScript from release bundles.

You can check an `.ipa` yourself. This should print `0`:

```sh
unzip -p app.ipa 'Payload/*' | grep -ac GhostTapModule
```

## Contributing

Issues and pull requests are welcome. To run the tests:

```sh
npm install
npm test
```

They run the CLI and connection code against a fake phone. They don't cover `ios/`, so please try native changes on a real device.

## License

I released GhostTap under the [MIT license](LICENSE). I adapted `ios/SyntheticTouch.m` from [KIF](https://github.com/kif-framework/KIF), which uses the [Apache License 2.0](licenses/KIF-LICENSE.txt).
