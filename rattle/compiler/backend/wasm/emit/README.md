# Wasm from Rattle source

`wasm_emit` compiles functions of a crate to one Wasm module, using the
[Wasm backend](..). It reads the MIR that `listing mir` makes of the sources,
and writes the module:

```sh
bazelisk build //compiler/cli/listing //compiler/backend/wasm/emit:wasm_emit
bootstrap/recheck/mir.sh bazel-bin/compiler/cli/listing/listing CRATE_DIR > crate.mir
bazel-bin/compiler/backend/wasm/emit/wasm_emit CRATE NAME.. < crate.mir > crate.wasm
```

Each `NAME` is a function at the root of `CRATE`, and is exported under that
name. The functions they call, directly or transitively, are compiled too, and
not exported.
If the backend can't compile any of them, `wasm_emit` writes no module and
fails, with each function's error.

It reads MIR made by `listing`, not the `.rtm` files of a build. Both are built
from this checkout, so they agree on the format of MIR, while the `.rtm` files
are made by `build/rattle`, which may be older.

The MIR of each function ends in locals that report panics, which aren't
`i32`, `u32` or `bool`. `wasm_emit` gives the backend each function's locals up
to the first of another type. That can't change what the module does, since the
backend checks each use of a local against the locals it has, and refuses the
function if one isn't there.

`wasm_emit` isn't proved, while the backend it calls is.

## Tests

`wasm_test` in [defs.bzl](defs.bzl) runs a script with the sources of a crate,
`listing`, `wasm_emit` and a native program. [tests/scalars](tests/scalars) makes
a module of 18 functions, validates it, and runs 40 calls in wabt's
`wasm-interp`, another implementation of Wasm. The supported examples cover
arithmetic, signedness, bitwise operations, shifts, branches, direct calls,
loops and nested exits. Each result must match both the same call in native
Rattle and the script's expected output. It also checks that u8, u64 and unit
functions, a module containing an unsupported function, and a missing function
fail without writing a module. It needs wabt on the `PATH`, so it's `manual`:

```sh
bazelisk test //compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test
```

These are tests, not proofs that the module does what the source does.
