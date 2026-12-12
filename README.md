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

To read real bills, create `.env` with your Anthropic key (see `.env.example`), or sign in with `ant auth login`.
Without it, use **Try a sample bill**.

## Where things are

| Path | What |
|---|---|
| `src/lib/split.ts` | The split calculation (items, proportional taxes, round-off). Pure TypeScript, tested. |
| `src/lib/split.test.ts` | Tests: `npm test` |
| `src/app/api/parse-receipt+api.ts` | Server route: sends the photo to Claude, returns structured bill data |
| `src/app/*.tsx` | Screens: home, review, people, assign, summary |
| `src/state/session.tsx` | The current bill, people and who-had-what |

## Not built yet

- Joining from friends' phones with the share code (needs a backend such as Supabase)
- Existing groups and running balances
- Push notifications when everyone has picked
