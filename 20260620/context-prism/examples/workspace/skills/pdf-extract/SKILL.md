---
name: PDF Extract
description: Extract text, tables, and form fields from PDF documents (incl. scanned PDFs via OCR).
keywords: [pdf, extract, table, ocr, scanned, form, invoice]
resources:
  - scripts/extract.py
  - REFERENCE.md
---

# PDF Extract

Use this skill whenever the task involves pulling structured content out of a
PDF — invoices, reports, scanned contracts, or fillable forms.

## Procedure
1. Detect whether the PDF has a text layer. If not, route it through OCR first.
2. For tables, prefer the layout-aware extractor over naive text flow.
3. Normalise all extracted dates to UTC, then format for display in JST.
4. Emit results as newline-delimited JSON, one record per page.

See `scripts/extract.py` for the reference implementation and `REFERENCE.md`
for the full option matrix.
