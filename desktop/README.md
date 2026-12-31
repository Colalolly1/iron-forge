# Smick for Windows

Everything in the phone app, on a bigger screen: how much stronger you are, which muscles you've worked this week, every workout, every lift, your plan and templates, your measurements, and how to do each exercise with a figure that moves.

## Set up

1. **Install it.** Run `Smick-Setup-….exe`. Windows will probably say it doesn't recognise the publisher, because the installer isn't signed: choose **More info**, then **Run anyway**.
2. **Update the phone app** to 1.3.0 or later. Install it over the one you have. Don't uninstall the old one: that deletes your workouts.
3. **Link them, once.** On the PC choose **Link phone**, or **Settings**, then **Show the code**. If Windows asks about the network, choose **Allow**. On the phone open **Profile**, scroll down to **Link to your PC** and type the code.

From then on they sync by themselves whenever both are on the same Wi-Fi: when you finish a workout, when something changes, when the phone app opens, and now and then in the background. The PC app starts with Windows and keeps going with its window closed; there's a switch for that in Settings.

### If the phone can't find the PC

- Are both on the same Wi-Fi? A guest network usually keeps devices apart.
- Is your home Wi-Fi set to **Private network**? Windows Settings, Network & internet, your Wi-Fi's properties.
- Try the address: the PC shows it under the code, and the phone has a place to type it.

## Let Claude read your training

In Settings choose **Add to Claude**. The Claude app on the same PC opens and asks whether to install it. Then ask it things like "what did I bench last week?" or "is my back lagging?". It can look but not change anything. What it looks up is sent to Claude so it can answer you.

It works with the Claude app on this PC, not with Claude on the phone or on the web.

## How it works

- **Your data** is in `%APPDATA%\Smick\Data`: one readable file, a copy for each day for 30 days, and `replaced.jsonl`, which holds the older version of anything that was changed on both sides at once. Uninstalling the app leaves it all there.
- **Syncing** is direct, from the phone to the PC. Each side compares what it has with what the two last agreed on, so a change, an addition and a deletion can be told apart. If the same thing was changed on both, the later change wins and the other is put aside. If a lot of workouts vanish from one side at once, nothing is deleted until you say so.
- **The link** uses the code to agree on a key that never crosses the network (CPace), and everything after that is encrypted (XChaCha20-Poly1305). A code works for ten minutes and allows five guesses. The PC keeps the key in `device.json` beside your data, so don't share that file.
- **Nothing else** is contacted. The app has no updates, accounts or tracking, and its window can't open a web page.

The workout in progress, the rest timer, sounds and vibration stay on the phone. Workouts can be read on the PC but are edited on the phone; templates, the plan, measurements and your weekly goal can be changed on either.

## Build it

Needs Node 24 or later.

```bash
npm install          # in the main folder: the phone app's code is shared
cd desktop
npm install
npm start            # build and open it
npm run check        # types
npm test             # syncing, and the Claude add-on (run a build first)
node test/window.mjs node_modules/electron/dist/electron shots .   # opens every page (electron.exe on Windows)
npm run installer    # makes installer/Smick-Setup-….exe
```

On Linux the installer step also needs Wine, with 32-bit support.

The code that decides what to sync is shared with the phone and lives in `../src/sync`; the sums behind the charts are the phone's own, from `../src/utils`.
