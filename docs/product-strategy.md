# Dutch It: how it compares, and what to build next (India first)

Checked in December 2026 against each company's own site, help pages or store listing. Apps change often, so check again before using this in public.

## The market today

| App | What it does well | Where Dutch It can be better |
|---|---|---|
| **Splitwise** | Groups, balances, every kind of split, simplify debts, repeats, comments, 100+ currencies, sync. Pro adds receipt scanning **with splitting by item**, currency conversion, charts and search | Scanning, charts and search are paid. Reviewers complain about ads and a daily limit on free expenses |
| **Splitkaro** | Made for India. **Splits item by item**, scans receipts, imports from Splitwise, reads bank and UPI messages | Free scanning is limited to 3 a month. No currency conversion |
| **SplitSimple** | Splits by item and shares **tax and tip in proportion** | Not built around Indian taxes |
| **Google Pay (India)** | Groups, shared expenses and settling up inside an app people already have | Splits an amount rather than reading a bill. Groups aren't available to 13–18 accounts |
| **PhonePe** | Split Expenses with groups and balances, payment built in | Splits an amount rather than reading a bill |

**What this means:** splitting by dish is not new, and neither are groups. Dutch It can't win by claiming "nobody else does this". It can win by making a restaurant bill in India quick, free and exact.

## What Dutch It is good at

1. **Bill reading that is free and private.** Our own reader runs on the device, with no AI service, no scan limit and no internet.
2. **Tax follows the food.** GST is shared by food, VAT by drinks, service charge by everything, without anyone setting it up. A non-drinker never pays beer VAT.
3. **Veg and no-alcohol preferences.** "Split with everyone" skips the veg friend on the chicken and the non-drinker on the beer.
4. **"It's on us" treats.** The birthday person's share is spread over everyone else. We haven't checked whether other apps offer this.
5. **Straight to UPI.** Google Pay, PhonePe or Paytm opens with the name and amount filled in, and the money goes directly to the friend.
6. **Exact to the paisa.** Shares always add up to the printed total.
7. **No account.** It works offline from the first minute.

## Splitwise features: what we have now

| Feature | Dutch It |
|---|---|
| Groups, friends, one-off IOUs | Yes |
| Equal, exact, percent, shares, plus/minus splits | Yes |
| Several people paying one expense | Yes |
| Balances per group and per person, simplify debts | Yes |
| Record payments, settle up | Yes |
| Categories, group totals, spending charts | Yes |
| Repeating expenses | Yes, added when the app is next opened |
| Comments, edit history, restore deleted | Yes, on your own device only |
| Search, CSV export, backup | Yes |
| Default split for a group | Yes |
| Split a scanned bill by item | Yes |
| Other currencies | Yes, but you type the exchange rate |
| Discounts and offers used while paying | Yes: amount off, percent, or what was paid |
| Receipt photos | Yes in the phone app; not in the backup |
| Friends joining one bill by link or code | Yes, once the server is set up |
| Sync, login, friends seeing the same group | **No** |
| Notifications and reminders sent by the app | **No: needs a server.** You can send a reminder on WhatsApp |
| Automatic exchange rates | **No** |
| Importing bank transactions | **No** |

Group sync is the biggest gap. Until it exists, one person keeps the group's record on their phone.

## Paying inside the app

| Way | How it works | Status |
|---|---|---|
| **UPI** | Opens the person's UPI app. Money goes straight to the friend, with no fee from us | Built. Needs testing with real apps |
| **Friend's own payment page** | Opens a link the friend already has, such as Razorpay.me | Built |
| **Card, wallet, net banking** | Opens a Razorpay checkout page inside the app | Built in **test mode only** |

A normal payment gateway pays the business that owns the account, which would be Dutch It and not the friend. To move real money between friends by card or wallet we need:

1. A registered business with verified details.
2. Razorpay Route or a similar licensed service, so money is passed on to the friend.
3. Identity checks for everyone who receives money.
4. A decision on who pays the gateway's fee.
5. Advice on RBI payment rules before launch.

UPI avoids all of this, so it should stay the main way to pay.

## One app, different crowds

| Crowd | What they care about | What to lead with |
|---|---|---|
| **School students** (canteen, birthday treats) | Simple, no sign-up, works without data | No account, offline, "It's on us", "Split it all" |
| **College students** (hostel, trips, fests) | Many small expenses over weeks | Groups, balances, fewest payments, no daily limit |
| **Interns and first jobbers** (team lunches, flatmates) | Fairness on unequal orders, rent | Dish-level split, repeating rent and Wi-Fi |
| **Office colleagues** (team lunches, cabs) | Speed, one person pays | "Split it all", CSV export |
| **Families and flatmates** | Monthly bills, groceries | Repeating bills, spending by month |

## Roadmap

### Next

- **Test the reader on real bills.** It has been measured on computer-made bills and one real photo. Collect 50 or more real ones, including faded and crumpled ones, and time it on a cheap Android phone.
- **Group sync.** Friends can already share one bill. Next, let them see the same group and balances.
- **Round to ₹1 or ₹10** for people who don't want paise.
- **Tip**, as a percentage or a fixed amount.
- **UPI QR** on screen for paying from another phone.
- **Hindi and Hinglish**, then Tamil, Telugu, Kannada, Bengali and Marathi.

### Later

- **Canteen mode**: quick-add common items such as chai and samosa.
- **Pools**: farewell gifts and office collections towards one target.
- **Office claims**: a PDF with each person's GST share.
- **Swiggy and Zomato orders.**
- **Real card and wallet payments**, once the steps above are done.

### Things to be careful with

- **UPI links to personal UPI IDs**: some apps refuse them for safety. The UPI ID stays visible so people can pay by hand.
- **UPI apps don't report back**: we ask "Did the payment go through?" instead of assuming it did.
- **Photo quality** matters. Keep the review screen quick to correct.
- **Data lives on one device.** Remind people to back up until sync exists.

## Positioning line

> **Dutch It: pay for what you had.** Snap the bill, pick your dishes, and everyone pays their exact share, GST and all, on UPI.

## Sources

splitwise.com and its store listings · splitkaro.com/splitwise-vs-splitkaro · splitsimpleapp.com/compare/splitkaro · support.google.com/pay/india (answers 11420982, 12025420, 15637646) · phonepe.com blog
