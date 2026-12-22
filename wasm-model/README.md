# Wasm model

This AnTT project defines an executable, checked model for a restricted
integer-only WebAssembly Core profile. `src/Scalar.antt` specifies canonical
`i32`/`i64` values, wrapping integer operations, signed and unsigned
division/remainder traps, comparisons, shifts, rotations, bit counts, narrow
sign extension, integer-width conversions, and canonical boolean encodings.
`src/Machine.antt` provides typed instruction validation and one-step execution,
including locals and the modeled integer opcodes.

`src/Control.antt` models small-step blocks, loops, conditionals, branches,
returns, traps, and direct-call instructions. `src/Module.antt` connects
function signatures and indexes to control validation, validates function
exports, and implements module execution with an explicit call stack. Calls
consume arguments in signature order, initialize declared locals to zero,
restore the caller continuation and result, and allow recursion to continue
stepping without mapping a fuel limit to success or a trap. A `return`, or a
branch to the function's own label, keeps only the function's result values,
as in Core. The module entry
point can be selected by function index or export name.
The bounded `run-execution-steps` helper returns the still-advanced state when
its budget expires. `run-export steps module name arguments` validates a
module, starts the named export and runs it for at most `steps` steps, where
`execution-advanced` decides nothing. It is `unfoldable pub`, so a theorem in
another library can compute a whole run by `refl` with `unfolding run-export`;
the scripts below write such theorems.
Public `ControlRuns` witnesses record finite control traces.
`control-runs-lift-to-module` proves that every non-stuck control trace
executes in the module machine with the same step count, including through
arbitrary structured frames and saved callers. Its non-stuck condition
excludes call instructions, which the module machine dispatches separately.

`src/Control/StructuredTyping.antt` gives a structural typing relation for
stack-neutral prefixes, blocks, loops, conditionals, in-scope branches,
returns and direct calls. It proves exact preservation of continuation
validation in live and unreachable code, and validates functions with
explicit returns or an implicit final result. `src/Module/StructuredTyping.antt`
derives function call signatures and module validity from these witnesses
and valid exports, including mutually recursive calls. This does not prove
that a compiler constructs the typing witnesses, nor establish source
execution correspondence.
The writer additionally derives complete call-signature lists for arbitrary
matching parameter-count and decoded-code lists; body validation is not
assumed by this signature construction.

`src/Binary.antt` adds a deliberately narrow checked byte slice. It round-trips
a canonical module with one nullary `i32` function exported as `answer` and a
constant in the single-byte signed-LEB range `[0, 63]`. It also encodes and
decodes the backend's two-function direct-call shape for the entire one-byte
signed-LEB range: immediates `[0, 63]` represent nonnegative constants and
`[64, 127]` represent `[-64, -1]`. It proves those decoded modules validate and
exported `main` returns the constant in six steps, including the `-64` and `-2`
boundary cases. The value-42 bytes match the backend's exact-byte test.
A checked `compile_module` theorem now proves that the backend emits the same
two-function bytes for every direct-call fixture in this one-byte range: bits
`[0, 63]` map to immediates `[0, 63]`, and u32 bits `4294967168 + byte` map to
immediate `byte` for `byte` in `[64, 127]`. Neither slice is a general Wasm
binary encoder, decoder, or validation theorem.

`src/Decode.antt` is a decoder of the binary format (Core 2, chapter 5) for
the whole profile below. `decode-module` reads a module's bytes as the model's
`WasmModule`, or rejects them as malformed or as a module outside the profile.
It reads LEB128 numbers as Core does, padding included, checks that export
names are UTF-8, and takes the type, function, export and code sections, each
at most once and in that order; it rejects custom sections and all others. It
is `unfoldable pub`, so a theorem in another library can compute a decoding by
`refl` with `unfolding decode-module`. `src/Binary.antt` proves that it reads
the answer and direct-call bytes above, for every constant in their ranges, as
the modules that they encode. Fifteen lemmas prove that its LEB128 readers
read back what the backend's `push_u32` and `push_i32` write: for each width
that their contracts state, the contract's bytes, followed by anything, read as
the number written. Lemmas on sections build on them: for the bytes of each
clause of `write_section`'s contract, the section reads as what its contents
reader reads from exactly the payload. Then `decodes-after-header` and
`decodes-four-sections` decode a module made of the header and the type,
function, export and code sections to the module of what their payloads read
as. The instruction decoder also proves that the backend's one-byte local-get
and local-set encodings and `i32.add` opcode decode correctly, and that two
such gets followed by `i32.add` and a local set decode instruction by
instruction, leaving any suffix for the next decoder step. A separate theorem
decodes the backend's wrapping-i32 assignment-then-return body bytes as those
four instructions, then `local.get 0` and function end.
For constant assignment followed by returning the assigned local, a reusable
theorem composes any signed-i32 immediate byte sequence with the local-set,
local-get, and end decoders, given the signed reader's result. Specialized
theorems cover all five canonical signed-LEB widths and every local index below
128. These are model decoder results; they do not establish that the general
compiler emitter produces such a body.
Structured decoder composition also covers blocks, loops, if/else with either
an explicit or absent else arm, and arbitrary-width branch indices. Nested
composition preserves the enclosing sequence's delimiter and remaining bytes.
`Writer.decodes-written-branch` connects the shared writer's canonical
unsigned-LEB bytes to the branch decoder at every u32 width.
`src/Module.antt` also validates the corresponding one-function module with one
i32 local and proves that its exported `main` returns zero from Wasm's
zero-initialized local. This proves model behavior for that concrete module
term. `src/Writer.antt` proves that the complete bytes in the shared
`backend.ModuleBytes` specification decode to the same module. The compiler's
checked `assignment_return_decodes` clause now connects its output for this
one-function, one-i32-local assignment/return shape to this model fixture.
The bridge also covers two i32 parameters and one result local at index 2.
`Writer.antt` proves decoding of the shared-spec and literal bytes as
`wrapping-add-two-parameters-module`; the backend's checked
`two_parameter_assignment_return_decodes` clause connects its actual output
to that module. `Module.antt` proves validation and six-step execution for
arbitrary inputs, returning their wrapping i32 sum, with explicit signed and
unsigned overflow checks. These remain fixed-shape proofs, not general
MIR-to-Wasm preservation.
The model also validates and executes a two-parameter `i32.sub` module for
arbitrary inputs, including underflow, and `Writer.antt` proves that its
literal module bytes decode to this model module. The backend runtime test
checks those same complete bytes for subtraction assignment followed by
return, but no checked `compile_module` clause yet connects that output to the
subtraction fixture. The model decoder and emitter contracts also cover the
two-parameter `i32.mul` assignment instruction sequence.
`src/Writer.antt` proves `decodes-module-bytes`: the bytes that the
backend's `module_bytes` writes, as the shared spec `backend.ModuleBytes`
states them, decode as the module of its functions, whatever their number,
parameter counts, export names and bodies. It assumes that the counts,
parameter counts, lengths and payload sizes are below 2^32, that the names
are UTF-8, that each body decodes as its code and that every byte is below
256. Function `i` then has type `i`, from its parameter count of i32s to one
i32, with its code's locals and body, and each named function is exported
under its name at its index. `decodes-written-module` restates it for the
writer: if each payload is shorter than 2^32 bytes, so are the count, the
parameter counts and the names, and the module is `written-module` of the
parameter counts, names and codes. From `all-bytes-of-items` to
`module-in-range`, lemmas prove that the bytes are bytes if each payload's are.
The backend's `module_bytes` has a contract, `general`, that the bytes of each
`Ok` that it returns are the spec's, that each payload is shorter than 2^32
bytes, that every byte is below 256, and that the export names are UTF-8 as
`is-utf8` reads them, since Rattle's strings are UTF-8. `compile_module` passes
it on, for some bodies, as many as its definitions, and adds that, if those
bodies decode as codes, `decode-module` reads its bytes as `written-module` of
its definitions' parameter counts and export names and those codes. There is
no general encoder, and no theorem yet that the bodies which `compile_module`
writes decode as code that does what their MIR does.

## Supported profile and limits

The model covers integer-only functions with `i32`/`i64` parameters, locals, and
zero or one scalar result; constants; modeled integer arithmetic, comparisons,
shifts, rotations, bit counts and conversions; untyped `select` on i32 values;
direct calls; no-result blocks,
loops and `if` arms; branches and conditional branches to enclosing labels and
to the function's own label; return; `unreachable`; and function exports.
Exports are represented by byte sequences; the decoder checks that they are
valid UTF-8, and validation checks byte range, unique names, and function
indexes, and assumes that they are.

This is deliberately not full Core 3.0 validation. It excludes floats,
multi-value results and result-bearing control labels, indirect calls, typed
`select` and untyped `select` on non-i32 values,
`br_table`, `local.tee`, imports, memory, tables, globals, references, and
binary encoding. For the instructions it has, the static
control validator follows the algorithm in the appendix of the Core
specification. Code after `unreachable`, `return` or a branch is typed on a
stack-polymorphic stack, so popping below the values pushed since then gives any
type. A block, loop or `if` can be entered above other values, which its body
can't pop. `return`, and a branch to the function's own label, may leave other
values below the result. A conditional branch to the function's label pops and
pushes back the result. Branch depths count enclosing labels outward from the
innermost one, and every label has its declared `[] → []` type, even when its
body never falls through. Dead code tracks only the types pushed since it became
dead, and a dead basic instruction is tried on them with up to two values of
unknown type below, or three i32 values for `select`. These verdicts are checked
by theorems and by official test
files, not proved equal to Core's. See [`TESTS.md`](./TESTS.md) for checked
cases, official test runs, and explicitly unsupported cases.

The nested `spec` submodule is pinned to WebAssembly/spec commit
`9d36019973201a19f9c9ebb0f10828b2fe2374aa` (`wg-3.0`). Its OCaml reference
interpreter builds and runs with the persistent Ubuntu toolchain described
[below](#reference-interpreter). Its integer unit tests and 31 official suites,
including text/binary round trips, pass independently of this model.
Separately, [`official.mjs`](./official.mjs) runs the assertions of official
`.wast` files in this model, as described in [`TESTS.md`](./TESTS.md). The
specification repository's `document/` tree uses the W3C
Software and Document License, and its `interpreter/` and `test/` trees use
Apache-2.0; this model copies none of those sources. A narrow `compile_module`
theorem proves the backend emits the shared two-function direct-call bytes for
every constant in the one-byte signed-LEB range `[-64, 63]`, matching the
model's direct-call byte slice. This covers one fixed module shape and does not
establish general MIR-to-Wasm preservation. `Writer.antt` proves the generic
`bodies-decode` premise and `decode-module` correspondence for negative
immediates `[64, 127]`, complementing the existing nonnegative `[0, 63]` proof.
These fixture codes are expected codes; this does not establish that arbitrary
MIR bodies preserve their behavior.

Build AnTT from the repository root with `cd antt && cargo build --release -p antt`.
Then, from `wasm-model`, set `ANTT_HOME` to the absolute path of the repository's
`antt` directory and run:

```sh
ANTT_HOME=/path/to/rattle/antt /path/to/rattle/antt/target/release/antt check src --no-cache
```

In the Rattle workspace, `//compiler/backend/wasm/model` checks the same
sources through a link to `src`, and its `model_test` passes if they check.
`//compiler/backend/wasm/shared-model` holds the definitions that the model and
the backend's proofs both name. The backend's `wasm_test` rule also checks a
theorem for each call of an emitted module in this model, and one that the
model's decoder reads the module's bytes as the module of those theorems; see
the [`emit` README](../rattle/compiler/backend/wasm/emit/README.md).

## Reference interpreter

Use OCaml 4.14+ (the pinned package metadata's minimum, despite the upstream
README saying 4.12+), Dune 2.9+, Menhir 20220210+, Make and Python 3.
On Ubuntu 26.04 / WSL, install the distribution packages:

```sh
sudo apt-get update
sudo apt-get install ocaml ocaml-dune menhir libmenhir-ocaml-dev make python3
```

The development environment has OCaml 5.4.0, Dune 3.20.2 and Menhir 20250912
installed system-wide under `/usr/bin`. No Opam switch, temporary package
extraction or shell activation is needed. Menhir's development package provides
its OCaml libraries. The optional JavaScript-library build needs additional
`js_of_ocaml` packages; those are not installed or needed for these tests.

From the repository root, build the pinned checkout and run its unit tests:

```sh
make -C wasm-model/spec/interpreter
make -C wasm-model/spec/interpreter unittest
```

The executable is `wasm-model/spec/interpreter/wasm` (also available as
`wasm-model/spec/interpreter/_build/default/wasm.exe`). Build outputs are
ignored by the reference checkout; its sources and pin are unchanged.
See [the verified 31-suite command](./TESTS.md#official-reference-interpreter)
for the focused run. To run the full upstream Core suite instead:

```sh
make -C wasm-model/spec/interpreter test
```

The full-suite command is available for future runs; the verification recorded
here covers the integer unit tests and the 31 listed suites, not all Core tests.
The [scalar end-to-end test](../rattle/compiler/backend/wasm/emit/README.md)
can also use this executable via `WASM_REFERENCE`. Reference-interpreter tests
are executable comparisons, not proofs of this model or of compiler correctness.
