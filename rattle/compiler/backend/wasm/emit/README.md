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
name. The functions they call directly are compiled too, and not exported.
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
a module of its functions, validates it, and runs each one in wabt's
`wasm-interp`, another implementation of Wasm. The results have to match those
of the same calls in native code, and those written in the script. It also
checks that a function the backend doesn't support, or one that isn't there,
fails. It needs wabt on the `PATH`, so it's `manual`:

```sh
bazelisk test //compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test
```

These are tests, not proofs that the module does what the source does.
