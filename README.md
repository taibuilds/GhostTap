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

I build my apps on Windows with a real iPhone and no Mac, and most of the code gets written by AI agents these days. That works well until something looks off on the phone, because the agent has no idea. It can write a whole screen without ever seeing it, so I'd end up opening the app myself, tapping through everything and typing out what was wrong.

I looked for something that would let the agent check for itself, but what I found either needed a cable to set up or its own server running next to Expo. I just wanted it to work with the dev build I already had open, so I ended up making GhostTap.

It's a small native module plus a command line tool. Your agent can read what's on the screen, take screenshots, tap, swipe and type in your app, all over the same Wi-Fi and dev server you're already using. If it can run terminal commands it can use this, so Claude Code, Codex, Cursor and so on should all be fine.

The taps go through iOS as actual touches instead of just calling your `onPress`, which matters more than I expected, since a button that's covered by something else won't work for the agent either. None of it ends up in your release build.

> [!NOTE]
> This is still early. I pulled it out of my own app, where it works on my iPhone (iOS 27), but I haven't run this packaged version through a device build yet, so there might be a rough edge or two. If you hit one, open an issue and I'll have a look.

## Install

You'll need an Expo app on SDK 57 or newer, Node 22 or newer and an iPhone. Expo Go won't work since there's native code in here, so it has to be a development build.

### Let your agent do it

This is the easiest way, just paste this in and it should handle the rest:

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

### Or do it yourself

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

The build is the slow part, but you only need to redo it if GhostTap's native code changes.

**4. Start your dev server and open the app on your phone**

```sh
npx expo start --dev-client
```

**5. Check that it's connected**, in a second terminal

```sh
npx ghosttap apps
```

If your iPhone shows up in the list, you're good to go.

<details>
<summary><b>If it's not working</b></summary>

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

Once your phone shows up in that list, here are a few you can paste into your agent to get a feel for it.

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

I have something like this in my `AGENTS.md` so I don't have to keep asking for it. `CLAUDE.md` works the same way:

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

Mostly it works from a plain text version of the screen, because sending a screenshot every time gets expensive:

```console
$ npx ghosttap tree
text "Edit username" @196,155 346x40
input "username" value="sam" @219,384 301x59 [focused]
button "Continue" @197,465 357x59
```

The numbers are where to tap and how big each thing is. From there it can type, tap and take a screenshot to see what happened:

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

Tapping through five screens to reach the one you changed gets old, so you can register your own commands. This is the one I use to jump straight to a screen:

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

Leave out the leading slash if you're on Windows, because Git Bash turns `/settings` into a Windows folder path before the command even sees it, and that one took a bit to figure out.

## How it works

```mermaid
flowchart LR
  A[Your agent] --> B[ghosttap command]
  B --> C[Expo dev server]
  C -- Wi-Fi --> D[Your app]
  D --> E[Reads the screen or taps]
```

Your app is already connected to the Expo dev server it loaded from, so the commands go through that and there's nothing else to run or pair. On the phone, the native module either reads the screen or creates the touch.

## What it can't do

There are a few things worth knowing before you spend a build on it:

- It's iOS only for now
- It only sees your own app, so permission popups, Apple sign-in, the purchase sheet and the keyboard are out of reach
- Video, the camera and some blur effects can come out blank in screenshots
- SwiftUI content doesn't show up in `tree`, though the agent can still tap it by position
- The app has to be open with the phone unlocked
- The touches rely on private Apple APIs, so an iOS update could break them (you'll get an error saying what's missing)
- Anyone who can reach your dev server can send commands too, so I'd stick to networks you trust

## Is it safe for my App Store build?

Apple doesn't allow private APIs on the App Store, so I was careful about this part and there are three separate things keeping it out:

1. The native module is only linked in Debug builds
2. The native code is wrapped in `#if DEBUG`
3. `if (__DEV__)` drops the JavaScript from release bundles

If you want to check an `.ipa` yourself before submitting, this should print `0`:

```sh
unzip -p app.ipa 'Payload/*' | grep -ac GhostTapModule
```

## Contributing

Issues and pull requests are welcome, especially if you try it on a different iPhone or iOS version than mine. To run the tests:

```sh
npm install
npm test
```

They use a fake phone, so they cover the CLI and the connection but nothing in `ios/`. If you change the native side, try it on a real device first.

## License

MIT, see [LICENSE](LICENSE). The touch code in `ios/SyntheticTouch.m` is adapted from [KIF](https://github.com/kif-framework/KIF), which is under the [Apache License 2.0](licenses/KIF-LICENSE.txt).
