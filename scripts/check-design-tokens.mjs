#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const GLOBALS_CSS = path.join(SRC_DIR, "app", "globals.css");

const PATTERNS = [
  {
    name: "hex-literal-utility",
    regex: /\[#[0-9A-Fa-f]{3,8}\]/g,
    message: "Use semantic CSS variable tokens instead of arbitrary #hex classes.",
  },
  {
    name: "legacy-dark-variant",
    regex: /\bdark:/g,
    message: "Do not use Tailwind dark: utility overrides; rely on semantic .dark tokens in globals.css.",
  },
  {
    name: "arbitrary-px-typography",
    regex: /\btext-\[\d+px\]/g,
    message: "Use named typography scale classes (text-overline, text-caption, text-secondary, text-row, text-section, text-page-title).",
  },
  {
    name: "arbitrary-px-radius",
    regex: /\brounded-\[\d+px\]/g,
    message: "Use semantic radius tokens (rounded-tag, rounded-control, rounded-container, rounded-sheet).",
  },
  {
    name: "raw-tailwind-palette",
    regex: /\b(?:bg|text|border|ring|divide|from|via|to)-(?:slate|gray|zinc|emerald|red|amber|blue|sky|purple|violet|indigo|teal|cyan|orange|rose)-(?:\d{2,3})\b/g,
    message: "Use semantic surface, text, border, and status tokens instead of raw Tailwind palette classes.",
  },
  {
    name: "forbidden-glyph",
    regex: /[•·✓✕⚠️→↔]/g,
    message: "Forbidden unicode glyph in UI source; use Lucide icons, em-dash, or plain delimiters.",
  },
  {
    name: "on-accent-on-navy-or-brand",
    regex: /\bbg-(?:navy|brand)\b[^\n"']*text-on-accent|\btext-on-accent\b[^\n"']*bg-(?:navy|brand)\b/g,
    message: "Use text-white on bg-navy or bg-brand; reserve text-on-accent strictly for bg-accent.",
  },
];

const CODE_MONO_ALLOW =
  /(code|Code|receipt|Receipt|prefix|Prefix|gstin|utr|Utr|ref|Ref|pin|Pin|otp|Otp|kyc|Kyc|token|Token|Id|ID|password|Password|kbd|APX-|R-\d|S-\d|qr|Qr|mono|PRIVACY_NOTICE_VERSION|hint)/;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Replace comment text with spaces while keeping line count aligned so
 * line numbers remain exact without flagging JSDoc examples.
 */
function stripCommentsPreservingLines(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|\s)\/\/.*$/gm, (m, prefix) => `${prefix}${" ".repeat(m.length - prefix.length)}`);
}

const violations = [];

for (const filePath of walk(SRC_DIR)) {
  const rel = path.relative(ROOT, filePath);
  const raw = fs.readFileSync(filePath, "utf8");
  const clean = stripCommentsPreservingLines(raw);
  const lines = clean.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const rule of PATTERNS) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(line)) {
        violations.push({
          file: rel,
          line: i + 1,
          rule: rule.name,
          snippet: line.trim(),
          message: rule.message,
        });
      }
    }

    if (/\bfont-mono\b/.test(line)) {
      const windowText = lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 4)).join(" ");
      if (!CODE_MONO_ALLOW.test(windowText)) {
        violations.push({
          file: rel,
          line: i + 1,
          rule: "suspicious-font-mono",
          snippet: line.trim(),
          message: "Reserve font-mono strictly for identifiers and codes (use tabular-nums for money, counts, or timestamps).",
        });
      }
    }

    if (
      rel.replace(/\\/g, "/") !== "src/components/ui/Button.tsx" &&
      /<button(?:\s|>|$)/.test(line) &&
      !/^\s*(?:\/\/|\*|\/\*)/.test(line)
    ) {
      violations.push({
        file: rel,
        line: i + 1,
        rule: "raw-button-element",
        snippet: line.trim(),
        message: "Use the shared <Button> component from @/components/ui/Button instead of raw <button>.",
      });
    }
  }
}

if (fs.existsSync(GLOBALS_CSS)) {
  const css = fs.readFileSync(GLOBALS_CSS, "utf8");
  const cssLines = css.split("\n");
  for (let i = 0; i < cssLines.length; i++) {
    const line = cssLines[i];
    if (/html\.dark\s+\./.test(line) || /--canvas-bg:|--navy-primary:/.test(line)) {
      violations.push({
        file: path.relative(ROOT, GLOBALS_CSS),
        line: i + 1,
        rule: "legacy-globals-hack",
        snippet: line.trim(),
        message: "Legacy html.dark override or deprecated alias found in globals.css.",
      });
    }
  }
}

if (violations.length > 0) {
  console.error(`Design token lint failed with ${violations.length} violation(s):\n`);
  for (const v of violations) {
    console.error(`${v.file}:${v.line} [${v.rule}] ${v.message}`);
    console.error(`  ${v.snippet}`);
  }
  process.exit(1);
}

console.log(`Design token lint passed across ${walk(SRC_DIR).length} source files.`);
