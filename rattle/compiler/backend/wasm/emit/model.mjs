// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0

// node model.mjs MODULE FOLDER STEPS MOUNT.. < RESULTS writes an antt project to FOLDER that runs calls of the
// module's exports in the AnTT Wasm model, wasm-model. Each line of RESULTS is a call and its results the way wabt's
// wasm-interp prints them, such as `add(i32:2, i32:3) => i32:5`, or `div(i32:1, i32:0) => error: …` for a trap. The
// project has a theorem for each call: that the model validates the module, starts the export with those arguments,
// and finishes with those results, or traps, within STEPS steps. `antt check FOLDER/src` refuses each theorem whose
// call the model ends otherwise or not within STEPS. A theorem that the model validates the module comes first; a
// line `invalid` instead of calls says that it rejects the module. A line `undecodable` says that the model's decoder
// rejects the bytes, as malformed or as a module that the model doesn't have: the project then has only the bytes and
// that theorem. Each MOUNT is NAME=FOLDER for the project file, which has to mount std and the model as WasmModel.
//
// A word of the model holds its bits and a proof that they are in range, and two words with the same bits can hold
// proofs that aren't the same term, as when `normalize` made one from a number out of range. So the theorems compare
// the results' types and bits: `canonical-run` rebuilds each result from its bits. The script refuses numbers out of
// range in RESULTS.
//
// This script decodes the module into the model's terms itself, and it isn't proved. It refuses what the model
// doesn't have: sections other than type, function, export and code, other kinds of export, results that are labels',
// and instructions outside the model. But the project also holds the module's bytes, `emitted-bytes`, and the theorem
// `emitted-decodes`: that the model's own decoder, `decode-module` of wasm-model's Decode, reads them as these terms.
// So `antt` checks the decoding; what it can't check is that `emitted-bytes` are the bytes of MODULE.
//
// With --slice, the project's module has only the functions that the calls reach, renumbered, and the script skips
// each call that reaches what the model doesn't have, printing `skipped call-N: REASON`; it also skips the other
// sections and kinds of export but imports. That is for official tests, whose modules mix in what the model doesn't
// have: the functions a call reaches don't use the other sections, so they behave as in the whole module. In place of
// `emitted-decodes`, the theorem `emitted-does-not-decode` says that the model's decoder rejects the whole module.
import fs from "fs";
import path from "path";

const slice = process.argv[2] === "--slice";
const [modulePath, folder, steps, ...mounts] = process.argv.slice(slice ? 3 : 2);
if (!/^[0-9]+$/.test(steps ?? "")) {
  throw new Error("usage: node model.mjs [--slice] MODULE FOLDER STEPS MOUNT.. < RESULTS");
}

class Reader {
  constructor(bytes) {
    this.bytes = bytes;
    this.at = 0;
  }
  get done() {
    return this.at === this.bytes.length;
  }
  byte() {
    if (this.done) throw new Error(`the module ends early, at byte ${this.at}`);
    return this.bytes[this.at++];
  }
  // An unsigned LEB128 number of at most `bits` bits.
  unsigned(bits = 32) {
    let value = 0n;
    for (let shift = 0n; ; shift += 7n) {
      const byte = this.byte();
      value |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)) break;
      if (shift + 7n >= BigInt(bits)) throw new Error(`a LEB128 number at byte ${this.at} is too long`);
    }
    if (value >> BigInt(bits)) throw new Error(`a LEB128 number at byte ${this.at} is too large`);
    return value;
  }
  // A signed LEB128 number of `bits` bits, as the unsigned bits of the two's complement.
  signed(bits) {
    let value = 0n;
    let shift = 0n;
    let byte;
    do {
      byte = this.byte();
      value |= BigInt(byte & 0x7f) << shift;
      shift += 7n;
      if (shift > BigInt(bits) + 6n) throw new Error(`a LEB128 number at byte ${this.at} is too long`);
    } while (byte & 0x80);
    if (byte & 0x40) value -= 1n << shift;
    if (value !== BigInt.asIntN(bits, value)) throw new Error(`a LEB128 number at byte ${this.at} is out of range`);
    return BigInt.asUintN(bits, value);
  }
  index() {
    return Number(this.unsigned());
  }
  vector(read) {
    return Array.from({ length: this.index() }, () => read());
  }
  slice(length) {
    if (this.at + length > this.bytes.length) throw new Error(`the module ends early, at byte ${this.bytes.length}`);
    const reader = new Reader(this.bytes.subarray(this.at, this.at + length));
    this.at += length;
    return reader;
  }
}

const valueTypes = { 0x7f: "i32-ty", 0x7e: "i64-ty" };
// A value type, or an Error for one that the model doesn't have but whose encoding is known: f32, f64, v128,
// funcref, externref, and (ref null? HEAPTYPE).
const valueType = reader => {
  const code = reader.byte();
  if (code in valueTypes) return valueTypes[code];
  const error = new Error(`the model has no value type 0x${code.toString(16)}`);
  if (code === 0x63 || code === 0x64) reader.signed(33);
  else if (![0x7d, 0x7c, 0x7b, 0x70, 0x6f].includes(code)) throw error;
  return error;
};
const known = it => {
  if (it instanceof Error) throw it;
  return it;
};
const attempt = make => {
  try {
    return make();
  } catch (error) {
    return error;
  }
};

const compares = ["eq-op", "ne-op", "lt-s-op", "lt-u-op", "gt-s-op", "gt-u-op", "le-s-op", "le-u-op", "ge-s-op",
  "ge-u-op"];
const binaries = ["add-op", "sub-op", "mul-op", "sdiv-op", "udiv-op", "srem-op", "urem-op", "and-op", "or-op",
  "xor-op", "shl-op", "shr-s-op", "shr-u-op", "rotl-op", "rotr-op"];
const plain = {
  0x01: "nop", 0x1a: "drop-value", 0x1b: "i32-select", 0x45: "i32-eqz", 0x50: "i64-eqz", 0x67: "i32-clz", 0x68: "i32-ctz",
  0x69: "i32-popcnt", 0x79: "i64-clz", 0x7a: "i64-ctz", 0x7b: "i64-popcnt", 0xa7: "i32-wrap-i64",
  0xac: "i64-extend-i32-s", 0xad: "i64-extend-i32-u", 0xc0: "i32-extend8-s", 0xc1: "i32-extend16-s",
  0xc2: "i64-extend8-s", 0xc3: "i64-extend16-s", 0xc4: "i64-extend32-s",
};
compares.forEach((op, at) => {
  plain[0x46 + at] = `i32-compare ${op}`;
  plain[0x51 + at] = `i64-compare ${op}`;
});
binaries.forEach((op, at) => {
  plain[0x6a + at] = `i32-binary ${op}`;
  plain[0x7c + at] = `i64-binary ${op}`;
});

const blockType = reader => {
  const code = reader.byte();
  if (code !== 0x40) throw new Error(`the model has only labels without results, not type 0x${code.toString(16)}`);
};

// The instructions up to an `end` (or an `else`, where `elseEnds`), and the byte that ended them.
function sequence(reader, elseEnds = false) {
  const instructions = [];
  for (;;) {
    const code = reader.byte();
    if (code === 0x0b || (elseEnds && code === 0x05)) return [instructions, code];
    if (code in plain) {
      instructions.push(`basic ${wrap(plain[code])}`);
    } else if (code === 0x20 || code === 0x21) {
      instructions.push(`basic (${code === 0x20 ? "local-get" : "local-set"} ${reader.index()})`);
    } else if (code === 0x41 || code === 0x42) {
      const [width, bits] = code === 0x41 ? ["w32", 32] : ["w64", 64];
      instructions.push(`basic (push-${width === "w32" ? "i32" : "i64"} (normalize ${width} ${reader.signed(bits)}))`);
    } else if (code === 0x02 || code === 0x03) {
      blockType(reader);
      instructions.push(`${code === 0x02 ? "block" : "loop"} ${body(sequence(reader)[0])}`);
    } else if (code === 0x04) {
      blockType(reader);
      const [then, ended] = sequence(reader, true);
      const otherwise = ended === 0x05 ? sequence(reader)[0] : [];
      instructions.push(`if-control ${body(then)} ${body(otherwise)}`);
    } else if (code === 0x0c || code === 0x0d) {
      instructions.push(`${code === 0x0c ? "branch" : "branch-if"} ${reader.index()}`);
    } else if (code === 0x10) {
      instructions.push(`call-function ${reader.index()}`);
    } else if (code === 0x0f) {
      instructions.push("return-control");
    } else if (code === 0x00) {
      instructions.push("unreachable-control");
    } else {
      throw new Error(`the model has no instruction 0x${code.toString(16)}, at byte ${reader.at - 1}`);
    }
  }
}

const wrap = term => (term.includes(" ") ? `(${term})` : term);
const list = items => (items.length ? `[ ${items.join(", ")} ]` : "[]");
const body = instructions => `(seq ${list(instructions)})`;

// The module's types and the code of its functions are each a term, or an Error for what the model doesn't have.
function decode(bytes, slice) {
  const reader = new Reader(bytes);
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  if (!header.every(byte => reader.byte() === byte)) throw new Error("the module has no Wasm 1 header");
  const module = { types: [], functions: [], exports: [], codes: [] };
  let last = 0;
  while (!reader.done) {
    const id = reader.byte();
    const section = reader.slice(reader.index());
    if (slice && id !== 2 && ![1, 3, 7, 10].includes(id)) continue;
    if (![1, 3, 7, 10].includes(id) || id <= last) throw new Error(`the model has no section ${id} here`);
    last = id;
    if (id === 1) {
      module.types = section.vector(() => {
        if (section.byte() !== 0x60) throw new Error("a type isn't a function's");
        const parameters = section.vector(() => valueType(section));
        const results = section.vector(() => valueType(section));
        return attempt(() => {
          [...parameters, ...results].forEach(known);
          if (results.length > 1) throw new Error("the model has no function with more than one result");
          const result = results.length ? results[0].replace("-ty", "-result") : "no-result";
          return `function-type ${list(parameters)} ${result}`;
        });
      });
    } else if (id === 3) {
      module.functions = section.vector(() => section.index());
    } else if (id === 7) {
      module.exports = section.vector(() => {
        const name = [...section.slice(section.index()).bytes];
        const kind = section.byte();
        if (kind !== 0x00 && !slice) throw new Error("the model exports only functions");
        return { name, kind, index: section.index() };
      }).filter(it => it.kind === 0x00);
    } else {
      module.codes = section.vector(() => {
        const code = section.slice(section.index());
        return attempt(() => {
          const locals = code.vector(() => [Number(code.unsigned()), known(valueType(code))]).flatMap(
            ([count, type]) => Array(count).fill(type));
          const instructions = sequence(code)[0];
          if (!code.done) throw new Error("a function's code goes on after its end");
          return { locals, instructions };
        });
      });
    }
    if (!section.done) throw new Error(`section ${id} goes on after its contents`);
  }
  if (module.functions.length !== module.codes.length) throw new Error("the module has a function without code");
  return module;
}

// The whole module, which has to be the model's.
const whole = bytes => {
  const module = decode(bytes, false);
  [...module.types, ...module.codes].forEach(known);
  return module;
};

const bytes = fs.readFileSync(modulePath);
const lines = fs.readFileSync(0, "utf8").split("\n").filter(it => it);
const [invalid, undecodable] = ["invalid", "undecodable"].map(it => lines.length === 1 && lines[0] === it);
if (slice && (invalid || undecodable)) throw new Error(`a slice of a module can't show that the module is ${lines[0]}`);
const module = undecodable ? { types: [], functions: [], exports: [], codes: [] } : slice ? decode(bytes, true)
  : whole(bytes);
const parsed = (invalid || undecodable ? [] : lines).map(line => {
  const match = /^([^(]*)\((.*)\) =>(?: (.*))?$/.exec(line);
  if (!match) throw new Error(`a call isn't NAME(ARGUMENTS) => RESULTS: ${line}`);
  const [, name, argumentText, resultText] = match;
  return { line, name, argumentText, resultText };
});
const calls = term => [...term.matchAll(/call-function ([0-9]+)/g)].map(it => Number(it[1]));

// The functions that the module has, by index, and the calls that --slice skips, by their place.
let chosen = module.functions.map((type, at) => at);
const skipped = new Map();
if (slice) {
  const exported = new Map(module.exports.map(it => [Buffer.from(it.name).toString("hex"), it.index]));
  const reached = new Set();
  parsed.forEach((call, at) => {
    const pending = [exported.get(Buffer.from(call.name).toString("hex"))].filter(it => it !== undefined);
    const reach = new Set();
    let reason;
    while (pending.length && !reason) {
      const index = pending.pop();
      if (reach.has(index)) continue;
      reach.add(index);
      const [type, code] = [module.types[module.functions[index]], module.codes[index]];
      reason = code === undefined ? "a call of a function that the module doesn't have"
        : type === undefined ? "a function of a type that the module doesn't have"
          : [type, code].find(it => it instanceof Error)?.message;
      if (!reason) pending.push(...calls(code.instructions.join(" ")));
    }
    if (reason) skipped.set(at, reason);
    else reach.forEach(it => reached.add(it));
  });
  chosen = [...reached].sort((a, b) => a - b);
}

// With --slice, the chosen functions and their types are renumbered; otherwise each index stays as it is, even one
// out of range, for the model to reject.
const types = slice ? [...new Set(chosen.map(at => module.functions[at]))].sort((a, b) => a - b)
  : module.types.map((type, at) => at);
const [typeIndex, functionIndex] = [types, chosen].map(indices => slice ? new Map(indices.map((it, at) => [it, at]))
  : { get: it => it });
const term = [
  "wasm-module",
  `    ${list(types.map(at => module.types[at]))}`,
  `    ${list(chosen.map(at => {
    const { locals, instructions } = module.codes[at];
    const renumbered = instructions.map(it => it.replace(/call-function ([0-9]+)/g,
      (call, index) => `call-function ${functionIndex.get(Number(index))}`));
    return `function-declaration ${typeIndex.get(module.functions[at])} ${list(locals)} ${body(renumbered)}`;
  }))}`,
  `    ${list(module.exports.filter(it => !slice || chosen.includes(it.index)).map(({ name, index }) =>
    `function-export ${list(name)} ${functionIndex.get(index)}`))}`,
].join("\n");

const value = text => {
  const match = /^(i32|i64):(0|[1-9][0-9]*)$/.exec(text);
  if (!match || BigInt(match[2]) >> (match[1] === "i32" ? 32n : 64n)) throw new Error(`the model has no value ${text}`);
  return `${match[1]}-val (normalize ${match[1] === "i32" ? "w32" : "w64"} ${match[2]})`;
};
const theorems = parsed.flatMap(({ line, name, argumentText, resultText }, at) => {
  if (skipped.has(at)) return [];
  const values = text => list(text ? text.split(", ").map(value) : []);
  const ending = /^error: /.test(resultText ?? "") ? "execution-trap" : `(execution-finished ${values(resultText)})`;
  // The comment escapes what isn't printable ASCII, such as a byte-order mark in a name, which antt refuses there.
  const comment = line.replace(/[^\x20-\x7e]/gu, it => `\\u{${it.codePointAt(0).toString(16)}}`);
  return [[
    `-- ${comment}`,
    `pub call-${at + 1} :`,
    `    canonical-run (run-export ${steps} emitted ${list([...Buffer.from(name)])} ${values(argumentText)})`,
    `    ≡ accepted ${ending}`,
    "unfolding run-export emitted seq canonical-run canonical-values canonical",
    `call-${at + 1} = refl`,
  ].join("\n")];
});

// The module's bytes as a list, in lines of at most 100 columns.
const byteLines = [];
for (const byte of bytes) {
  const last = byteLines.length - 1;
  if (last < 0 || byteLines[last].length + `, ${byte}`.length > 88) byteLines.push(String(byte));
  else byteLines[last] += `, ${byte}`;
}
const byteList = byteLines.length ? `[ ${byteLines.join(",\n      ")} ]` : "[]";

// The model's decoder reads the bytes as `emitted`, or, for a module that isn't the model's, rejects them.
const decoding = `pub emitted-bytes : List ℕ
emitted-bytes =
    ${byteList}

${!slice && !undecodable ? `pub emitted-decodes : decode-module emitted-bytes ≡ accepted emitted
unfolding decode-module emitted-bytes emitted seq
emitted-decodes = refl` : undecodable || attempt(() => whole(bytes)) instanceof Error
  ? `pub emitted-does-not-decode : decode-module emitted-bytes ≡ rejected
unfolding decode-module emitted-bytes
emitted-does-not-decode = refl` : ""}
`;

const definitions = undecodable ? decoding : `pub seq : List ControlInstruction → ControlSequence
seq [] = sequence-end
seq (instruction ∷ rest) = sequence-cons instruction (seq rest)

pub emitted : WasmModule
emitted =
    ${term}

${decoding}
${invalid ? "pub emitted-is-invalid : validate-module emitted ≡ rejected" :
    "pub emitted-validates : validate-module emitted ≡ accepted emitted"}
unfolding run-export emitted seq
${invalid ? "emitted-is-invalid" : "emitted-validates"} = refl

pub canonical : Value → Value
canonical (i32-val word) = i32-val (normalize w32 word.0)
canonical (i64-val word) = i64-val (normalize w64 word.0)

pub canonical-values : List Value → List Value
canonical-values [] = []
canonical-values (value ∷ rest) = canonical value ∷ canonical-values rest

pub canonical-run : Check ExecutionStepResult → Check ExecutionStepResult
canonical-run (accepted (execution-finished values)) =
    accepted (execution-finished (canonical-values values))
canonical-run run = run

${theorems.join("\n\n")}
`;

// What each module of the model gives, of which the file brings in what it uses.
const names = {
  "WasmModel.Control": `ControlInstruction ControlSequence basic block branch branch-if call-function i32-result
    i64-result if-control loop no-result return-control sequence-cons sequence-end unreachable-control`,
  "WasmModel.Machine": `Check Value accepted i32-ty i32-val i64-ty i64-val local-get local-set push-i32 push-i64
    rejected
    ${Object.values(plain).map(it => it.split(" ")[0]).join(" ")}`,
  "WasmModel.Module": `ExecutionStepResult WasmModule execution-finished execution-trap function-declaration
    function-export function-type run-export validate-module wasm-module`,
  "WasmModel.Scalar": `normalize w32 w64 ${compares.join(" ")} ${binaries.join(" ")}`,
  "WasmModel.Decode": "decode-module",
  "Prim.Native.Nat": "ℕ",
};
const used = name => new RegExp(`(^|[^\\w-])${name.replace(/[[\]]/g, "\\$&")}($|[^\\w-])`).test(definitions);
const imports = Object.entries(names).flatMap(([module, all]) => {
  const words = [...new Set(all.split(/\s+/).filter(it => it && used(it)))].sort();
  return words.length ? [`from ${module} use\n    ${words.join(", ")}`] : [];
});

const origin = undecodable ? ", which it doesn't decode." : slice
  ? ", which it decoded; that decoding isn't proved.\n-- It has only the functions that the calls reach, renumbered."
  : ". `emitted-decodes` checks its decoding.";
const source = `-- Made by model.mjs from ${path.basename(modulePath)}${origin}
from std.List use List, [], ◌∷◌
from std.Path use refl, ◌≡◌
${imports.join("\n")}

${definitions}`;

const project = {
  name: "calls",
  mounts: Object.fromEntries(mounts.map(it => it.split("="))),
  "native-extensions": ["nat"],
};
fs.mkdirSync(path.join(folder, "src"), { recursive: true });
fs.writeFileSync(path.join(folder, "antt-project.json"), JSON.stringify(project, null, 2) + "\n");
fs.writeFileSync(path.join(folder, "src", "Lib.antt"), "pub mod Calls\n");
fs.writeFileSync(path.join(folder, "src", "Calls.antt"), source);
skipped.forEach((reason, at) => console.log(`skipped call-${at + 1}: ${reason}`));
