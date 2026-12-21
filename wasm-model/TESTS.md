# Model coverage

The AnTT declarations in `src/` are the executable checks for this model.
They are hand-written semantic cases informed by the pinned official test
suite. Official `.wast` files are run separately, by
[`official.mjs`](./official.mjs); see [Official test files](#official-test-files).

The Rattle backend has separate tests in
[`rattle/compiler/backend/wasm`](../rattle/compiler/backend/wasm/README.md).
They cover its current `i32`/`u32`/`bool` emitter slice and are not model checks
or a proof that emitted code preserves MIR semantics.

| Model area | Checked cases | Official Core test references |
|---|---|---|
| Integer values and operations | `src/Scalar.antt`: wrapping arithmetic, signed and unsigned division/remainder and traps, comparisons, shifts, rotations, leading/trailing zero counts, population counts, narrowing and sign extension | [`i32.wast`](./spec/test/core/i32.wast), [`i64.wast`](./spec/test/core/i64.wast) |
| Typed instructions and locals | `src/Machine.antt`: operand types, local indexing, integer op typing, conversions, and dispatch to scalar semantics | [`i32.wast`](./spec/test/core/i32.wast), [`i64.wast`](./spec/test/core/i64.wast), [`func.wast`](./spec/test/core/func.wast) |
| Structured control | `src/Control.antt`: block exits, loop restarts, if-arm choice, conditional branches, returns, traps, invalid stack use, branches and conditional branches to outer blocks and loops, including from an `if` arm, and rejected branches past the outermost label; typed returns inside blocks, loops and `if` arms, and functions with a result that end in a label that never falls through; code after `unreachable`, `return` and branches, with operators, calls, labels and conditional branches on unknown operands, and rejected mistyped dead operands, dead values left at the end of a block or function, and mistyped uses of a dead conditional branch's result; labels entered above other values, which they can't pop; returns above other values; and branches and conditional branches to the function's own label (each verdict agrees with wabt 1.0.36 and V8) | [`block.wast`](./spec/test/core/block.wast), [`loop.wast`](./spec/test/core/loop.wast), [`if.wast`](./spec/test/core/if.wast), [`br.wast`](./spec/test/core/br.wast), [`br_if.wast`](./spec/test/core/br_if.wast), [`return.wast`](./spec/test/core/return.wast), [`unreachable.wast`](./spec/test/core/unreachable.wast) |
| Functions and modules | `src/Module.antt`: signature and function-index resolution, argument order/types, locals initialization, caller restoration, recursion steps, export lookup/uniqueness/targets, and invalid modules; `run-export` runs in which a `return` and a branch to the function's label drop the values below the result, and a conditional branch to the function's label is taken or falls through (V8 and wabt's `wasm-interp` return the same values) | [`call.wast`](./spec/test/core/call.wast), [`func.wast`](./spec/test/core/func.wast), [`type.wast`](./spec/test/core/type.wast) |
| Canonical binary slice | `src/Binary.antt`: answer-module round trips for constants 0–63; direct-call round trips for every one-byte signed-LEB immediate, including `i32 -64`, `i32 -2`, and `i32 -1`; rejection of out-of-range immediates and trailing bytes; validation and six-step execution of decoded `main` | No `.wast` suite coverage; value-42 direct-call bytes match the focused Rattle backend byte test; the backend's checked `compile_module` theorem emits these shared bytes for every one-byte immediate |
| Binary decoder | `src/Decode.antt`: unsigned and signed LEB128 numbers at their bounds, with the padding Core allows, and rejected numbers out of range, too long or unfinished; UTF-8 of each length, and rejected overlong encodings, surrogates, code points above U+10FFFF, and unfinished or lone continuation bytes; an empty module; wat2wasm's bytes for a module with nested labels, both forms of `if`, a call and an export named "é", and for a function with every numeric instruction that the model has; malformed modules, each of which wabt 1.0.36 refuses too: a wrong header, `else` outside an `if` and a second `else`, code missing its `end` or going on after it, sections out of order, repeated, past the end or with a trailing byte, a function without code, an export name that isn't UTF-8, and 2^32 locals or more; a list with a number that isn't a byte; and well-formed modules outside the model: `f32.const`, a label with a result, an `f32` parameter, two results, a table export and a custom section; and, for each width that the backend's `push_u32` and `push_i32` contracts state, the contract's bytes, followed by any others, read as the number written, with a negative `push_i32` value as `negsuc n`; for the bytes of each clause of `write_section`'s contract, the section reads as what its contents reader reads from the payload; the header and four sections decode to the module of what their payloads read as; and a module whose code section's size takes two bytes decodes by these lemmas alone. `src/Binary.antt`: the decoder reads the answer and direct-call slices, for every constant, as the modules that they encode | [`binary.wast`](./spec/test/core/binary.wast), [`binary-leb128.wast`](./spec/test/core/binary-leb128.wast), [`custom.wast`](./spec/test/core/custom.wast), [`names.wast`](./spec/test/core/names.wast), [`utf8-invalid-encoding.wast`](./spec/test/core/utf8-invalid-encoding.wast) |
| Backend's module writer | `src/Writer.antt`: `decodes-module-bytes`, that the bytes which the shared spec `backend.ModuleBytes` says the backend's `module_bytes` writes decode as the module of its functions, for any number of them, and lemmas that read each part on the way, from `push_u32`'s bytes to each section's vector; the direct-call fixture's bytes, which the `module_bytes` contract states, are `module-bytes` of its two functions for every immediate, and decode, for each immediate below 64, as the module that `Binary.antt` computes; a one-function, one-i32-local assignment-return module whose complete specified bytes decode as its module; and a function of 200 parameters, whose count and type section's size take two bytes each, decodes as the function that returns its last parameter; `decodes-written-module`, that payloads shorter than 2^32 bytes bound the count, parameter counts and names that it assumes, and lemmas that the module's bytes are bytes if its payloads' are | No `.wast` suite coverage; the backend's `module_bytes` contract `general` states its `Ok` bytes as the same spec's, and `compile_module`'s `general` that `decode-module` reads them by `decodes-written-module` |

Each clause added for Core's stack-polymorphic typing, values below labels and
branches to the function's label was mutated, one at a time: 20 mutations, each
of which fails at least one theorem. So does each of 40 mutations of the
decoder: of its LEB128 bounds and lengths, each UTF-8 check, the check of
export names, where `else` may be, trailing bytes in code, sections and
modules, opcodes, the width of `i64.const`, the count and type of locals, the
header, block, value and result types, export kinds, and the order and sizes
of sections. Two of them also fail official files: without the check of export
names, the model decodes each of the 176 modules of
`utf8-invalid-encoding.wast`, and with two comparison opcodes swapped, it
decodes the module of `i32.wast` otherwise than `model.mjs`. Each of 14
mutations of the LEB128 lemmas' statements, of a bound, a byte, the width, the
modulus or the number read, is refused. So is each of 24 mutations of the
section and module lemmas' statements: of a bound, a byte, a section id, the
payload read, the bytes after a section, the header, and the module. Each of
58 mutations of `Writer.antt`'s theorem, its lemmas, the shared spec and its
tests makes a statement false, and is refused at that statement. So is each of
four of the lemmas after it: `names-utf8` without its UTF-8 check, at
`export-entries-fit`; `index-entries-long` with one entry more;
`all-bytes-of-items` for items below 257; and `u32-bytes-in-range` for values
below 2^37.

`Decode.antt` also proves `decodes-one-byte-local-get` for every local index
below 128 and arbitrary following bytes. The backend's `emit_operand`
`copy_decodes` contract connects it to the actual written copy-instruction
bytes; changing its opcode from `local.get` to `local.set` fails the backend
proof gate. `decodes-wrapping-i32-add-assignment-return` also decodes the exact
assignment-then-return sequence, including `local.get 0` and function end.
`Module.antt` additionally proves that the corresponding one-function module
validates and that its exported `main` returns zero with the zero-initialized
local. `Writer.antt` also proves that the complete bytes in the shared
`backend.ModuleBytes` specification decode to this model module. The compiler's
checked `assignment_return_decodes` clause connects the actual
`compile_module` output for this one-function shape to the fixture. These are
narrow results, not general whole-body decoding or preservation.
The two-parameter assignment/return fixture is checked too:
`Writer.antt` decodes its complete shared-spec and literal module bytes,
and the compiler's `two_parameter_assignment_return_decodes` clause connects
actual output to `wrapping-add-two-parameters-module`. `Module.antt` proves
that module validates and returns wrapping addition for arbitrary i32 inputs
in six steps; separate cases cover unsigned wrap to zero and signed wrap to
`0x80000000`. A compiler runtime test checks the complete exported `main`
bytes. The proof gate rejects a decoder clause claiming the old nullary module.
The model also proves validation and arbitrary-input execution for a
two-parameter wrapping-subtraction module, including underflow, and proves that
the literal module bytes decode to it. The checked backend
`two_parameter_sub_assignment_return_decodes` clause now connects actual
`compile_module` output for the fixed assignment/return fixture to that module.
This is not a general body-preservation theorem. Additional theorems cover the
wrapping-subtraction and wrapping-multiplication opcodes and their
local-get/local-set instruction decoding.

The backend's
[`Composition.antt`](../rattle/compiler/backend/wasm/proofs/Composition.antt)
also proves a finite `control-step` trace for arbitrary sequences of copy
assignments followed by a local return. Source definedness and destination
typing, a local-state relation and matching local/type counts suffice to
derive target reads and writes and relate the result. A sequential swap checks
source overwrite order. At statement granularity, the backend separately
proves that a copy assignment in its two-parameter/one-local layout emits
`local.get` and `local.set` bytes and that the decoder reads them as the matching
model instructions. The arbitrary-list backend theorem now composes exact
`emit_function_body` bytes, complete function-body decoding, the parsed MIR
meaning, source/model simulation, and control-code validation for that layout.
The model also validates the corresponding one-function module. Its validation
lemma is conditional on i32 local-type lookups, which the compiler proof
derives from bounded indices. The compiler-output bytes are not yet connected
to that model module at module granularity for arbitrary bodies; the
copy-sequence specialization of `compile_module` now proves that connection and
the module's validity. `compiled-copy-sequence-preserves` composes that result
with the body-level source/model simulation. Arbitrary supported bodies and
general generated-module validation remain open.

## Official test files

[`official.mjs`](./official.mjs) runs the assertions of official `.wast` files
in this model. It needs wabt's `wast2json`, Node, and `antt` as `$ANTT` or on the
`PATH`, and writes only below its first argument. Its second is the most steps
that a call may take. From `spec/test/core`:

```sh
ANTT=/path/to/rattle/antt/target/release/antt \
  node ../../../official.mjs /tmp/official 3000000 i32.wast i64.wast …
```

For each Wasm module of a file,
[`model.mjs`](../rattle/compiler/backend/wasm/emit/model.mjs) writes an AnTT
module with a theorem that the model validates it, and one for each
`assert_return` and `assert_trap`: that `run-export` ends the call with those
results, or a trap, within the given number of steps. For an `assert_invalid`,
the theorem is that the model rejects the module. When `model.mjs` can't decode
a whole module, it writes only the functions that the assertions reach (its
`--slice` mode), and the slice is validated instead. What the model doesn't
have is counted, not run.

The model's decoder, `decode-module`, checks `model.mjs`'s. For each whole
module that `model.mjs` decodes, a theorem says that `decode-module` reads its
bytes as `model.mjs` does; for each that `model.mjs` can't decode, run or not,
a theorem says that `decode-module` rejects them. So does one for each binary
`assert_malformed`, and for each text one that is only
`(func (export "NAME"))`, which `official.mjs` writes in binary: that module is
malformed just when the bytes of NAME aren't UTF-8. Other text modules aren't
run. It prints a line for each assertion or module on which the model and the
file, or the model and `model.mjs`, disagree, and exits with 1 if there is one.
These are tests: a theorem says only what the model does with the bytes that
`model.mjs` copied into it, and a slice's functions aren't proved to be those
of the module's bytes.

With wabt 1.0.36 and the pinned commit, it runs these 30 files with no
disagreement, in about four minutes. The fifth column has the modules that
`decode-module` reads as `model.mjs` does, and those that `model.mjs` can't
decode, which `decode-module` rejects.

| File | Modules / slices validated | Assertions passed | Invalid modules rejected | Decoded as `model.mjs` / rejected | Malformed modules rejected | Assertions not run | Invalid modules not run | Other commands |
|---|---|---|---|---|---|---|---|---|
| `i32.wast` | 1 / 0 | 374 | 31 | 32 / 52 | 0 | 0 | 52 | 2 |
| `i64.wast` | 1 / 0 | 384 | 4 | 5 / 25 | 0 | 0 | 25 | 2 |
| `int_exprs.wast` | 19 / 0 | 89 | 0 | 19 / 0 | 0 | 0 | 0 | 0 |
| `int_literals.wast` | 1 / 0 | 30 | 0 | 1 / 0 | 0 | 0 | 0 | 20 |
| `block.wast` | 0 / 1 | 2 | 15 | 15 / 141 | 0 | 50 | 140 | 15 |
| `loop.wast` | 0 / 1 | 14 | 5 | 5 / 23 | 0 | 63 | 22 | 15 |
| `if.wast` | 0 / 1 | 5 | 22 | 22 / 71 | 0 | 119 | 70 | 24 |
| `br.wast` | 0 / 1 | 8 | 3 | 3 / 18 | 0 | 68 | 17 | 0 |
| `return.wast` | 0 / 1 | 19 | 9 | 9 / 12 | 0 | 44 | 11 | 0 |
| `call.wast` | 0 / 1 | 8 | 14 | 14 / 5 | 0 | 62 | 4 | 2 |
| `local_get.wast` | 0 / 1 | 5 | 10 | 10 / 7 | 0 | 14 | 6 | 0 |
| `local_set.wast` | 0 / 1 | 12 | 18 | 18 / 16 | 0 | 7 | 15 | 0 |
| `nop.wast` | 0 / 1 | 38 | 2 | 2 / 3 | 0 | 45 | 2 | 0 |
| `unreachable.wast` | 0 / 1 | 19 | 0 | 0 / 1 | 0 | 44 | 0 | 0 |
| `labels.wast` | 0 / 1 | 2 | 0 | 0 / 4 | 0 | 23 | 3 | 0 |
| `fac.wast` | 0 / 1 | 3 | 0 | 0 / 1 | 0 | 3 | 0 | 1 |
| `forward.wast` | 0 / 0 | 0 | 0 | 0 / 1 | 0 | 4 (+1 module) | 0 | 0 |
| `switch.wast` | 0 / 0 | 0 | 0 | 0 / 2 | 0 | 26 (+1 module) | 1 | 0 |
| `stack.wast` | 0 / 1 | 3 | 0 | 0 / 2 | 0 | 2 (+1 module) | 0 | 0 |
| `left-to-right.wast` | 0 / 0 | 0 | 0 | 0 / 1 | 0 | 95 (+1 module) | 0 | 0 |
| `unwind.wast` | 0 / 1 | 11 | 0 | 0 / 1 | 0 | 38 | 0 | 0 |
| `conversions.wast` | 0 / 1 | 24 | 0 | 0 / 26 | 0 | 569 | 25 | 0 |
| `binary.wast` | 8 / 0 | 0 | 0 | 8 / 12 | 107 | 0 (+12 modules) | 0 | 0 |
| `binary-leb128.wast` | 6 / 0 | 0 | 0 | 6 / 27 | 58 | 0 (+27 modules) | 0 | 0 |
| `custom.wast` | 0 / 0 | 0 | 0 | 0 / 3 | 8 | 0 (+3 modules) | 0 | 0 |
| `names.wast` | 3 / 0 | 474 | 0 | 3 / 1 | 0 | 8 (+1 module) | 0 | 0 |
| `utf8-custom-section-id.wast` | 0 / 0 | 0 | 0 | 0 / 0 | 176 | 0 | 0 | 0 |
| `utf8-import-field.wast` | 0 / 0 | 0 | 0 | 0 / 0 | 176 | 0 | 0 | 0 |
| `utf8-import-module.wast` | 0 / 0 | 0 | 0 | 0 / 0 | 176 | 0 | 0 | 0 |
| `utf8-invalid-encoding.wast` | 0 / 0 | 0 | 0 | 0 / 0 | 176 (text) | 0 | 0 | 0 |
| In all | 39 / 15 | 1524 | 133 | 172 / 455 | 701 + 176 (text) | 1284 (+47 modules) | 393 | 81 |

The assertions and modules not run reach what the model doesn't have:
result-bearing labels, other value types, functions with more than one result,
other sections, such as imports, memory and custom sections, and instructions
such as float operations, `br_table`, `select` and `local.tee`. Seven
assertions of `names.wast` call exports whose names have parentheses, which
`model.mjs` can't read. The modules of the first three `utf8-*` files are
rejected for their custom sections and imports, which the model lacks, whatever
their names; those of `utf8-invalid-encoding.wast` only for their names. The
other commands are text `assert_malformed` modules and `assert_exhaustion`.
`br_if.wast` isn't run, since this `wast2json` can't read
its typed references (`br_if.wast:670:21: error: unexpected token (, expected
).`). Before the validator followed Core's stack-polymorphic typing, the model
rejected the slices of `unreachable.wast`, `unwind.wast` and `return.wast`.

## Official reference interpreter

The pinned reference checkout also runs independently of this model. It builds
without source changes using the persistent Ubuntu 26.04 packages: OCaml 5.4.0,
Dune 3.20.2 and Menhir 20250912, with `libmenhir-ocaml-dev`.
These tools are installed under `/usr/bin`; no temporary extraction or Opam
activation is needed. See [installation and build instructions](./README.md#reference-interpreter).
The interpreter's integer unit test and all 31 suites below were rerun
successfully with this system toolchain,
including their text/binary round trips. The extra `br_if.wast` suite is
accepted by the reference interpreter even though the documented wabt reader
cannot parse it.

From the repository root:

```sh
make -C wasm-model/spec/interpreter
make -C wasm-model/spec/interpreter unittest
cd wasm-model/spec/test/core
python3 run.py --wasm ../../interpreter/wasm \
  i32.wast i64.wast int_exprs.wast int_literals.wast \
  block.wast loop.wast if.wast br.wast br_if.wast return.wast call.wast \
  local_get.wast local_set.wast nop.wast unreachable.wast labels.wast \
  fac.wast forward.wast switch.wast stack.wast left-to-right.wast unwind.wast \
  conversions.wast binary.wast binary-leb128.wast custom.wast names.wast \
  utf8-custom-section-id.wast utf8-import-field.wast utf8-import-module.wast \
  utf8-invalid-encoding.wast
```

The runner writes generated files and logs to the ignored `test/core/_output`
directory by default; use `--out /path/to/results` to select another directory.
The [full upstream Core suite command](./README.md#reference-interpreter) is
also available, but was not part of this 31-suite verification. No JavaScript
engine is invoked by the command above.

The [scalar end-to-end test](../rattle/compiler/backend/wasm/emit/README.md)
has also passed with `WASM_REFERENCE` set to the reference interpreter: it
validates the actual emitted module bytes and checks the same 44 native-derived results,
in addition to wabt, V8 and this model. The executable must be visible inside
Bazel's sandbox; a binary in the host's `/tmp` is hidden by its private `/tmp`.
Use the persistent executable in the checkout, as the linked instructions show.
These are executable comparisons, not additional proof certificates.

## Outside the model

The following official-test features are intentionally outside the model:
floating point, multi-value results and result-bearing control labels,
`call_indirect`, `select`, `br_table`, `local.tee`, imports, tables, memory,
globals, references, custom sections, and binary encoding. The decoder rejects
custom sections, though Core allows them anywhere. Export names are modeled as
byte sequences; the decoder checks that they're UTF-8, and the validator checks
byte range and duplicate names.
