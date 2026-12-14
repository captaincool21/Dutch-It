# Dutch It

Split a restaurant bill fairly. Snap the bill, check what was read, add who was there, and everyone taps what they had.
Taxes and service charges are shared in proportion to what each person ordered, and each tax is tied to what it applies to,
so non-drinkers never pay VAT on liquor.

## Run it

Needs Node 22.13+ (Node 24 recommended).

```
npm install
npx expo start
```

- Phone: install **Expo Go**, scan the QR code.
- Browser: press `w`.

### How bills are read

1. **On the phone (default, free, offline):** Google ML Kit text recognition, then simple rules in
   `src/lib/receipt-parser.ts` pick out items, taxes and the total. Needs the app's own build (not Expo Go, not the web).
2. **With AI (optional):** the "Read with AI" button on the review screen, also used automatically when
   on-device reading isn't available or finds nothing. Needs `ANTHROPIC_API_KEY` in `.env` (see `.env.example`)
   or `ant auth login`.
3. **By hand:** if neither works, the review screen opens empty with the photo shown, so items can be typed in.

## Build the Android and iOS apps

Builds run in Expo's cloud (EAS Build), so no Mac or Android Studio is needed.
App ID on both platforms: `com.captaincool21.dutchit` (change it in `app.json` before the first store upload, never after).

One-time setup:

```
npm install --global eas-cli
eas login
eas init
eas env:set --name ANTHROPIC_API_KEY --value <your key> --environment preview --visibility secret
```

Then:

| Command | What you get |
|---|---|
| `npm run build:android` | An `.apk` to install directly on Android phones (link + QR code) |
| `npm run build:ios` | An iPhone build for registered test devices. Needs an Apple Developer account ($99/year) |
| `npm run build:all` | Store builds for Google Play (`.aab`) and the App Store |

Builds also deploy the bill-reading server to EAS Hosting (`EXPO_UNSTABLE_DEPLOY_SERVER` in `eas.json`, an alpha Expo feature).
If photo reading fails in an installed build, deploy the server by hand with `npm run deploy:server`.

## Where things are

| Path | What |
|---|---|
| `src/lib/split.ts` | The split calculation (items, proportional taxes, round-off). Pure TypeScript, tested. |
| `src/lib/receipt-parser.ts` | Rule-based bill reader for on-device text recognition |
| `src/lib/*.test.ts` | Tests: `npm test` |
| `src/app/api/parse-receipt+api.ts` | Server route: sends the photo to Claude, returns structured bill data |
| `src/app/*.tsx` | Screens: home, review, people, assign, summary |
| `src/state/session.tsx` | The current bill, people and who-had-what |

## Features

- Bill photo → items, on the phone (free, offline), with AI as an option
- Pick dishes per person; GST follows food, VAT follows drinks, service charge follows everything
- Veg-only and no-alcohol preferences; "Split it all" for quick equal splits
- "It's on us": the group covers someone's share (birthdays, farewells)
- Pick who paid and their UPI ID: everyone gets a Pay button and a WhatsApp-ready reminder

How it compares with other apps, and the roadmap: [docs/product-strategy.md](docs/product-strategy.md).

## Not built yet

- Joining from friends' phones with the share code (needs a backend such as Supabase)
- Existing groups and running balances
- Push notifications when everyone has picked
