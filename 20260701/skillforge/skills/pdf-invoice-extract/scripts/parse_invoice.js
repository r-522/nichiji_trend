#!/usr/bin/env node
/**
 * Canonical invoice-text -> JSON parser for the `pdf-invoice-extract` skill.
 * Reads raw invoice text from stdin (or a file arg) and prints structured JSON.
 *
 * This is the Execution-stage payload: it is only loaded/run once a task has
 * activated the skill, keeping its logic out of the agent's base context.
 */
import { readFileSync } from "node:fs";

function readInput() {
  const fileArg = process.argv[2];
  if (fileArg) return readFileSync(fileArg, "utf8");
  try {
    return readFileSync(0, "utf8"); // stdin
  } catch {
    return "";
  }
}

function firstMatch(text, re) {
  const m = text.match(re);
  return m ? m[1].trim() : undefined;
}

function normalizeDate(raw) {
  if (!raw) return undefined;
  // Accept YYYY-MM-DD, YYYY/MM/DD, and DD Mon YYYY.
  const iso = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return raw;
}

function parseLineItems(text) {
  const items = [];
  // Match lines like: "Widget A    2    10.00    20.00"
  const re = /^(.+?)\s{2,}(\d+)\s+([\d.,]+)\s+([\d.,]+)\s*$/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    items.push({
      description: m[1].trim(),
      quantity: Number(m[2]),
      unitPrice: Number(m[3].replace(/,/g, "")),
      amount: Number(m[4].replace(/,/g, "")),
    });
  }
  return items;
}

function parseInvoice(text) {
  const lineItems = parseLineItems(text);
  const total = firstMatch(text, /total[:\s]+[$€¥]?\s*([\d.,]+)/i);
  const totalNum = total ? Number(total.replace(/,/g, "")) : undefined;

  const warnings = [];
  if (lineItems.length > 0 && totalNum !== undefined) {
    const sum = lineItems.reduce((s, it) => s + it.amount, 0);
    if (Math.abs(sum - totalNum) > 0.01) {
      warnings.push(`line items sum to ${sum} but total reads ${totalNum}`);
    }
  }

  return {
    vendor: firstMatch(text, /(?:from|vendor|bill from)[:\s]+(.+)/i),
    invoiceNumber: firstMatch(text, /invoice\s*(?:no\.?|number|#)[:\s]*([A-Za-z0-9-]+)/i),
    issueDate: normalizeDate(firstMatch(text, /(?:issue\s*date|date)[:\s]+([^\n]+)/i)),
    dueDate: normalizeDate(firstMatch(text, /due\s*date[:\s]+([^\n]+)/i)),
    currency: firstMatch(text, /([$€¥]|USD|EUR|JPY|GBP)/),
    total: totalNum,
    lineItems,
    warnings,
  };
}

const result = parseInvoice(readInput());
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
