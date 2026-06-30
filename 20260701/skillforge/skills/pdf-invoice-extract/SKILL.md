---
name: pdf-invoice-extract
description: Extract structured invoice fields (vendor, total, due date, line items) from a PDF invoice and emit clean JSON.
version: 1.2.0
license: MIT
keywords:
  - pdf
  - invoice
  - extract
  - parse
  - accounting
allowed-tools:
  - read
  - bash
scripts:
  parse: scripts/parse_invoice.js
---

# Extracting structured data from a PDF invoice

Use this skill when the user gives you a PDF invoice and wants the key fields
pulled out as structured data.

## Steps

1. Confirm you have a path to a `.pdf` file. If the input is an image, ask the
   user to provide the PDF instead.
2. Convert the PDF to text (e.g. `pdftotext`, or any extraction tool available).
3. Identify these fields from the text:
   - `vendor` — the issuing company name
   - `invoiceNumber`
   - `issueDate` and `dueDate` (normalize to ISO `YYYY-MM-DD`)
   - `currency` and `total`
   - `lineItems[]` — `{ description, quantity, unitPrice, amount }`
4. Validate that the line-item amounts sum to the subtotal. If they do not,
   flag a `warnings` entry rather than silently "fixing" the numbers.
5. Emit the result as JSON matching `reference/schema.json`.

## Bundled helper

`scripts/parse_invoice.js` takes raw invoice text on stdin and returns the
structured JSON, applying the same normalization rules described above. It is
the canonical implementation — prefer it over re-deriving the regexes yourself.

See `reference/schema.json` for the exact output contract.
