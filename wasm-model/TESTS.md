# Model coverage

The AnTT declarations in `src/` are the executable checks for this model.
They are hand-written semantic cases informed by the pinned official test
suite; they are not generated from or run by the `.wast` harness.

The Rattle backend has separate tests in
[`rattle/compiler/backend/wasm`](../rattle/compiler/backend/wasm/README.md).
They cover its current `i32`/`u32`/`bool` emitter slice and are not model checks
or a proof that emitted code preserves MIR semantics.

| Model area | Checked cases | Official Core test references |
|---|---|---|
| Integer values and operations | `src/Scalar.antt`: wrapping arithmetic, signed and unsigned division/remainder and traps, comparisons, shifts, rotations, leading/trailing zero counts, population counts, narrowing and sign extension | [`i32.wast`](./spec/test/core/i32.wast), [`i64.wast`](./spec/test/core/i64.wast) |
| Typed instructions and locals | `src/Machine.antt`: operand types, local indexing, integer op typing, conversions, and dispatch to scalar semantics | [`i32.wast`](./spec/test/core/i32.wast), [`i64.wast`](./spec/test/core/i64.wast), [`func.wast`](./spec/test/core/func.wast) |
| Structured control | `src/Control.antt`: block exits, loop restarts, if-arm choice, conditional branches, returns, traps, invalid stack use, and rejected unsupported branch depths | [`block.wast`](./spec/test/core/block.wast), [`loop.wast`](./spec/test/core/loop.wast), [`if.wast`](./spec/test/core/if.wast), [`br.wast`](./spec/test/core/br.wast), [`br_if.wast`](./spec/test/core/br_if.wast), [`return.wast`](./spec/test/core/return.wast), [`unreachable.wast`](./spec/test/core/unreachable.wast) |
| Functions and modules | `src/Module.antt`: signature and function-index resolution, argument order/types, locals initialization, caller restoration, recursion steps, export lookup/uniqueness/targets, and invalid modules | [`call.wast`](./spec/test/core/call.wast), [`func.wast`](./spec/test/core/func.wast), [`type.wast`](./spec/test/core/type.wast) |
| Canonical binary slice | `src/Binary.antt`: answer-module round trips for constants 0–63; direct-call round trips for every one-byte signed-LEB immediate, including `i32 -64`, `i32 -2`, and `i32 -1`; rejection of out-of-range immediates and trailing bytes; validation and six-step execution of decoded `main` | No `.wast` suite coverage; value-42 direct-call bytes match the focused Rattle backend byte test; the backend's checked `compile_module` theorem emits these shared bytes for every one-byte immediate |

This is representative coverage, not a pass over every assertion in those
files. The official reference interpreter and full `.wast` harness have not
been run as part of this model check.

The following official-test features are intentionally outside the model:
floating point, multi-value results and result-bearing control labels,
`call_indirect`, `select`, `br_table`, imports, tables, memory, globals,
references, and general binary decoding/validation. The `Binary.antt` slice is
limited to two canonical fixtures and does not validate arbitrary bytes.
Static validation also rejects
some valid Core control sequences: structured labels must enter with an empty
stack, have no results, and currently accept only depth-zero branches;
instructions after a terminal instruction are rejected rather than handled
with Core's stack-polymorphic typing rule. Export names are modeled as byte
sequences; the validator checks byte range and duplicate names but assumes
valid UTF-8.
