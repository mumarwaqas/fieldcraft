#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const SRC_PATH = path.join(ROOT, "src", "fieldcraft.js");
const DIST_DIR = path.join(ROOT, "dist");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

const VERSION = pkg.version;
const BANNER = `/*! FieldCraft v${VERSION} | MIT License | (c) RichQuill */\n`;

const UMD_HEAD = `(function (global, factory) {
  if (typeof module === "object" && typeof module.exports === "object") {
    module.exports = factory();
  } else {
    global.FieldCraft = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function () {\n`;

const UMD_TAIL = `\n  return FieldCraft;\n});\n`;

const ESM_TAIL = `\nconst make = (config) => FieldCraft.make(config);

export {
  FieldCraft,
  make,
  MessageBag,
  ValidatedInput,
  FormRequest,
  AuthorizationException,
  ValidationException,
};

export default FieldCraft;
`;

// Keywords after which a `/` starts a regular expression literal.
const REGEX_PREV_KEYWORDS = new Set([
  "return",
  "throw",
  "case",
  "in",
  "of",
  "instanceof",
  "typeof",
  "void",
  "delete",
  "new",
  "else",
  "do",
  "yield",
  "await",
]);

function isIdentStart(ch) {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_" ||
    ch === "$"
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

function isDigit(ch) {
  return ch >= "0" && ch <= "9";
}

function isWhitespace(ch) {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\f" || ch === "\v";
}

/**
 * Safe tokenizer-based JavaScript minifier (zero dependencies).
 * Preserves strings, template literals (including nested ${...}), regex literals,
 * and inserts minimal whitespace/newlines where required by JS grammar & ASI.
 */
function minifyJS(source) {
  const tokens = [];
  const len = source.length;
  let i = 0;
  let sawNewline = false;
  // Stack tracks nested template literal `${` brace depth.
  const templateBraceStack = [];

  function lastSignificantToken() {
    for (let k = tokens.length - 1; k >= 0; k--) {
      if (tokens[k].type !== "newline") return tokens[k];
    }
    return null;
  }

  function canStartRegex() {
    const prev = lastSignificantToken();
    if (!prev) return true;
    if (prev.type === "ident") return REGEX_PREV_KEYWORDS.has(prev.value);
    if (prev.type === "number" || prev.type === "string" || prev.type === "template" || prev.type === "regex") {
      return false;
    }
    if (prev.type === "punct") {
      if (prev.value === ")" || prev.value === "]" || prev.value === "++" || prev.value === "--") {
        return false;
      }
      return true;
    }
    return true;
  }

  function readTemplateChunk(isStart) {
    // Assumes `i` is positioned right after `` ` `` (start) or `}` (continuation)
    let out = isStart ? "`" : "}";
    while (i < len) {
      const ch = source[i];
      if (ch === "\\") {
        out += source[i] + (source[i + 1] ?? "");
        i += 2;
        continue;
      }
      if (ch === "`") {
        out += "`";
        i++;
        tokens.push({ type: isStart ? "template" : "template_tail", value: out, nl: sawNewline });
        sawNewline = false;
        return;
      }
      if (ch === "$" && source[i + 1] === "{") {
        out += "${";
        i += 2;
        tokens.push({ type: isStart ? "template_head" : "template_middle", value: out, nl: sawNewline });
        sawNewline = false;
        templateBraceStack.push(0);
        return;
      }
      out += ch;
      i++;
    }
    throw new Error("Unterminated template literal");
  }

  while (i < len) {
    const ch = source[i];

    // Newline tracking
    if (ch === "\n") {
      sawNewline = true;
      i++;
      continue;
    }

    // Other whitespace
    if (isWhitespace(ch)) {
      i++;
      continue;
    }

    // Line comment
    if (ch === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") sawNewline = true;
        i++;
      }
      i += 2;
      continue;
    }

    // String literals
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let out = quote;
      i++;
      while (i < len) {
        const c = source[i];
        if (c === "\\") {
          out += c + (source[i + 1] ?? "");
          i += 2;
          continue;
        }
        out += c;
        i++;
        if (c === quote) break;
      }
      tokens.push({ type: "string", value: out, nl: sawNewline });
      sawNewline = false;
      continue;
    }

    // Template literal start
    if (ch === "`") {
      i++;
      readTemplateChunk(true);
      continue;
    }

    // Track braces inside template literal expressions
    if (ch === "{" && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1]++;
      tokens.push({ type: "punct", value: "{", nl: sawNewline });
      sawNewline = false;
      i++;
      continue;
    }
    if (ch === "}" && templateBraceStack.length > 0) {
      if (templateBraceStack[templateBraceStack.length - 1] === 0) {
        templateBraceStack.pop();
        i++;
        readTemplateChunk(false);
        continue;
      }
      templateBraceStack[templateBraceStack.length - 1]--;
      tokens.push({ type: "punct", value: "}", nl: sawNewline });
      sawNewline = false;
      i++;
      continue;
    }

    // Regex literal vs division operator
    if (ch === "/" && canStartRegex()) {
      let out = "/";
      i++;
      let inClass = false;
      while (i < len) {
        const c = source[i];
        if (c === "\\") {
          out += c + (source[i + 1] ?? "");
          i += 2;
          continue;
        }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) {
          out += "/";
          i++;
          break;
        }
        out += c;
        i++;
      }
      while (i < len && /[a-z]/i.test(source[i])) {
        out += source[i];
        i++;
      }
      tokens.push({ type: "regex", value: out, nl: sawNewline });
      sawNewline = false;
      continue;
    }

    // Numbers
    if (isDigit(ch) || (ch === "." && isDigit(source[i + 1] || ""))) {
      let out = "";
      while (i < len && (isDigit(source[i]) || isIdentStart(source[i]) || source[i] === ".")) {
        if ((source[i] === "e" || source[i] === "E") && (source[i + 1] === "+" || source[i + 1] === "-")) {
          out += source[i] + source[i + 1];
          i += 2;
          continue;
        }
        out += source[i];
        i++;
      }
      tokens.push({ type: "number", value: out, nl: sawNewline });
      sawNewline = false;
      continue;
    }

    // Identifiers & keywords
    if (isIdentStart(ch)) {
      let out = "";
      while (i < len && isIdentPart(source[i])) {
        out += source[i];
        i++;
      }
      tokens.push({ type: "ident", value: out, nl: sawNewline });
      sawNewline = false;
      continue;
    }

    // Multi-char punctuators (longest match first)
    const rest4 = source.slice(i, i + 4);
    const rest3 = source.slice(i, i + 3);
    const rest2 = source.slice(i, i + 2);
    const multi4 = [">>>="];
    const multi3 = ["===", "!==", ">>>", "<<=", ">>=", "**=", "&&=", "||=", "??=", "..."];
    const multi2 = [
      "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "=>", "++", "--",
      "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**",
    ];

    let punct = ch;
    if (multi4.includes(rest4)) punct = rest4;
    else if (multi3.includes(rest3)) punct = rest3;
    else if (multi2.includes(rest2)) punct = rest2;

    tokens.push({ type: "punct", value: punct, nl: sawNewline });
    sawNewline = false;
    i += punct.length;
  }

  function needsSeparator(prev, curr) {
    if (!prev) return "";
    const pv = prev.value;
    const cv = curr.value;

    const prevIsWord = prev.type === "ident" || prev.type === "number";
    const currIsWord = curr.type === "ident" || curr.type === "number";

    // Preserve ASI newline between statement-ending and statement-starting tokens
    if (curr.nl) {
      const noSemiPrev =
        prev.type === "ident" &&
        (pv === "return" || pv === "throw" || pv === "break" || pv === "continue");
      if (noSemiPrev) return "\n";

      const prevCanEnd =
        prev.type === "ident" ||
        prev.type === "number" ||
        prev.type === "string" ||
        prev.type === "regex" ||
        prev.type === "template" ||
        prev.type === "template_tail" ||
        pv === ")" ||
        pv === "]" ||
        pv === "}" ||
        pv === "++" ||
        pv === "--";

      const currCanStart =
        curr.type === "ident" ||
        curr.type === "number" ||
        curr.type === "string" ||
        curr.type === "regex" ||
        curr.type === "template" ||
        curr.type === "template_head" ||
        cv === "(" ||
        cv === "[" ||
        cv === "{" ||
        cv === "}" ||
        cv === "+" ||
        cv === "-" ||
        cv === "++" ||
        cv === "--" ||
        cv === "!" ||
        cv === "~" ||
        cv === "`";

      if (prevCanEnd && currCanStart) {
        // Avoid breaking `}` + `else`/`catch`/`finally`/`while` or `;`
        if (pv === "}" && (cv === "else" || cv === "catch" || cv === "finally" || cv === ")")) {
          return prevIsWord && currIsWord ? " " : "";
        }
        return "\n";
      }
    }

    // Two adjacent word-like tokens always need a space
    if (prevIsWord && currIsWord) return " ";
    if (prev.type === "number" && cv === ".") return " ";
    if (prev.type === "ident" && curr.type === "regex") return " ";

    // Prevent token merging (e.g., `+ +` -> `++`, `- -` -> `--`, `/ *` -> `/*`, `< !` -> `<!`)
    if ((pv === "+" && (cv === "+" || cv === "++")) || (pv === "++" && cv === "+")) return " ";
    if ((pv === "-" && (cv === "-" || cv === "--")) || (pv === "--" && cv === "-")) return " ";
    if (pv === "/" && (cv === "/" || cv === "*")) return " ";
    if (pv === "<" && (cv === "!" || cv === "-")) return " ";
    if (pv === "return" && (cv === "/" || curr.type === "regex")) return " ";

    // Template literal tokens already include delimiters
    return "";
  }

  let output = "";
  let prev = null;
  for (const tok of tokens) {
    // Strip redundant semicolon immediately before `}`
    if (tok.value === "}" && prev && prev.type === "punct" && prev.value === ";") {
      output = output.slice(0, -1);
    }
    output += needsSeparator(prev, tok) + tok.value;
    prev = tok;
  }

  return output;
}

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function gzipSize(content) {
  return zlib.gzipSync(Buffer.from(content, "utf8"), { level: 9 }).length;
}

function brotliSize(content) {
  return zlib.brotliCompressSync(Buffer.from(content, "utf8")).length;
}

function build() {
  if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
  }

  const rawSource = fs.readFileSync(SRC_PATH, "utf8");
  // Extract leading doc comment so it stays above the UMD wrapper
  const docMatch = rawSource.match(/^(\/\*\*[\s\S]*?\*\/\s*)/);
  const docComment = docMatch ? docMatch[1] : "";
  const body = docMatch ? rawSource.slice(docMatch[1].length) : rawSource;

  // 1. Readable UMD build (dist/fieldcraft.js)
  const umd = `${docComment}${UMD_HEAD}${body.trimEnd()}${UMD_TAIL}`;
  const umdPath = path.join(DIST_DIR, "fieldcraft.js");
  fs.writeFileSync(umdPath, umd, "utf8");

  // 2. Standalone native ESM build (dist/fieldcraft.mjs)
  const esm = `${docComment}${body.trimEnd()}${ESM_TAIL}`;
  const esmPath = path.join(DIST_DIR, "fieldcraft.mjs");
  fs.writeFileSync(esmPath, esm, "utf8");

  // 3. Minified UMD build (dist/fieldcraft.min.js)
  const min = `${BANNER}${minifyJS(umd)}\n`;
  const minPath = path.join(DIST_DIR, "fieldcraft.min.js");
  fs.writeFileSync(minPath, min, "utf8");

  // Print size report
  const artifacts = [
    ["dist/fieldcraft.js", umd],
    ["dist/fieldcraft.mjs", esm],
    ["dist/fieldcraft.min.js", min],
  ];

  console.log(`Built FieldCraft v${VERSION}:`);
  for (const [name, content] of artifacts) {
    const rawBytes = Buffer.byteLength(content, "utf8");
    const gz = gzipSize(content);
    const br = brotliSize(content);
    console.log(
      `  ${name.padEnd(24)} ${formatKB(rawBytes).padStart(9)}  | gzip: ${formatKB(gz).padStart(8)}  | brotli: ${formatKB(br).padStart(8)}`,
    );
  }
}

build();
