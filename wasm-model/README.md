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
stepping without mapping a fuel limit to success or a trap. The module entry
point can be selected by function index or export name.
The bounded `run-execution-steps` helper returns the still-advanced state when
its budget expires.

`src/Binary.antt` adds a deliberately narrow checked byte slice. It round-trips
a canonical module with one nullary `i32` function exported as `answer` and a
constant in the single-byte signed-LEB range `[0, 63]`. It also encodes and
decodes the backend's two-function direct-call shape with constants in that
range. The model separately round-trips its one-byte signed-LEB encoding of
`-1`, and proves the decoded modules validate and exported `main` returns the
constant in six steps. The value-42 bytes match the backend's exact-byte test.
A checked `compile_module` theorem now proves that the backend emits the same
two-function bytes for the `-1` direct-call fixture, which the model validates
and executes. Neither slice is a general Wasm binary encoder, decoder, or
validation theorem.

## Supported profile and limits

The model covers integer-only functions with `i32`/`i64` parameters, locals,
and zero or one scalar result; constants; modeled integer arithmetic,
comparisons, shifts, rotations, bit counts and conversions; direct calls;
no-result blocks, loops and `if` arms; depth-zero static branches; return;
`unreachable`; and function exports. Exports are represented by byte sequences;
validation checks byte range, unique names, and function indexes, and assumes
the names are valid UTF-8.

This is deliberately not full Core 3.0 validation. It excludes floats,
multi-value results and result-bearing control labels, indirect calls,
`select`, `br_table`, imports, memory, tables, globals, references, and general
binary decoding/encoding. The static control validator is conservative: labels
must enter with an empty stack and have no results, only depth-zero branches are
accepted, and terminal instructions must end their sequence. The interpreter
can execute outer-depth branches, but the validator rejects them. See
[`TESTS.md`](./TESTS.md) for checked cases, official test references, and
explicitly unsupported cases.

The nested `spec` submodule is pinned to WebAssembly/spec commit
`9d36019973201a19f9c9ebb0f10828b2fe2374aa` (`wg-3.0`). The official reference
interpreter and its complete `.wast` harness have not been run; the tests here
are checked AnTT cases informed by selected official test files, not a complete
suite pass. The specification repository's `document/` tree uses the W3C
Software and Document License, and its `interpreter/` and `test/` trees use
Apache-2.0; this model copies none of those sources. A narrow `compile_module` theorem proves the backend emits the shared two-function
direct-call bytes for constants in `[0, 63]` and for the one-byte signed-LEB
`-1` case; the model separately proves the corresponding fixtures validate
and execute. This does not establish general MIR-to-Wasm preservation.

Build AnTT from the repository root with `cd antt && cargo build --release -p antt`.
Then, from `wasm-model`, set `ANTT_HOME` to the absolute path of the repository's
`antt` directory and run:

```sh
ANTT_HOME=/path/to/rattle/antt /path/to/rattle/antt/target/release/antt check src --no-cache
```
