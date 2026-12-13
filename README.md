# finvik

**finvik** is a simple personal money tracker for people who want to see where their money goes — without creating an account or sending their spending details to a company server.

It lives in your browser (and can be installed like an app on your phone or computer). Amounts are in Indian rupees (₹). Try it live: [finvik.vikramjagtap.dev](https://finvik.vikramjagtap.dev/).

---

## Who it’s for

Anyone who wants a lightweight way to:

- Log everyday spending
- Split money into **Needs**, **Wants**, and **Savings** (the familiar 50/30/20 idea, or your own percentages)
- Glance at charts, a weekly limit, and a calendar of spending days
- Keep everything on their own device

You do **not** need to be technical. There is no login.

---

## How to start

1. Open [https://finvik.vikramjagtap.dev/](https://finvik.vikramjagtap.dev/) in a modern browser.
2. On first visit you’ll get a short setup: monthly income, how to split Needs / Wants / Savings, and an optional weekly spending limit. You can skip setup and change these later in Settings.
3. Optionally **install finvik as an app** so it has its own icon and works more like a normal app:
   - **Phone (Android / Chrome-style browsers):** look for an “Install app” option in the browser menu or address bar, or use the **Install App** button in finvik when it appears.
   - **iPhone / iPad (Safari):** Share → **Add to Home Screen**.
   - **Mac Safari:** Share → **Add to Dock**.
   - **Desktop Chrome / Edge:** install from the address bar or browser menu when offered.

After setup, the home screen (Dashboard) shows this month’s totals, your budget cards, a place to add expenses, and your list of past expenses.

---

## Features

### Expenses and monthly income

- **Expenses:** every spend you save has an amount, description, category, payment method, date, and optional notes. You can edit or delete expenses later from the Dashboard list (search and filters included).
- **Monthly income:** you set one monthly salary / income figure. finvik uses it to calculate how much of your budget belongs to Needs, Wants, and Savings. It does **not** keep a separate list of paycheques or money you receive — only spending is logged transaction by transaction.

### Add expense (5-step wizard)

The **Add expense** flow walks you through five steps:

1. **Amount** — how much you spent  
2. **Description** — what it was for (with quick suggestion chips from recent entries and common labels)  
3. **Category** — e.g. Groceries, Dining Out (grouped as Need / Want / Saving)  
4. **Payment method** — e.g. UPI, Cash, Credit Card  
5. **Date & notes** — when it happened, plus optional notes  

You can open this from the Dashboard or from the big **+** button on phones.

### Smart Entry (paste SMS or scan a receipt)

On the first step of Add expense you’ll see:

- **Paste SMS** — paste (or read from the clipboard) a bank / UPI / card alert. finvik fills in amount, merchant, date, and related fields when it can. Then you review and save.  
  - **Paste only** — the message stays on your device; nothing is uploaded to a server for parsing.  
  - **Expenses only** — debit, UPI payment, and card purchase alerts work. Credits (money received), OTPs, promos, balance updates, failed / reversed transactions, and upcoming EMI reminders are skipped.
- **Scan receipt** — take a photo or pick a receipt image. Text is read on your device (OCR) to prefill a draft. Review the Auto-filled fields before saving.

### Import transactions

In **Settings → Import transactions**, you can bring in expenses from a JSON file made by another app or assistant (or paste the JSON). You’ll see a preview of what will be added, then confirm.

- It **only adds** expense rows — it never replaces your existing expenses, categories, payment methods, or settings.
- **Duplicates are skipped** (rows already imported, or ones that look like the same spend).
- **Income rows are skipped for now**, because finvik keeps monthly income in Settings rather than as individual income entries.

This is different from **Import JSON backup**, which restores a full finvik backup file.

### Smart category suggestions (on-device)

When you type a description or merchant, finvik can suggest a category based on your past expenses (and a small built-in helper).

Optionally, turn on **On-device AI** in Settings. That downloads a small model (about **50 MB**) that runs **in your browser**. It suggests a category from the text of the expense; **your spending data never leaves your device** for this. You can turn it off or remove the model anytime.

[How smart categories work (slides)](https://docs.google.com/presentation/d/1JnTboMGuuCZKQv2D5izWjo1j8QIxqLIquEBiL-DDuMY/edit?slide=id.p5#slide=id.p5)

### Ask finvik

**Ask finvik** (`/ask`) is an optional chat assistant that answers questions about *your* spending (for example “How much did I spend on food this month?”).

- It runs **entirely on your device** using a language model (Qwen2.5 0.5B).
- Needs **WebGPU** (a graphics feature some browsers provide for this kind of work). There is no fallback if WebGPU is missing.
- First enable: a **one-time download of about 282 MB**, plus roughly **1 GB** of free memory recommended.
- Answers are based on a local summary of your expenses; amounts are checked against your real totals so invented figures don’t slip through.
- Turn it on or off (and remove the model) under Settings → **Ask finvik**. Private Mode blocks asking until you turn private mode off.

### Dashboard

Home view for the current month: salary, total spent, remaining, Need / Want / Saving budget cards, the add-expense wizard, and a searchable / filterable expense list.

### Insights (charts)

Pick a month and see:

- Spending split across Needs / Wants / Savings  
- Daily spending chart  
- Category breakdown  
- 12-month trend of Needs / Wants / Savings  

### Weekly tracking

Compare each week of a month against your **weekly spending limit**. Weeks over the limit are clearly flagged. You can change the limit in Settings.

### Spending calendar (heatmap)

A year (or month on phones) coloured by how much you spent each day — darker days mean more spending. Tap a day to see that day’s expenses.

### Private Mode

Toggle the eye icon in the sidebar or phone header. Money amounts are hidden (shown as dots) so you can share your screen more safely. Percentages and progress bars stay visible. Export and Ask finvik are blocked while Private Mode is on.

### Help & tours

Open **Help & Guides** (from Settings, or `/help`) for:

- A short **Welcome Tour** of the whole app  
- Focused tours for adding expenses, Smart Entry, Dashboard, Insights, Weekly, Calendar, Settings, and Private Mode  

### Settings & customisation

- Light / dark theme  
- Monthly salary, Need / Want / Saving percentages, weekly limit  
- Add, rename, or delete **categories** and **payment methods**  
- On-device AI and Ask finvik toggles (with download / remove)  
- **Export JSON** — full backup of expenses, categories, payment methods, and settings; **Export CSV** — expenses only (with category and payment names filled in)  
- **Import JSON backup** — restore a previous full backup (replaces data from that file)  
- **Import transactions** — merge expense rows from another app or assistant (see above; never wipes what you already have)  
- **Reset all data** (permanent wipe of expenses, custom categories, payment methods, and settings)

---

## Privacy (in plain words)

- Your expenses, categories, payment methods, and settings are saved **in this browser on this device** (the browser’s local storage). There is **no finvik account** and no cloud sync of your money data.
- Optional AI features (smart categories and Ask finvik) run **locally**. Spending details are not sent to a remote AI service. Ask finvik’s model files are downloaded once from public model hosts; that download does not include your expenses.
- **If you clear this site’s browser data**, or use another browser / device / profile, your saved data can disappear from that place. Use **Settings → Export JSON** for a full backup (expenses, categories, payment methods, and settings). Export CSV is expenses only. Restore later with Import JSON backup.
- Private Mode only hides amounts on screen; it does not encrypt or move your data.

---

## FAQ

**Does it work offline?**  
Yes, once the app has loaded (especially if you installed it). Tracking and reviewing expenses work without a network. Optional model downloads for on-device AI and Ask finvik need internet the first time.

**Which browsers support Ask finvik?**  
Ones that support **WebGPU** — commonly a recent **Chrome** or **Edge** on a capable computer. Many phones and some browsers (or older versions) won’t qualify; finvik will say so, and the rest of the app still works.

**Is my data shared?**  
Your expense records stay on your device. They are not uploaded for login or sync. Optional AI stays on-device. (The live website may use normal anonymous page-view analytics from the host; that is separate from your spending list.)

**Does it cost money?**  
finvik itself is free to use at the link above. Optional model downloads use your own data connection / device storage.

**Can I use it on my phone?**  
Yes — in the mobile browser, or installed to the home screen / dock as described above.

**What if I change phones or clear my browser?**  
Export a backup from Settings first, then Import JSON backup on the new setup.

---

## For developers

```bash
npm install
npm run dev         # local Vite server
npm run build       # typecheck + production build (fetches AI assets first)
npm run preview     # preview the production build
npm run lint
npm run typecheck
npm test            # Vitest
npm run test:watch
```

Transaction import format: [docs/import-format.md](docs/import-format.md). Sample file: [docs/examples/finvik-import-sample.json](docs/examples/finvik-import-sample.json).

Stack: Vite, React, TypeScript, Tailwind CSS, Zustand, Recharts, driver.js, with optional on-device models via Transformers.js and WebLLM.
