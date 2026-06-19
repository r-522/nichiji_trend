"""Reference PDF extraction entrypoint (illustrative).

This is a Level-2 resource: it is only disclosed to the agent when the
pdf-extract skill has already been matched AND full disclosure is requested.
"""

import json
import sys


def extract(path: str) -> list[dict]:
    # In a real skill this would call a layout-aware PDF/OCR library.
    # Here we return a deterministic stub so the demo is self-contained.
    return [{"page": 1, "text": f"<extracted text of {path}>", "tables": []}]


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: extract.py <file.pdf>", file=sys.stderr)
        return 2
    for record in extract(sys.argv[1]):
        print(json.dumps(record, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
