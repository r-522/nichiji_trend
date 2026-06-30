#!/usr/bin/env node
/**
 * Zero-dependency CSV profiler for the `csv-data-profile` skill.
 * Usage: node profile.js <file.csv>  (or pipe CSV text on stdin)
 */
import { readFileSync } from "node:fs";

function readInput() {
  const fileArg = process.argv[2];
  if (fileArg) return readFileSync(fileArg, "utf8");
  return readFileSync(0, "utf8");
}

/** Parse CSV honoring double-quoted fields and escaped quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

function inferType(values) {
  const nonNull = values.filter((v) => v !== "" && v != null);
  if (nonNull.length === 0) return "string";
  const all = (pred) => nonNull.every(pred);
  if (all((v) => /^-?\d+$/.test(v))) return "integer";
  if (all((v) => /^-?\d*\.\d+$/.test(v) || /^-?\d+$/.test(v))) return "float";
  if (all((v) => /^(true|false)$/i.test(v))) return "boolean";
  if (all((v) => /^\d{4}-\d{2}-\d{2}/.test(v))) return "date";
  return "string";
}

function profileColumn(name, values) {
  const type = inferType(values);
  const nulls = values.filter((v) => v === "" || v == null).length;
  const distinct = new Set(values.filter((v) => v !== "")).size;
  const profile = { column: name, type, nulls, distinct };

  if (type === "integer" || type === "float") {
    // Exclude null/empty cells before coercion — Number("") is 0, which would
    // otherwise poison min/mean for columns that contain blanks.
    const nums = values
      .filter((v) => v !== "" && v != null)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    if (nums.length > 0) {
      profile.min = Math.min(...nums);
      profile.max = Math.max(...nums);
      profile.mean = Number((nums.reduce((s, n) => s + n, 0) / nums.length).toFixed(4));
    }
  }
  return profile;
}

function main() {
  const rows = parseCsv(readInput());
  if (rows.length === 0) {
    process.stdout.write(JSON.stringify({ rows: 0, columns: [] }, null, 2) + "\n");
    return;
  }
  const header = rows[0];
  const dataRows = rows.slice(1);
  const columns = header.map((name, idx) =>
    profileColumn(name, dataRows.map((r) => r[idx] ?? "")),
  );
  const out = { rows: dataRows.length, columnCount: header.length, columns };
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
}

main();
