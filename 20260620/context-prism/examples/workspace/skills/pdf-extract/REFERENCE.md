# PDF Extract — Option Reference

| Option         | Default | Notes                                            |
| :------------- | :------ | :----------------------------------------------- |
| `--ocr`        | auto    | Force OCR even when a text layer exists.          |
| `--tables`     | layout  | `layout` (layout-aware) or `flow` (text-order).   |
| `--lang`       | eng     | OCR language hint; use `jpn` for Japanese docs.   |
| `--dpi`        | 300     | Rasterisation DPI for OCR. Higher = slower.       |
| `--max-pages`  | all     | Cap pages processed.                              |

## Gotchas
- Rotated scans need `--ocr` plus deskew; otherwise tables collapse.
- Encrypted PDFs must be decrypted before extraction.
- Very large reports: stream page-by-page to avoid loading the whole file.
