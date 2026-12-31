# Smick

An offline strength-training workout tracker for Android, built with React Native and Expo.

Smick is built around one idea: logging a set should take a few seconds, and your training history should stay yours. There are no accounts. Everything is stored on the phone, and you can back it all up to a file whenever you like. The only thing it ever talks to is your own PC, over your home Wi-Fi, and only if you link one.

It used to be called Iron Forge. The repo, the app's ID (`com.ironforge.app`) and the names its data is stored under still say so, on purpose: changing them would make the phone treat it as a different app and leave your workouts behind.

## Features

- **Plan from the week itself**: a week strip on Home shows what is planned each day. Give a template a weekly pattern, or set a one-off choice (or a rest day) for a single date. A month calendar sits behind it. The week runs Monday to Sunday by default, or Sunday if you prefer.
- **Templates you start from Home**: tap a template and it opens before it starts, so you can see what you are about to do. If a workout is already running, you choose between carrying on with it or replacing it. There is no dead end.
- **Target templates**: instead of fixed exercises, a template can ask for sets per body part. You pick the exercises in the gym, and the template tracks progress and counts body parts by itself. Legs break down into quads, hamstrings, glutes, adductors, abductors and calves; back into lats, upper back, lower back and traps; shoulders into front, side and rear delts.
- **Fast set entry**: logging uses the app's own number pad, not the phone keyboard, so nothing covers the set you are typing and the list never jumps. Next moves weight to reps to the next set. Done ticks the set. There are minus and plus steps from last time's value.
- **Faded previous sets**: last time's numbers show beside each set as a guide. Supersets, warm-ups, drop sets and optional RPE are supported.
- **Rest timer that survives the phone**: it runs off an end timestamp, not a counting loop, so it stays accurate after the app is backgrounded. With the app open it rings an in-app bell and vibrates. With the app closed, a scheduled notification does the same with a custom bell sound. Extending the timer reschedules that notification. Sound and vibration have their own switches, and each exercise can have its own rest time.
- **Saved mid-workout**: the active workout is written to storage as you go and restored on launch. Finishing is guarded against a double tap saving the workout twice.
- **History and detail**: newest workout first, with the start time on every row. Open any workout for the full breakdown.
- **Stats**: how much stronger you are overall, over a month, three months or since you started, with a line over time. Under it each body part, and every exercise (estimated one-rep max; assisted lifts go by how little help you used), plus the next thing to beat, sessions this week and new bests. Body measurements appear next to the strength they belong to once there are two to compare. Personal records are detected and can be rebuilt from history.
- **Tools**: a 1RM calculator (Epley, Brzycki, Lombardi and O'Connor, averaged) and a plate calculator for lbs or kg bars.
- **How to do each exercise**: open any built-in exercise from the Exercises list and tap How to in the corner. A figure moves through it, with arrows for where to go next, each step in plain words, and a short list of what to get right. The muscles it works are striped. Pause it, hold any step, or turn it to see it from another side. It steps like a flip book because smooth film smears on e-ink.
- **Exercise library**: about 550 built-in exercises, plus your own custom ones. Notes per exercise, a separate note that shows only the next time you do it, and a history view per exercise.
- **Import and export, no lock-in**:
  - Import a workout CSV from the Strong app. Exercises are matched by exact name or a checked list of Strong's names, and any others are added as custom exercises. Before anything is saved it shows what will be added and where each exercise goes. Workouts already in your log are left out, and the import can be undone.
  - Export one session, a week, a month, a year or everything, and either save it to the phone's Downloads folder or share it.
  - Workouts go out as CSV in a Strong-compatible format. Duration is included so a re-import keeps it. Only completed sets are written.
  - Export body measurements as CSV.
  - Export and import templates and custom exercises as JSON, to share between phones.
  - Back up all data to a single JSON file and restore from it.
- **Body measurements**: weight, body fat, chest, waist and bicep, tracked over time.
- **Safe saves**: if stored data cannot be parsed, the app stops with an error rather than writing over what it could not read.
- **On your PC too**: a Windows app shows all of it as a dashboard, in full colour. Link the phone once with a code and the two keep in step over your home Wi-Fi, both ways, with no account and nothing sent to a company. It can also let Claude read your training, if you add that. See [desktop](desktop/README.md).
- **Dark UI**: the app is dark by default, with calmer screens and clear contrast.

## Install

1. Download the APK from [Releases](../../releases). The current release is v1.0.0.
2. Copy it to your Android phone and open it. Allow installs from your browser or file manager when asked. Or use adb: `adb install IronForge-1.0.0.apk`.
3. On first launch, allow notifications. The rest timer needs them to ring when the app is closed.

## Build from source

You need Node.js and an Android phone or emulator.

```bash
npm install
npx expo start
```

To run a native build on a connected device:

```bash
npm run android
```

To produce an installable APK, `eas.json` defines two EAS Build profiles, `preview` (internal distribution) and `production`. Both build an APK:

```bash
npx eas-cli build --platform android --profile preview
```

## How it's built

React Native 0.83 and React 19 on Expo SDK 55, written in TypeScript. React Navigation provides the four tabs (Home, History, Stats, Profile) and the stack on top. Data lives in AsyncStorage. Charts and the exercise figures are drawn with `react-native-svg`; the figures are worked out on the phone from poses, so there are no image or video files. Dates use `date-fns`. The rest-timer bell uses `expo-av` and `expo-notifications`.

| Folder | What is in it |
|---|---|
| `src/screens/` | One file per screen: Home, History, Stats, Templates, Plan, Settings and the rest |
| `src/components/` | Number pad, set rows, exercise cards, rest timer bar, week strip, pickers |
| `src/context/` | Workout state, the rest timer and notification scheduling |
| `src/data/` | Built-in exercise library and starter templates |
| `src/figure/` | The moving figure: the body, the equipment, the drawing, and how each exercise is done (`moves/`) |
| `src/utils/` | Storage, planning logic, body-part targets, CSV and JSON import and export |
| `src/sync/` | Linking with a PC and keeping the two in step |
| `src/theme/` | Colours, spacing and type sizes |
| `desktop/` | The Windows app |
| `assets/` | Icons, splash image and the bell sound |

## Ideas

`SYNC-PLAN.md` is an older plan for syncing through a Mac. The Windows app was built instead.

## Licence

MIT. See [LICENSE](LICENSE).
