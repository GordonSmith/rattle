// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0

// node official.mjs WORK STEPS WAST.. runs the assertions of official .wast files, such as spec/test/core/i32.wast,
// in this model. It needs wast2json and Node, and antt as $ANTT or on the PATH. It writes below WORK only: what
// wast2json makes of each file, and an antt project with a module for each Wasm module of the file, which
// ../rattle/compiler/backend/wasm/emit/model.mjs writes. That module has a theorem for each `assert_return` and
// `assert_trap` of the Wasm module, run with STEPS steps, and one that the model validates the Wasm module; or, for an
// `assert_invalid`, one that the model rejects it. When model.mjs can't decode a whole Wasm module, its module has
// only the functions that the assertions reach (model.mjs --slice), and the slice is validated instead.
//
// The model's decoder checks model.mjs's: for a whole Wasm module that model.mjs decodes, a theorem says that the
// model's decoder reads its bytes as model.mjs does; for one that model.mjs can't decode, and for a binary
// `assert_malformed`, one says that the model's decoder rejects them. A text `assert_malformed` that is only
// `(func (export "NAME"))`, with NAME of printable ASCII and two-digit escapes, is the binary module that has a
// function and exports it with NAME's bytes: the module is malformed in either form just when those bytes aren't
// UTF-8. Other text modules aren't run.
//
// What the model doesn't have is counted, not run: a Wasm module that model.mjs can't decode or slice, with its
// assertions, an assertion that reaches what it can't decode, one with a value other than an i32 or i64, and every
// other kind of command. It prints a line for each assertion or module on which the model and the file, or the model
// and model.mjs, disagree, and the counts for each file and in all. It exits with 1 if there is such a line. These are
// tests: a theorem says only what the model does with the bytes in its module, which aren't proved to be the official
// module's, and a slice's functions aren't proved to be those that the module's bytes have.
import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const [work, steps, ...files] = process.argv.slice(2);
if (!work || !/^[0-9]+$/.test(steps ?? "") || !files.length) {
  throw new Error("usage: node official.mjs WORK STEPS WAST..");
}
const here = path.dirname(fileURLToPath(import.meta.url));
const translate = path.join(here, "../rattle/compiler/backend/wasm/emit/model.mjs");
const mounts = [`std=${path.join(here, "../antt/lib")}`, `WasmModel=${here}`];
const antt = process.env.ANTT ?? "antt";

const run = (command, args, input, cwd) =>
  spawnSync(command, args, { input, cwd, encoding: "utf8", maxBuffer: 1 << 28 });
const add = (counts, key, by = 1) => (counts[key] = (counts[key] ?? 0) + by);
const show = counts => Object.entries(counts).map(([key, count]) => `${count} ${key}`).join(", ") || "none";
const reason = error => error.replace(/,? at byte [0-9]+| 0x[0-9a-f]+/g, "");
const leb = value => value < 128 ? [value] : [value % 128 + 128, ...leb(Math.floor(value / 128))];
const section = (id, contents) => [id, ...leb(contents.length), ...contents];

// The binary module for a text module that is only `(func (export "NAME"))`, or undefined.
const exportOnly = text => {
  const match = /^\(func \(export "((?:[\x20\x21\x23-\x5b\x5d-\x7e]|\\[0-9a-fA-F]{2})*)"\)\)\s*$/.exec(text);
  if (!match) return undefined;
  const name = [...match[1].matchAll(/\\([0-9a-fA-F]{2})|(.)/g)].map(([, hex, it]) => hex ? parseInt(hex, 16)
    : it.charCodeAt(0));
  return Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, [1, 0x60, 0, 0]), ...section(3, [1, 0]),
    ...section(7, [1, ...leb(name.length), ...name, 0, 0]), ...section(10, [1, 2, 0, 11])]);
};

let disagreed = false;
const all = { ran: {}, unsupported: {}, notRun: {} };
for (const file of files) {
  const name = path.basename(file, ".wast");
  const folder = path.join(work, name);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const counts = { ran: {}, unsupported: {}, notRun: {} };
  const converted = run("wast2json", [file, "-o", path.join(folder, `${name}.json`)]);
  if (converted.status !== 0) {
    console.log(`${name}.wast: wast2json can't read it: ${converted.stderr.split("\n")[0]}`);
    add(all.notRun, "files that wast2json can't read");
    continue;
  }
  const { commands } = JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`), "utf8"));

  // Each Wasm module, with the lines for model.mjs: its calls, `invalid`, or `undecodable`.
  const modules = [];
  const named = new Map();
  let current;
  for (const command of commands) {
    if (command.type === "module") {
      current = command.filename.endsWith(".wasm") ? { file: command.filename, lines: [], line: command.line }
        : undefined;
      if (current) modules.push(current);
      else add(counts.unsupported, "modules that aren't binary");
      if (command.name) named.set(command.name, current);
    } else if (command.type === "assert_invalid" && command.filename.endsWith(".wasm")) {
      modules.push({ file: command.filename, lines: ["invalid"], line: command.line, invalid: true });
    } else if (command.type === "assert_malformed" && command.filename.endsWith(".wasm")) {
      modules.push({ file: command.filename, lines: ["undecodable"], line: command.line, malformed: true });
    } else if (command.type === "assert_malformed" && command.module_type === "text"
      && exportOnly(fs.readFileSync(path.join(folder, command.filename), "utf8"))) {
      const file = command.filename.replace(/\.wat$/, ".wasm");
      const text = fs.readFileSync(path.join(folder, command.filename), "utf8");
      fs.writeFileSync(path.join(folder, file), exportOnly(text));
      modules.push({ file, lines: ["undecodable"], line: command.line, malformed: true, text: true });
    } else if (/^assert_(return|trap)$/.test(command.type) && command.action.type === "invoke") {
      const target = command.action.module ? named.get(command.action.module) : current;
      const values = [...command.action.args, ...(command.type === "assert_return" ? command.expected : [])];
      if (!target) {
        add(counts.unsupported, "assertions of a module that isn't binary");
      } else if (values.some(it => it.type !== "i32" && it.type !== "i64")) {
        add(counts.unsupported, "assertions with a value that isn't an i32 or i64");
      } else if (/[()\n]/.test(command.action.field)) {
        add(counts.unsupported, "assertions of an export whose name has a parenthesis");
      } else {
        const text = values => values.map(it => `${it.type}:${it.value}`).join(", ");
        const results = command.type === "assert_trap" ? ` error: ${command.text}`
          : command.expected.length ? ` ${text(command.expected)}` : "";
        target.lines.push(`${command.action.field}(${text(command.action.args)}) =>${results}`);
        target.at = [...(target.at ?? []), command.line];
      }
    } else {
      add(counts.notRun, /^assert_(return|trap)$/.test(command.type)
        ? `${command.type} of a ${command.action.type}` : command.type);
    }
  }

  // model.mjs writes each module's project; its Calls.antt becomes a module of one project for the file.
  const project = path.join(folder, "project");
  fs.mkdirSync(path.join(project, "src"), { recursive: true });
  const decoded = [];
  for (const [at, module] of modules.entries()) {
    const out = path.join(folder, `module-${at}`);
    const translated = (flags, lines) => run("node", [translate, ...flags, path.join(folder, module.file), out, steps,
      ...mounts], lines.join("\n") + "\n");
    let written = module.malformed ? undefined : translated([], module.lines);
    if (written && written.status !== 0 && !module.invalid && module.lines.length) {
      const whole = written;
      written = translated(["--slice"], module.lines);
      module.sliced = true;
      if (written.status === 0) {
        module.skipped = new Set();
        for (const [, call, why] of written.stdout.matchAll(/^skipped call-([0-9]+): (.*)$/gm)) {
          module.skipped.add(Number(call) - 1);
          add(counts.unsupported, `assertions that reach what model.mjs can't decode (${reason(why)})`);
        }
        if (module.skipped.size === module.lines.length) {
          written = undefined;
          add(counts.unsupported, "modules whose assertions all reach what model.mjs can't decode");
        }
      } else {
        written = whole;
      }
    }
    if (written && written.status !== 0) {
      const why = reason(/Error: (.*)/.exec(written.stderr)?.[1] ?? "?");
      add(counts.unsupported, `${module.invalid ? "invalid modules" : "modules"} that model.mjs can't decode (${why})`);
      if (!module.invalid && module.lines.length) {
        add(counts.unsupported, "assertions of those modules", module.lines.length);
      }
    }
    // Without its calls, a module that model.mjs still can't decode has only the theorem that the model's decoder
    // rejects it.
    if (!written || written.status !== 0) {
      if (!module.malformed && !module.invalid && module.lines.length && translated([], []).status === 0) continue;
      written = translated([], ["undecodable"]);
      if (written.status !== 0) throw new Error(`model.mjs can't write the bytes of ${module.file}: ${written.stderr}`);
      Object.assign(module, { undecodable: true, sliced: false, skipped: undefined });
    }
    const theorems = fs.readFileSync(path.join(out, "src", "Calls.antt"), "utf8");
    module.decodes = /^pub emitted-decodes :/m.test(theorems);
    module.rejected = /^pub emitted-does-not-decode :/m.test(theorems);
    module.name = `M${at}`;
    fs.copyFileSync(path.join(out, "src", "Calls.antt"), path.join(project, "src", `${module.name}.antt`));
    fs.copyFileSync(path.join(out, "antt-project.json"), path.join(project, "antt-project.json"));
    decoded.push(module);
  }
  fs.writeFileSync(path.join(project, "src", "Lib.antt"), decoded.map(it => `pub mod ${it.name}\n`).join(""));

  // Which theorems antt refused, by module and name.
  const failed = new Set();
  if (decoded.length) {
    const said = run(antt, ["check", "--no-cache", "src"], undefined, project);
    const output = said.stdout + said.stderr;
    for (const match of output.matchAll(/^src\/(M[0-9]+)\.antt:[0-9]+:[0-9]+: [A-Za-z]+: in `([^`]+)`/gm)) {
      failed.add(`${match[1]} ${match[2]}`);
    }
    if (said.status !== 0 && !failed.size || said.status === 0 && failed.size) {
      console.log(output);
      throw new Error(`antt's status on ${name}.wast doesn't match the theorems it refused`);
    }
  }
  const disagree = (line, what) => {
    console.log(`${name}.wast:${line}: ${what}`);
    disagreed = true;
  };
  for (const module of decoded) {
    const refused = theorem => failed.has(`${module.name} ${theorem}`);
    if (module.decodes) {
      if (refused("emitted-decodes")) disagree(module.line, "the model decodes the module otherwise than model.mjs");
      add(counts.ran, `modules that it decodes ${refused("emitted-decodes") ? "otherwise than" : "as"} model.mjs`);
    }
    if (module.rejected) {
      const kind = module.text ? "malformed text modules, in binary," : module.malformed ? "malformed modules"
        : "modules that model.mjs can't decode";
      if (refused("emitted-does-not-decode")) {
        disagree(module.line, module.malformed ? "the model decodes a malformed module"
          : "the model decodes a module that model.mjs can't");
      }
      add(counts.ran, `${kind} that it ${refused("emitted-does-not-decode") ? "decodes" : "rejects"}`);
    }
    if (module.undecodable) continue;
    if (module.invalid) {
      if (failed.has(`${module.name} emitted-is-invalid`)) disagree(module.line, "the model accepts an invalid module");
      add(counts.ran, failed.has(`${module.name} emitted-is-invalid`) ? "invalid modules that the model accepts"
        : "invalid modules that it rejects");
      continue;
    }
    const kind = module.sliced ? "slices of modules" : "modules";
    if (failed.has(`${module.name} emitted-validates`)) disagree(module.line, `the model rejects the ${kind}`);
    add(counts.ran, `${kind} that it ${failed.has(`${module.name} emitted-validates`) ? "rejects" : "validates"}`);
    module.lines.forEach((line, at) => {
      if (module.skipped?.has(at)) return;
      if (failed.has(`${module.name} call-${at + 1}`)) disagree(module.at[at], `the model fails ${line}`);
      add(counts.ran, `assertions that it ${failed.has(`${module.name} call-${at + 1}`) ? "fails" : "passes"}`);
    });
  }
  console.log(`${name}.wast: ran ${show(counts.ran)}; didn't run ${show(counts.unsupported)}; and ${
    show(counts.notRun)}`);
  for (const [part, each] of Object.entries(counts)) {
    for (const [key, count] of Object.entries(each)) add(all[part], key, count);
  }
}
console.log(`In all: ran ${show(all.ran)}; didn't run ${show(all.unsupported)}; and ${show(all.notRun)}`);
process.exit(disagreed ? 1 : 0);
