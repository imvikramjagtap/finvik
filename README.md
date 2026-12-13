# FinVik

Privacy-first personal finance tracker focused on the 50/30/20 budget rule. Offline-capable PWA — all data stays in your browser (`localStorage`). Live at [finvik.vikramjagtap.dev](https://finvik.vikramjagtap.dev/).

## Commands

```bash
npm install
npm run dev        # Vite dev server
npm run build      # typecheck + production build
npm run preview    # preview production build
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest
```

## Import transactions

Settings → **Import transactions** merges expense rows from a `finvikImport` JSON file (pick a file or paste JSON). It does not replace your backup data. Format details: [docs/import-format.md](docs/import-format.md). Sample: [docs/examples/finvik-import-sample.json](docs/examples/finvik-import-sample.json).

## Stack

Vite · React · TypeScript · Tailwind CSS · Zustand · Recharts · driver.js
