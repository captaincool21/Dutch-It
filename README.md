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

Everything runs on the device, with our own code. There is no AI service, no OCR library and no internet call.

1. `src/lib/vision/` cleans up the photo, straightens it, finds the lines and letters, and matches each letter's shape
   against a table built by `scripts/reader/` from ordinary computer fonts.
2. `src/lib/receipt-parser.ts` uses simple rules to pick out items, taxes and the total.
3. If nothing can be found, the review screen opens empty with the photo shown, so items can be typed in.

Measured on 90 computer-made test bills the reader had not been tuned on: 562 of 570 item amounts right (99%),
90 of 90 totals right, 543 of 570 names right (95%). Those bills are cleaner than many real photos. Only one real
photo has been tried so far (all 7 prices right, small slips in some names), so expect more mistakes on
crumpled, faded or handwritten bills. It has not been timed on a phone yet.

To rebuild and score the reader: `bash scripts/reader/build.sh WORK_DIR`,
`python scripts/reader/make_receipts.py OUT_DIR 90 SEED`, `node scripts/reader/score.cjs WORK_DIR/build OUT_DIR`.

### Card, wallet and net banking payments

These open a Razorpay checkout page inside the app. They are **test mode only**: the server route refuses live keys,
because a normal Razorpay account pays the owner of the keys, not the friend who is owed. Paying friends this way needs
a business account with Razorpay Route (or a similar licensed service) and verified payees.

To try it, create a Razorpay account, copy `.env.example` to `.env`, and add your own `rzp_test_` keys.
UPI needs no keys: it opens the person's UPI app and the money goes straight to the friend.

## Build the Android and iOS apps

Builds run in Expo's cloud (EAS Build), so no Mac or Android Studio is needed.
App ID on both platforms: `com.captaincool21.dutchit` (change it in `app.json` before the first store upload, never after).

One-time setup:

```
npx eas-cli@latest login
npx eas-cli@latest init
```

Then:

| Command | What you get |
|---|---|
| `npm run build:android` | An `.apk` to install directly on Android phones (link + QR code) |
| `npm run build:ios` | An iPhone build for registered test devices. Needs an Apple Developer account ($99/year) |
| `npm run build:all` | Store builds for Google Play (`.aab`) and the App Store |

Builds also deploy the payment server to EAS Hosting (`EXPO_UNSTABLE_DEPLOY_SERVER` in `eas.json`, an alpha Expo feature).
If the card or wallet page fails to open in an installed build, deploy the server by hand with `npm run deploy:server`.

## Where things are

| Path | What |
|---|---|
| `src/lib/split.ts` | The split calculation (items, proportional taxes, round-off). Pure TypeScript, tested. |
| `src/lib/vision/` | The bill reader: photo to text, written from scratch |
| `src/lib/receipt-parser.ts` | Rules that turn the text into items, taxes and a total |
| `src/lib/ledger.ts` | Groups, shared expenses, balances, fewest payments, repeats, export |
| `src/lib/*.test.ts` | Tests: `npm test` |
| `src/app/api/checkout+api.ts` | Server route: opens a Razorpay test payment page and checks its status |
| `src/app/` | Screens. Tabs are in `(tabs)/` |
| `src/state/session.tsx` | The current bill, people and who-had-what |
| `src/state/ledger.tsx` | Saved friends, groups and expenses |

## Features

- Bill photo → items, read on the device
- Pick dishes per person; GST follows food, VAT follows drinks, service charge follows everything
- Veg-only and no-alcohol preferences; "Split it all" for quick equal splits
- "It's on us": the group covers someone's share (birthdays, farewells)
- Pick who paid and their UPI ID: everyone gets a Pay button and a WhatsApp-ready reminder

- Groups, friends and running balances; the fewest payments to settle a group
- Split equally, by exact amounts, percent, shares or plus/minus; several people can pay
- Repeating expenses, other currencies (you type the rate), comments, edit history, delete and restore
- Search, spending by category and month, CSV export, backup and restore

How it compares with other apps, and the roadmap: [docs/product-strategy.md](docs/product-strategy.md).

## Not built yet

These need accounts and a server, because everything is saved on one device only for now:

- Sync between phones, friends seeing the same group, joining with the share code
- Notifications to other people, login, a shared web version
- Importing bank transactions

Receipt photos can be attached in the phone app but aren't part of the backup file.
