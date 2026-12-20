// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0

// node calls.mjs MODULE < CALLS runs calls of the module's exports in Node's Wasm engine, V8. Each line of CALLS is
// an export's name and its i32 arguments, which may be written unsigned. Each call is printed the way wabt's
// wasm-interp prints it, with each i32 as unsigned.
import fs from "fs";

const [path] = process.argv.slice(2);
const bytes = fs.readFileSync(path);
if (!WebAssembly.validate(bytes)) throw new Error(`V8 finds ${path} invalid`);
const { exports } = new WebAssembly.Instance(new WebAssembly.Module(bytes));
const unsigned = value => `i32:${Number(value) >>> 0}`;

for (const line of fs.readFileSync(0, "utf8").split("\n").filter(it => it)) {
  const [name, ...values] = line.split(" ");
  const result = exports[name](...values.map(Number));
  console.log(`${name}(${values.map(unsigned).join(", ")}) => ${unsigned(result)}`);
}
