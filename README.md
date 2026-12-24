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

#### Scoring it on real bills

1. Put `.jpg` photos of bills in a `bills/` folder. Git ignores it, because bills show phone numbers and names.
2. Run `npm run score`. It writes an answer file next to each new photo, filled in with what the reader saw.
3. Correct each answer file against the **paper bill**, not the app. Amounts are in rupees; leave rounding out; put the
   amount payable in `total`. Then set `"checked"` to `true`.
4. Run `npm run score` again. It lists every mistake and whether the letters were misread or the text was read fine but
   taken for the wrong thing. Add `-- --text` to see the text itself.

Before changing the reader, run `npm run score -- --save`. Later runs then show which bills got better or worse.
Keep some bills aside that you never tune on, or the score will look better than it really is.

### Discounts and offers

For money taken off while paying (card offer, coupon, app discount), use "Discount or offer" on the review or summary
screen: an amount off, a percentage, or what was actually paid. It comes off everyone's share by the same percentage, after
tax. It can leave out alcohol. If more was paid than the bill says (a fee or tip), "I paid" shares the extra.
The printed bill is kept as it was, so its own total still has to add up.

Discounts printed on the bill are read as part of it. "You saved ..." lines are ignored unless the total only adds up
with them. Gift cards, wallet balance and later cashback aren't discounts: that is still the payer's money.

### Shared bills: joining by link or code

The host taps "Get a link and code". Friends open the link (it works in a browser, no app needed), scan the QR code, or
type the code on the home screen. Each then picks their own dishes, and everyone's screen updates every few seconds.

Nobody joins twice:

- One phone has one place. Opening the link again returns to the same place.
- One place belongs to one phone. Someone else can't take a name that has joined.
- No two people share a name. "ASHA" matches "Asha", and "Asha Sharma" is asked "Are you the Asha on this bill?"
- New phone or cleared browser: the host taps "Let them rejoin". The host can also remove anyone.

The server checks these rules, so they hold when people join at the same moment. It can't know that "Ash" and "Asha" are
one person, or stop someone joining from a second phone under a different name: the host removes the extra one.

On your computer this works straight away, but shared bills are lost when the dev server restarts. For real phones:

1. Create a free Redis database at https://upstash.com.
2. Add its REST address and token as `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in the project's environment
   variables on https://expo.dev, for `preview` and `production`. Never commit them.
3. Run `npm run deploy:server`, then make a new build of the app.

Bills are deleted from the server two weeks after the last change. The photo is never uploaded. Anyone with the link can
see the names on the bill and join it, so send it only to the people who were there.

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

Installed apps use the server at `https://dutchit.expo.app` (`origin` in `app.json`). Building the app does not update it:
run `npm run deploy:server` after changing anything under `src/app/api/` or the rules in `src/lib/`. It uses the keys saved
on expo.dev for `preview`. (Expo can deploy a server during each build, but that copy gets no keys, so joining fails.)

### Icons and privacy policy

All icons are drawn by `python scripts/make_icons.py` (needs Pillow), including the Play Store one in
`docs/play-store-icon.png`. Change the shape or colours there, not in the image files.

The privacy policy is `src/app/privacy.tsx`: in the app under More, and on the web at `/privacy` once deployed.
`npm run deploy:server` keeps that address the same each time (`https://dutchit.expo.app/privacy`), so it can be given to
the Play Store. Update the policy whenever the app starts storing or sending something new.

All installed apps share this one server, so a deploy reaches every phone at once. Keep it working with older app versions.

## Where things are

| Path | What |
|---|---|
| `src/lib/split.ts` | The split calculation (items, proportional taxes, round-off). Pure TypeScript, tested. |
| `src/lib/vision/` | The bill reader: photo to text, written from scratch |
| `src/lib/receipt-parser.ts` | Rules that turn the text into items, taxes and a total |
| `src/lib/ledger.ts` | Groups, shared expenses, balances, fewest payments, repeats, export |
| `src/lib/*.test.ts` | Tests: `npm test` |
| `src/app/api/checkout+api.ts` | Server route: opens a Razorpay test payment page and checks its status |
| `src/app/api/room+api.ts` | Server route for shared bills. Rules in `src/lib/rooms.ts`, storage in `src/lib/room-store.ts` |
| `src/lib/bill-core.ts` | Every change that can be made to a bill, run by both the app and the server |
| `src/constants/theme.ts` | All colours, light and dark |
| `src/app/` | Screens. Tabs are in `(tabs)/` |
| `src/state/session.tsx` | The current bill, people and who-had-what |
| `src/state/ledger.tsx` | Saved friends, groups and expenses |

## Features

- Bill photo → items, read on the device
- Pick dishes per person; GST follows food, VAT follows drinks, service charge follows everything
- Veg-only and no-alcohol preferences; "Split it all" for quick equal splits
- "It's on us": the group covers someone's share (birthdays, farewells)
- Friends join by link, QR code or 6-letter code and pick their own dishes, without duplicates
- Pick who paid and their UPI ID: paying them back is then the main button, with WhatsApp-ready reminders
- Light and dark themes, or follow the phone (More tab)

- Groups, friends and running balances; the fewest payments to settle a group
- Split equally, by exact amounts, percent, shares or plus/minus; several people can pay
- Repeating expenses, other currencies (you type the rate), comments, edit history, delete and restore
- Search, spending by category and month, CSV export, backup and restore

How it compares with other apps, and the roadmap: [docs/product-strategy.md](docs/product-strategy.md).

## Not built yet

Single bills can be shared, but groups and balances are saved on one device only for now:

- Friends seeing the same group and running balances
- Links that open the installed app directly (they open the browser, which has an "Open in the app" button)
- Notifications to other people, login
- Importing bank transactions

Receipt photos can be attached in the phone app but aren't part of the backup file.
