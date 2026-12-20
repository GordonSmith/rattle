# Wasm backend

This package is the beginning of the direct Rattle-to-Wasm backend. It currently
provides binary-writing primitives for module headers, sections, and signed and
unsigned LEB128 values, plus minimal modules with one exported `i32` function.
`compile_module` supports monomorphic MIR functions whose parameters, locals, and
result are `i32`, `u32`, or `bool` (all use Wasm `i32` values). It supports
direct copy/constant assignments; strict or wrapping add/subtract/multiply
(a strict result out of range is undefined behaviour in MIR, which proved code
rules out, so it lowers like wrapping); strict or wrapping division/remainder; bitwise AND/OR/XOR and shifts; and signed or
unsigned comparisons. It also supports `i32` negation and integer/boolean logical NOT; exact and
truncating full-width integer casts; saturating `i32` to `u32` and `u32` to
`i32` casts; and assignment-only `if`/`else` and block bodies. Switches are
lowered for `i32`, `u32`, and `bool` operands, with multiple keys per arm and a
default body; keys must fit in `u32` (and boolean keys must be 0 or 1). Switch
arms, like conditional and block bodies, may contain assignments, returns, and
nested conditionals, switches, blocks, and well-scoped exits. Blocks and loops
lower to Wasm structured control, and exit depths account for nested
conditional and switch arms; an exit without a matching enclosing block or
loop is rejected. The function body must still end in a return. Signed wrapping division avoids
Wasm's `MIN / -1` trap while returning the wrapped result. Boolean parameters
are normalized at entry, and noncanonical boolean constants are rejected.
Direct calls are supported within the supplied module; missing functions,
generic calls, method calls, indirect calls, and C calls are rejected explicitly.
Saturating arithmetic is rejected. A function may list generic terms, as core's
methods do, since only types, generic arguments and witnesses can use them, and
those are all rejected.
The backend is proof-checked as a Rattle library during its Bazel build. Its
runtime test module is intentionally excluded from that theorem check and is
run separately by `wasm_run`; the tests are not proof certificates. The
writer's model is its exact byte list, with checked contracts for the module
header, byte and slice appends, and finishing the writer. Successful section
writes with payloads under 128 bytes also prove the emitted section bytes,
including the one-byte unsigned-LEB length; successful writes through
`u32::MAX` prove exact bytes with one- through five-byte section lengths.
`push_u32` proves the one-byte case and each remaining unsigned LEB width:
`[128, 16383]` emits `[value % 128 + 128, value / 128]`;
`[16384, 2097151]` emits
`[value % 128 + 128, value / 128 % 128 + 128, value / 16384]`;
`[2097152, 268435455]` emits four bytes, and
`[268435456, 4294967295]` emits five bytes, including `u32::MAX`. The common
first byte is `value % 128 + 128`; following nonfinal bytes are the
corresponding 7-bit groups with the continuation bit set. 128 encodes as
`[128, 1]`.
`push_i32` proves signed-LEB encoding across the full i32 range, using one
through five bytes over `[-64, 63]`, `[-8192, -65] ∪ [64, 8191]`,
`[-1048576, -8193] ∪ [8192, 1048575]`,
`[-134217728, -1048577] ∪ [1048576, 134217727]`, and
`[-2147483648, -134217729] ∪ [134217728, 2147483647]`. Checked contracts
connect each range through i32 constant and operand emission. The uncached
runtime test covers all signed-LEB width transitions and both i32 extrema.
Operand copies also have a checked byte contract when their local index is below
128. Direct-call instruction emission has a checked byte contract for function
and local indices below 128. `emit_function_body` proves success and exact
bytes for single i32 constant returns in `[0, 63]` and throughout the
one-byte negative signed-LEB range (u32 bits `[4294967232, 4294967296)`), as
well as a direct-call case: a nullary call to function index zero, assigned
to the sole i32 local and returned.
Signed-LEB byte correctness is proved for every i32 value, but this remains a
serialization/emission result rather than a general MIR-to-Wasm preservation
theorem. Section lengths above `u32::MAX` are outside the current
section-length contract.
`module_bytes` proves exact bytes for two nullary i32 definitions, the second
exported as `main`, including the existing `[0, 63]` fixture and a first body
containing the signed-LEB encoding of `-1`; its serialization contract also
handles any one-byte negative immediate from `0x40` through `0x7f`.
`validate_function` proves the counts for any successful layout, plus exact
layouts for a nullary i32 function and a function with one i32 local.
`validate_definitions` proves the
two-definition case with distinct IDs, where the first is unexported and the
second exported.
Checked success contracts also cover first-definition lookup, i32 local
lookup, local-copy operand emission, direct-call emission, and the narrow
direct-call body. A focused `compile_module` theorem now proves both loop
transitions, relating zipped iterator elements to definitions and layouts,
proving successful body emission, and composing the results into `module_bytes`.
Its exact byte guarantee is intentionally narrow: two nullary i32 definitions,
the first unexported and returning a one-byte signed-LEB constant (`[-64, 63]`),
the second exported
as `main` with one i32 local that calls the first and returns it. The direct-call
byte tests check constants throughout `[0, 63]` and every signed i32 value
from `-64` through `-1` in its `u32` bit representation. The canonical byte
layout is shared as one AnTT definition with the standalone model. A separate
checked `compile_module` clause proves the same fixture for every one-byte
negative constant: when the first body returns the u32 bits
`4294967168 + byte` for `byte` in `[64, 127]` (that is, `-64` through `-1`),
the module result equals the shared direct-call bytes with immediate `byte`.
The `i32 -1` clause (`byte = 127`) is kept as a named special case. The model
separately proves that the full one-byte signed-LEB range decodes to valid
modules and executes, so every compiler output in this one-byte fixture shape
now has a checked module-level correspondence with the model.
The uncached `wasm_run` test also checks compiler output at runtime. These are
fixture-level connections, not general MIR-to-Wasm preservation or module
validity proofs.

The backend is not a target of the main `rattle` compiler yet. [`emit`](emit)
has a separate program, `wasm_emit`, that compiles functions from the MIR of
real Rattle source, and a `wasm_test` rule that runs its output in wabt's
`wasm-interp` and compares it with native code.

The encoder is not connected to a compiler-correctness theorem. Backend and
model tests check supported shapes, bytes, and abstract Wasm execution; they do
not prove MIR-to-bytes semantic preservation.
