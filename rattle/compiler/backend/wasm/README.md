# Wasm backend

This package is the beginning of the direct Rattle-to-Wasm backend. It currently
provides binary-writing primitives for module headers, sections, and signed and
unsigned LEB128 values, plus minimal modules with one exported `i32` function.
`compile_module` supports monomorphic MIR functions whose parameters, locals, and
result are `i32`, `u32`, or `bool` (all use Wasm `i32` values). It supports
direct copy/constant assignments; wrapping add/subtract/multiply; strict or
wrapping division/remainder; bitwise AND/OR/XOR and shifts; and signed or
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
The backend is proof-checked as a Rattle library during its Bazel build. Its
runtime test module is intentionally excluded from that theorem check and is
run separately by `wasm_run`; the tests are not proof certificates. The
writer's model is its exact byte list, with checked contracts for the module
header, byte and slice appends, and finishing the writer. Successful section
writes with payloads under 128 bytes also prove the emitted section bytes,
including the one-byte unsigned-LEB length; `push_u32` proves its one-byte
case. `push_i32` proves the nonnegative signed-LEB case `[0, 63]`, and checked
contracts carry that range through i32 constant and operand emission. Operand
copies also have a checked byte contract when their local index is below 128.
Direct-call instruction emission has a checked byte contract for function and
local indices below 128. General integer LEB paths and complete module
serialization are not yet connected to this model.
The direct-call byte test compiles constants throughout the one-byte signed-LEB
range `[0, 63]` and checks the full module bytes. Its canonical byte layout is
shared as one AnTT definition with the standalone model, but the backend has no
theorem that `compile_module` produces that layout. The backend is not yet
exposed as a compiler target.

The encoder is not connected to a compiler-correctness theorem. Backend and
model tests check supported shapes, bytes, and abstract Wasm execution; they do
not prove MIR-to-bytes semantic preservation.
