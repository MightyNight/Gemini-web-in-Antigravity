#!/usr/bin/env node
/**
 * prepare-input.mjs
 * Scans local text/Markdown/code files for secrets before offloading to Gemini Web,
 * recommends paste vs. file-upload delivery, and optionally writes a redacted copy.
 *
 * Usage:
 *   node prepare-input.mjs <input_file> [--redact <output_file>]
 */

import fs from "node:fs";
import path from "node:path";

const PASTE_CHAR_LIMIT = 4000;

const SECRET_RULES = [
  {
    type: "PRIVATE_KEY_BLOCK",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replace: () => "[REDACTED_PRIVATE_KEY_BLOCK]",
  },
  {
    type: "PRIVATE_KEY_HEADER",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g,
    replace: () => "[REDACTED_PRIVATE_KEY_HEADER]",
  },
  {
    type: "ANTHROPIC_KEY",
    regex: /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g,
    replace: () => "[REDACTED_ANTHROPIC_KEY]",
  },
  {
    type: "OPENAI_OR_SK_KEY",
    regex: /\bsk-[A-Za-z0-9_-]{16,}\b/g,
    replace: () => "[REDACTED_SK_KEY]",
  },
  {
    type: "GOOGLE_API_KEY",
    regex: /\bAIza[0-9A-Za-z_-]{35,}\b/g,
    replace: () => "[REDACTED_GOOGLE_API_KEY]",
  },
  {
    type: "GITHUB_TOKEN",
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    replace: () => "[REDACTED_GITHUB_TOKEN]",
  },
  {
    type: "AWS_ACCESS_KEY",
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    replace: () => "[REDACTED_AWS_ACCESS_KEY]",
  },
  {
    type: "BEARER_TOKEN",
    regex: /\b(Bearer\s+)([A-Za-z0-9._-]{20,})/gi,
    replace: (_m, prefix) => `${prefix}[REDACTED_BEARER_TOKEN]`,
  },
  {
    type: "GENERIC_SECRET_ASSIGN",
    regex: /(\b(?:api_?key|secret|token|password|passwd|private_key)\b\s*[:=]\s*['"]?)([^\s'"#]{8,})(['"]?)/gi,
    replace: (_m, lhs, val, rhs) => {
      if (/^\[REDACTED_[A-Z0-9_]+\]$/.test(val)) {
        return `${lhs}${val}${rhs}`;
      }
      return `${lhs}[REDACTED_SECRET]${rhs}`;
    },
  },
];

function parseArgs(argv) {
  const args = argv.slice(2);
  let inputFile = null;
  let redactFile = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--redact") {
      redactFile = args[i + 1] ?? null;
      if (!redactFile) {
        console.error("Error: --redact requires an <output_file> path.");
        process.exit(1);
      }
      i += 1;
    } else if (!arg.startsWith("-")) {
      if (!inputFile) {
        inputFile = arg;
      }
    } else {
      console.error(`Error: Unknown option '${arg}'.`);
      process.exit(1);
    }
  }

  if (!inputFile) {
    console.error("Usage: node prepare-input.mjs <input_file> [--redact <output_file>]");
    process.exit(1);
  }

  return { inputFile, redactFile };
}

function getLineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function scanAndRedact(text) {
  const findings = [];
  let sanitized = text;

  for (const rule of SECRET_RULES) {
    const detector = new RegExp(rule.regex.source, rule.regex.flags);
    let match;
    while ((match = detector.exec(sanitized)) !== null) {
      findings.push({
        type: rule.type,
        line: getLineNumberAt(sanitized, match.index),
      });
      if (match[0].length === 0) {
        detector.lastIndex += 1;
      }
    }
    const replacer = new RegExp(rule.regex.source, rule.regex.flags);
    sanitized = sanitized.replace(replacer, rule.replace);
  }

  return { findings, sanitized };
}

function main() {
  const { inputFile, redactFile } = parseArgs(process.argv);
  const resolvedInput = path.resolve(inputFile);

  if (!fs.existsSync(resolvedInput)) {
    console.error(`Error: Input file not found: ${resolvedInput}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(resolvedInput, "utf8");
  const normalized = rawText.replace(/\r\n/g, "\n");
  const lineCount = normalized.length === 0 ? 0 : normalized.split("\n").length;
  const charCount = normalized.length;
  const deliveryMode = charCount > PASTE_CHAR_LIMIT ? "upload" : "paste";

  const { findings, sanitized } = scanAndRedact(rawText);

  if (redactFile) {
    const resolvedOut = path.resolve(redactFile);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, sanitized, "utf8");

    console.log(
      JSON.stringify(
        {
          status: findings.length > 0 ? "redacted" : "clean",
          inputFile: resolvedInput,
          outputFile: resolvedOut,
          charCount,
          lineCount,
          recommendedDelivery: deliveryMode,
          uploadNote:
            deliveryMode === "upload"
              ? "Text exceeds 4000 chars. Stage the output file into <Artifact Directory Path>/browser_sandbox/uploads/ for attachment upload."
              : "Text is <= 4000 chars and safe to paste directly into Gemini Web.",
          redactedCount: findings.length,
          findings,
        },
        null,
        2
      )
    );
    process.exit(0);
  }

  if (findings.length > 0) {
    console.error(
      JSON.stringify(
        {
          status: "blocked_secrets_detected",
          inputFile: resolvedInput,
          charCount,
          lineCount,
          recommendedDelivery: deliveryMode,
          findingsCount: findings.length,
          findings,
          actionRequired:
            "Sensitive credentials detected. Re-run with --redact <output_file> before sending to Gemini Web.",
        },
        null,
        2
      )
    );
    process.exit(2);
  }

  console.log(
    JSON.stringify(
      {
        status: "clean",
        inputFile: resolvedInput,
        charCount,
        lineCount,
        recommendedDelivery: deliveryMode,
        uploadNote:
          deliveryMode === "upload"
            ? "Text exceeds 4000 chars. Stage into <Artifact Directory Path>/browser_sandbox/uploads/ for attachment upload."
            : "Text is <= 4000 chars and safe to paste directly into Gemini Web.",
        findingsCount: 0,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main();
