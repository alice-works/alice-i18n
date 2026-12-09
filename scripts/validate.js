#!/usr/bin/env node
"use strict";

const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");

const PLACEHOLDER_RE = /\{[A-Za-z0-9_]+\}/g;
const ROOT = path.resolve(__dirname, "..");

/** Parse JSON while rejecting duplicate object keys at every nesting level. */
function parseUniqueJson(source) {
  let i = 0;
  const len = source.length;

  function skipWs() {
    while (i < len && (source[i] === " " || source[i] === "\n" || source[i] === "\r" || source[i] === "\t")) {
      i += 1;
    }
  }

  function readString() {
    const start = i;
    if (source[i] !== '"') throw new SyntaxError(`Expected string at ${i}`);
    i += 1;
    while (i < len) {
      const ch = source[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === '"') {
        i += 1;
        return JSON.parse(source.slice(start, i));
      }
      i += 1;
    }
    throw new SyntaxError("Unterminated string");
  }

  function checkValue() {
    skipWs();
    if (i >= len) throw new SyntaxError("Unexpected end of JSON");
    const ch = source[i];
    if (ch === "{") {
      i += 1;
      const keys = new Set();
      skipWs();
      if (source[i] === "}") {
        i += 1;
        return;
      }
      while (true) {
        skipWs();
        const key = readString();
        if (keys.has(key)) throw new Error(`duplicate key ${JSON.stringify(key)}`);
        keys.add(key);
        skipWs();
        if (source[i] !== ":") throw new SyntaxError(`Expected ':' at ${i}`);
        i += 1;
        checkValue();
        skipWs();
        if (source[i] === ",") {
          i += 1;
          continue;
        }
        if (source[i] === "}") {
          i += 1;
          return;
        }
        throw new SyntaxError(`Expected ',' or '}' at ${i}`);
      }
    }
    if (ch === "[") {
      i += 1;
      skipWs();
      if (source[i] === "]") {
        i += 1;
        return;
      }
      while (true) {
        checkValue();
        skipWs();
        if (source[i] === ",") {
          i += 1;
          continue;
        }
        if (source[i] === "]") {
          i += 1;
          return;
        }
        throw new SyntaxError(`Expected ',' or ']' at ${i}`);
      }
    }
    if (ch === '"') {
      readString();
      return;
    }
    while (i < len && !",]} \n\r\t".includes(source[i])) {
      i += 1;
    }
  }

  const parsed = JSON.parse(source);
  checkValue();
  return parsed;
}

function placeholders(text) {
  return [...new Set(text.match(PLACEHOLDER_RE) ?? [])].sort().join(",");
}

function loadLocales() {
  const raw = readFileSync(path.join(ROOT, "locales.json"), "utf8");
  const data = parseUniqueJson(raw);
  if (!Array.isArray(data) || data.length === 0 || !data.every((x) => typeof x === "string" && x.length > 0)) {
    throw new Error("locales.json must be a non-empty array of locale strings");
  }
  return data;
}

function collectJsonFiles(dirName) {
  const dir = path.join(ROOT, dirName);
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => path.join(dir, name));
}

function main() {
  const locales = loadLocales();
  const localeSet = new Set(locales);
  const files = [...collectJsonFiles("messages"), ...collectJsonFiles("plugins")];
  if (files.length === 0) {
    console.error("ERROR: no JSON files found under messages/ or plugins/");
    process.exit(1);
  }

  const seen = new Map();
  const errors = [];

  for (const filePath of files) {
    const rel = path.relative(ROOT, filePath).split(path.sep).join("/");
    let data;
    try {
      data = parseUniqueJson(readFileSync(filePath, "utf8"));
    } catch (error) {
      errors.push(`${rel}: ${error.message}`);
      continue;
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      errors.push(`${rel}: top-level value must be a JSON object`);
      continue;
    }

    for (const [key, entry] of Object.entries(data)) {
      if (!key) {
        errors.push(`${rel}: invalid empty key`);
        continue;
      }
      if (seen.has(key)) {
        errors.push(`${rel}: duplicate key '${key}' (already defined in ${seen.get(key)})`);
        continue;
      }
      seen.set(key, rel);

      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        errors.push(`${rel}: key '${key}' must map to an object`);
        continue;
      }

      const extra = Object.keys(entry).filter((loc) => !localeSet.has(loc)).sort();
      if (extra.length > 0) {
        errors.push(`${rel}: key '${key}' has unknown locales [${extra.join(", ")}]`);
      }

      const missingOrEmpty = locales.filter(
        (loc) => typeof entry[loc] !== "string" || entry[loc].length === 0,
      );
      if (missingOrEmpty.length > 0) {
        errors.push(`${rel}: key '${key}' missing/empty locales [${missingOrEmpty.join(", ")}]`);
        continue;
      }

      const baseVars = placeholders(entry[locales[0]]);
      for (const loc of locales.slice(1)) {
        const curVars = placeholders(entry[loc]);
        if (curVars !== baseVars) {
          errors.push(
            `${rel}: key '${key}' placeholder mismatch in '${loc}' (expected [${baseVars}], got [${curVars}])`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    for (const line of errors) {
      console.error(`ERROR: ${line}`);
    }
    console.error(`FAILED: ${errors.length} error(s) across ${files.length} files`);
    process.exit(1);
  }

  console.log(`OK: ${seen.size} keys across ${files.length} files (${locales.join(", ")})`);
}

main();
