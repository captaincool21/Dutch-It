# Dutch It: how it stands out, and what to build next (India first)

## The market today

| App | What it does well | Where it falls short for an Indian table |
|---|---|---|
| **Splitwise** | Groups and running balances, used everywhere | Free plan allows only 4 expenses a day; receipt scanning and no-ads are paid (Pro); splits are by amount, not by dish; no GST/VAT logic |
| **Google Pay "Split an expense"** | Money requests built in, everyone already has it | One expense at a time, split by amount; no items, no taxes, no groups or balances over time |
| **PhonePe split** | Same as Google Pay | Same as Google Pay |
| **Splitkaro** | Reads bank and UPI SMS to log spends automatically | Built around tracking spends, not splitting a restaurant bill dish by dish |
| **Split Circle, Settle Up, Tricount, Splid** | Free, no daily limits, offline, some UPI settle-up | All by amount: nobody picks the dishes they had; tax handling is manual |

**The gap:** none of them split **by what each person actually ate and drank**, with **Indian taxes going only to the people they apply to**:

- GST on food.
- VAT on liquor.
- Service charge.
- Round-off.

That gap is where the arguments happen: the non-drinker paying for beer VAT, the veg friend splitting the butter chicken.

## What Dutch It already does that others don't

1. **Bill photo → items, free and offline**: read on the phone (ML Kit), no account, no daily limit. AI is optional.
2. **Dish-level picking** with shared dishes split only between the people who had them.
3. **Tax follows the food**: GST is shared by food, VAT by drinks, service charge by everything. Each person sees their own GST/VAT lines.
4. **Veg / no-alcohol preferences**: "Split with everyone" skips the veg friend on the chicken and the non-drinker on the beer.
5. **"It's on us" treats**: the birthday person's share is spread equally over everyone else. Very Indian, and no other app has it.
6. **UPI settle-up**: pick who paid and add their UPI ID. Everyone gets a **Pay ₹X** button that opens GPay / PhonePe / Paytm with the amount filled in, plus a WhatsApp-ready reminder.
7. **Exact to the paisa**: shares always add up to the printed total.

## One app, different crowds

| Crowd | What they care about | Feature that wins them |
|---|---|---|
| **School students** (canteen, birthday treats, small amounts) | Simple, no sign-up, works without data, small amounts | No account, offline; "It's on us"; rounding to ₹1; quick "Split it all" |
| **College students** (hostel, trips, Maggi runs, fests) | Many small expenses, trips, who-owes-whom over weeks | Groups with running balances, trip mode, cash + UPI, no daily cap |
| **Interns / first jobbers** (team lunches, flatmates) | Fairness on unequal orders, rent and utilities | Dish-level split, recurring splits (rent, Wi-Fi, maid, cook), reminders |
| **Office colleagues** (team lunches, cab pools, farewell gifts) | Speed, professionalism, one person pays on a corporate card | "Split it all", farewell/gift pools, per-person GST lines for reimbursement, export to PDF/Excel |
| **Families / flatmates** | Monthly bills, groceries | Recurring bills, grocery item lists, monthly summary |

## Roadmap

### Next (high impact, mostly in the app)

- **Groups and running balances**, saved on the phone (no account): "Hostel B-204", "Goa trip", "Team Lunch". Track who owes whom across bills, with a "settle up" that uses the fewest payments.
- **Join by code from friends' phones**: the code is already shown. Needs a small backend (Supabase): each person picks their own dishes on their own phone.
- **Round to ₹1 / ₹10 toggle** for people who don't want paise.
- **Tip**: percentage or fixed, split like service charge.
- **UPI QR**: show the payer's UPI QR on screen for people paying from another phone.
- **Hindi and Hinglish** UI text; later Tamil, Telugu, Kannada, Bengali, Marathi.
- **Haptics** on taps and when everything adds up (expo-haptics, needs a rebuild).

### Later (needs more work or a backend)

- **Trip mode**: many expenses, many payers, multi-day.
- **Canteen mode**: quick-add common items (chai ₹15, samosa ₹20) for school and college canteens.
- **Recurring flat bills**: rent, electricity, Wi-Fi, maid, cook, split by room or equally.
- **Pools**: farewell gifts, birthday cakes, office collections. Collect from everyone towards one target.
- **Payment confirmation**: mark as paid; later, check UPI SMS (with permission) to tick off payments automatically.
- **Reimbursement export**: PDF with each person's GST share for office claims.
- **Swiggy / Zomato order import**: read the order screen or share-sheet text.

### Things to be careful with

- **UPI links to personal UPI IDs**: some apps occasionally refuse them for safety. The app always shows the UPI ID and amount too, so people can pay by hand.
- **Reading bills on the phone** depends on photo quality. Encourage flat, straight photos, and keep the review screen fast to fix.
- **No accounts** is a feature for students. If accounts arrive with sync, keep a no-sign-up path (join by code, phone number later).

## Positioning line

> **Dutch It: pay for what you had.** Snap the bill, pick your dishes, and everyone pays their exact share, GST and all, on UPI.
