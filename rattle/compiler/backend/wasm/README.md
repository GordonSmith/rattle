# Wasm backend

This package is the beginning of the direct Rattle-to-Wasm backend. It currently
provides binary-writing primitives for module headers, sections, and signed and
unsigned LEB128 values, plus minimal modules with one exported `i32` function.
`compile` supports monomorphic MIR functions with `i32` parameters and locals,
direct copy/constant assignments, wrapping `i32` addition, subtraction, and
multiplication, and an `i32` return. Other MIR is rejected explicitly. This is
not yet the general MIR emitter and no compiler target is exposed.

The encoder is not connected to a compiler-correctness theorem. Its unit tests
check the supported shape and emitted bytes, not semantic preservation for
arbitrary Rattle programs.
