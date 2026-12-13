/**
 * A strict JSON parser (RFC 8259) that keeps what JSON.parse throws away:
 * where every value starts and ends in the source, how many bytes it takes
 * without whitespace, and, when the text is not JSON, the exact line and
 * column of the first character that breaks it, with a reason in words.
 */

export type Kind = "object" | "array" | "string" | "number" | "boolean" | "null";

export type JNode = {
  kind: Kind;
  /** The property name or array index under the parent; null for the root. */
  key: string | number | null;
  /** For a string, boolean or null: the value. For a number: its source text. */
  value?: string | boolean | null;
  children?: JNode[];
  /** Source offsets, end exclusive. */
  start: number;
  end: number;
  /** UTF-8 bytes of the value with the whitespace between tokens removed. */
  bytes: number;
  /** This node and everything under it. */
  count: number;
  depth: number;
  /** JSON Pointer (RFC 6901), also the node's id. */
  pointer: string;
  /** Path segments from the root. */
  path: (string | number)[];
  /** A name used again later in the same object: JSON.parse keeps only the last. */
  shadowed?: boolean;
  /** A number JavaScript cannot hold as written: what JSON.parse turns it into. */
  lossy?: string;
};

export type ParseError = { message: string; pos: number; line: number; col: number };
export type Parsed = { ok: true; root: JNode } | { ok: false; error: ParseError };

const MAX_DEPTH = 500;

/** UTF-8 length of s[a, b): one byte for ASCII, two to four above it. */
export function utf8(s: string, a = 0, b = s.length) {
  let n = 0;
  for (let i = a; i < b; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < b && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      // a surrogate pair is one character of four bytes; a lone half is
      // written as U+FFFD, three bytes, like any other BMP character
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

export function lineCol(text: string, pos: number) {
  let line = 1;
  let last = -1;
  for (let i = 0; i < pos && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, col: pos - last };
}

const escapePointer = (k: string | number) => String(k).replace(/~/g, "~0").replace(/\//g, "~1");

class Fail extends Error {
  why: string;
  pos: number;
  constructor(why: string, pos: number) {
    super(why);
    this.why = why;
    this.pos = pos;
  }
}

/** How a character reads in an error message. */
function show(ch: string | undefined) {
  if (ch === undefined) return "the end of the text";
  if (ch === "\n") return "a line break";
  if (ch === "\t") return "a tab";
  if (ch === "\r") return "a carriage return";
  if (ch === "﻿") return "a byte order mark";
  const c = ch.charCodeAt(0);
  if (c < 0x20) return `the control character U+${c.toString(16).padStart(4, "0").toUpperCase()}`;
  return ch;
}

export function parse(text: string): Parsed {
  let i = 0;
  const n = text.length;

  const ws = () => {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };

  /** Explain a character where a value should start. */
  const notAValue = (what: string): never => {
    const ch = text[i];
    if (ch === undefined) throw new Fail(`The text ends where ${what} should be`, i);
    if (ch === "'") throw new Fail("Strings and names take double quotes in JSON, not single quotes", i);
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) throw new Fail("JSON has no comments", i);
    if (ch === "}" || ch === "]") throw new Fail(`Found ${ch} where ${what} should be`, i);
    if (ch === "﻿") throw new Fail("A byte order mark: JSON.parse rejects it, so remove it", i);
    if (/[A-Za-z_$]/.test(ch)) {
      const word = /^[A-Za-z_$][\w$]*/.exec(text.slice(i, i + 40))![0];
      if (word === "undefined" || word === "NaN" || word === "Infinity")
        throw new Fail(`${word} is JavaScript, not JSON: use null or a string`, i);
      if (word === "True" || word === "False" || word === "None" || word === "TRUE" || word === "FALSE")
        throw new Fail(`${word} is not JSON: the literals are true, false and null, in lower case`, i);
      throw new Fail(`Unexpected word ${word}: the only words in JSON are true, false and null`, i);
    }
    if (ch === "+") throw new Fail("A number in JSON cannot start with +", i);
    if (ch === ".") throw new Fail("A number needs a digit before the decimal point", i);
    throw new Fail(`Found ${show(ch)} where ${what} should be`, i);
  };

  const str = (): string => {
    const open = i;
    i++; // the opening quote
    let out = "";
    let run = i;
    while (true) {
      if (i >= n) {
        const at = lineCol(text, open);
        throw new Fail(`The string that opens at line ${at.line}, column ${at.col} is never closed`, n);
      }
      const c = text.charCodeAt(i);
      if (c === 34) {
        out += text.slice(run, i);
        i++;
        return out;
      }
      if (c === 92) {
        out += text.slice(run, i);
        const e = text[i + 1];
        const map: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
        if (e !== undefined && e in map) {
          out += map[e];
          i += 2;
        } else if (e === "u") {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Fail("\\u needs exactly four hex digits", i);
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (e === undefined) {
          throw new Fail("The text ends inside an escape", i);
        } else {
          throw new Fail(`\\${show(e)} is not an escape JSON knows: use \\" \\\\ \\/ \\b \\f \\n \\r \\t or \\u`, i);
        }
        run = i;
        continue;
      }
      if (c < 0x20) {
        throw new Fail(
          c === 10 ? "A raw line break inside a string: write it as \\n" : c === 9 ? "A raw tab inside a string: write it as \\t" : `${show(text[i])} inside a string must be escaped`,
          i,
        );
      }
      i++;
    }
  };

  const num = (): string => {
    const s = i;
    if (text[i] === "-") i++;
    const d = (k: number) => k < n && text.charCodeAt(k) >= 48 && text.charCodeAt(k) <= 57;
    if (!d(i)) {
      if (text[i] === ".") throw new Fail("A number needs a digit before the decimal point", i);
      throw new Fail(`A minus sign must be followed by a digit, not ${show(text[i])}`, i);
    }
    if (text[i] === "0") {
      i++;
      if (d(i)) throw new Fail("A number cannot have a leading zero", s);
      if (text[i] === "x" || text[i] === "X") throw new Fail("JSON has no hexadecimal numbers", s);
    } else while (d(i)) i++;
    if (text[i] === ".") {
      i++;
      if (!d(i)) throw new Fail("A decimal point must be followed by a digit", i);
      while (d(i)) i++;
    }
    if (text[i] === "e" || text[i] === "E") {
      i++;
      if (text[i] === "+" || text[i] === "-") i++;
      if (!d(i)) throw new Fail("An exponent needs a digit", i);
      while (d(i)) i++;
    }
    return text.slice(s, i);
  };

  const word = (w: string) => {
    if (text.startsWith(w, i)) {
      i += w.length;
      if (i < n && /[\w$]/.test(text[i]!)) {
        i -= w.length;
        notAValue("a value");
      }
      return true;
    }
    return false;
  };

  const value = (key: string | number | null, path: (string | number)[], depth: number): JNode => {
    if (depth > MAX_DEPTH) throw new Fail(`Nested deeper than ${MAX_DEPTH} levels, where this explorer stops (JSON.parse goes further)`, i);
    const pointer = path.length ? "/" + path.map(escapePointer).join("/") : "";
    const base = { key, depth, pointer, path };
    const start = i;
    const ch = text[i];
    if (ch === "{") {
      i++;
      ws();
      const children: JNode[] = [];
      const seen = new Map<string, JNode>();
      let bytes = 2;
      // where the last comma stood: a trailing comma is reported there, not at the bracket
      let comma = -1;
      if (text[i] === "}") {
        i++;
      } else {
        while (true) {
          ws();
          if (text[i] !== '"') {
            if (text[i] === "}" && children.length) throw new Fail("A trailing comma before }: JSON allows none", comma);
            if (text[i] === "'") throw new Fail("Property names take double quotes in JSON, not single quotes", i);
            if (text[i] !== undefined && /[A-Za-z_$]/.test(text[i]!)) throw new Fail("Property names must be in double quotes", i);
            notAValue("a property name in double quotes");
          }
          const ks = i;
          const k = str();
          const keyBytes = utf8(text, ks, i);
          ws();
          if (text[i] !== ":") {
            if (text[i] === undefined) throw new Fail("The text ends where : after the property name should be", i);
            throw new Fail(`Expected : after the property name, found ${show(text[i])}`, i);
          }
          i++;
          ws();
          const child = value(k, [...path, k], depth + 1);
          const prev = seen.get(k);
          if (prev) prev.shadowed = true;
          seen.set(k, child);
          children.push(child);
          bytes += keyBytes + 1 + child.bytes;
          ws();
          if (text[i] === ",") {
            bytes += 1;
            comma = i;
            i++;
            continue;
          }
          if (text[i] === "}") {
            i++;
            break;
          }
          if (text[i] === undefined) throw new Fail("The text ends inside an object: expected , or }", i);
          if (text[i] === '"') throw new Fail("Missing comma between properties", i);
          throw new Fail(`Expected , or } after a property value, found ${show(text[i])}`, i);
        }
      }
      const count = 1 + children.reduce((t, c) => t + c.count, 0);
      return { ...base, kind: "object", children, start, end: i, bytes, count };
    }
    if (ch === "[") {
      i++;
      ws();
      const children: JNode[] = [];
      let bytes = 2;
      let comma = -1;
      if (text[i] === "]") {
        i++;
      } else {
        while (true) {
          ws();
          if (text[i] === "]" && children.length) throw new Fail("A trailing comma before ]: JSON allows none", comma);
          if (text[i] === ",") throw new Fail("An empty slot: JSON arrays cannot skip a value", i);
          const child = value(children.length, [...path, children.length], depth + 1);
          children.push(child);
          bytes += child.bytes;
          ws();
          if (text[i] === ",") {
            bytes += 1;
            comma = i;
            i++;
            continue;
          }
          if (text[i] === "]") {
            i++;
            break;
          }
          if (text[i] === undefined) throw new Fail("The text ends inside an array: expected , or ]", i);
          throw new Fail(`Expected , or ] after an array item, found ${show(text[i])}`, i);
        }
      }
      const count = 1 + children.reduce((t, c) => t + c.count, 0);
      return { ...base, kind: "array", children, start, end: i, bytes, count };
    }
    if (ch === '"') {
      const v = str();
      return { ...base, kind: "string", value: v, start, end: i, bytes: utf8(text, start, i), count: 1 };
    }
    if (ch === "-" || (ch !== undefined && ch >= "0" && ch <= "9")) {
      const raw = num();
      const node: JNode = { ...base, kind: "number", value: raw, start, end: i, bytes: raw.length, count: 1 };
      const v = Number(raw);
      if (!Number.isFinite(v)) node.lossy = String(v);
      else if (/^-?\d+$/.test(raw) && BigInt(raw) !== BigInt(v)) node.lossy = String(v);
      else if (v === 0 && /[1-9]/.test(raw.split(/[eE]/)[0]!)) node.lossy = "0";
      return node;
    }
    if (word("true")) return { ...base, kind: "boolean", value: true, start, end: i, bytes: 4, count: 1 };
    if (word("false")) return { ...base, kind: "boolean", value: false, start, end: i, bytes: 5, count: 1 };
    if (word("null")) return { ...base, kind: "null", value: null, start, end: i, bytes: 4, count: 1 };
    return notAValue("a value");
  };

  try {
    ws();
    if (i >= n) throw new Fail("Empty: a JSON text needs one value", i);
    const root = value(null, [], 0);
    ws();
    if (i < n) {
      if (text[i] === ",") throw new Fail("A comma after the end of the value: a JSON text holds one value", i);
      throw new Fail(`More text after the value ends: a JSON text holds one value, found ${show(text[i])}`, i);
    }
    return { ok: true, root };
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    const { line, col } = lineCol(text, e.pos);
    return { ok: false, error: { message: e.why, pos: e.pos, line, col } };
  }
}

/** The three ways to write a path, from the root's segments. */
const ident = /^[A-Za-z_$][\w$]*$/;
export function jsPath(path: (string | number)[]) {
  return (
    "data" +
    path.map((k) => (typeof k === "number" ? `[${k}]` : ident.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`)).join("")
  );
}
const jqIdent = /^[A-Za-z_][\w]*$/;
export function jqPath(path: (string | number)[]) {
  const s = path.map((k) => (typeof k === "number" ? `[${k}]` : jqIdent.test(k) ? `.${k}` : `.${JSON.stringify(k)}`)).join("");
  return s.startsWith(".") ? s : `.${s}`;
}
export function pointerOf(path: (string | number)[]) {
  return path.length ? "/" + path.map(escapePointer).join("/") : "";
}
