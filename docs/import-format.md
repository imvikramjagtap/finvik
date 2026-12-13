# finvikImport format (v1)

External tools can produce a JSON file that finvik merges into existing expenses via **Settings → Import transactions**.

This is **not** the full backup format (`Import JSON backup`). Transaction import never replaces categories, payment modes, settings, or existing expenses.

## File shape

```json
{
  "finvikImport": 1,
  "source": "email-expenses-bot",
  "createdAt": "2026-12-13T13:45:00+05:30",
  "transactions": [
    {
      "id": "upi:412345678901",
      "type": "expense",
      "date": "2026-12-12",
      "amount": 249.5,
      "currency": "INR",
      "merchant": "Swiggy",
      "category": "Food & Dining",
      "paymentMethod": "UPI",
      "note": "Dinner order"
    }
  ]
}
```

| Field | Required | Notes |
|-------|----------|--------|
| `finvikImport` | yes | Must be `1` |
| `source` | no | Free-text label shown in the preview |
| `createdAt` | no | ISO timestamp from the producer |
| `transactions` | yes | Non-empty array |

## Transaction fields

| Field | Required | Notes |
|-------|----------|--------|
| `id` | yes | Stable string from the source. Re-importing the same id is skipped. |
| `type` | yes | `"expense"` or `"income"`. Refunds should use `"income"`. |
| `date` | yes | Calendar day `YYYY-MM-DD` |
| `amount` | yes | Positive number in rupees |
| `currency` | no | Defaults to `INR`. Non-INR amounts are still stored as-is with a warning. |
| `merchant` | no | Used as the expense description when present |
| `category` | no | Free-text label matched to finvik categories (no auto-create) |
| `paymentMethod` | no | Free-text label matched to payment modes (no auto-create) |
| `note` | no | Stored on the expense notes field |

## How finvik applies a file

1. **Validate** — bad file structure fails the whole import; bad rows are reported and skipped while valid rows continue.
2. **Preview** — nothing is written until you confirm. You see adds, skipped duplicates, income skips, and category/payment matching.
3. **Dedupe** — rows whose `id` was already imported are skipped. Rows with the same date, amount, and merchant as an existing expense are flagged as likely duplicates (default skip; you can keep them).
4. **Categories** — case-insensitive name match, then aliases (e.g. `Food & Dining` → Dining Out), then on-device smart suggestion when available, else `Other` / `Uncategorized` only if you already created that category. Otherwise the category stays unset and you must pick one in the preview before that row can import. Categories are never auto-created.
5. **Payment methods** — same style of matching; unmatched rows use UPI when present, otherwise the first payment mode.
6. **Income** — finvik only stores a monthly salary in Settings, not individual income entries. Income rows are skipped in the preview.

## Sample

See [`examples/finvik-import-sample.json`](./examples/finvik-import-sample.json).
