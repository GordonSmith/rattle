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

## Building a Wasm target

Pass `wasm_exports` to `rattle_library` to add a sibling `NAME.wasm` target,
without changing the library's native target or its defaults:

```starlark
rattle_library(
    name = "scalars",
    wasm_exports = ["answer", "increment"],
)
```

Build it with `bazelisk build //PACKAGE:scalars.wasm`. The target makes MIR
from the crate's sources with `listing`, then passes that MIR to `wasm_emit`.
Only the named root functions are exported. The driver is unproved, and this
target does not prove that the Wasm module preserves the source program's
behavior; the remaining refinement-proof gap is recorded in
[WASM_BACKEND_PLAN.md](../../../../../WASM_BACKEND_PLAN.md).

## Tests

`wasm_test` in [defs.bzl](defs.bzl) runs a script with the sources of a crate,
`listing`, `wasm_emit`, a native program, [calls.mjs](calls.mjs),
[model.mjs](model.mjs), `antt` and the
[AnTT Wasm model](../../../../../wasm-model). [tests/scalars](tests/scalars)
uses its `scalars.wasm` target, makes a module of 18 functions, validates it,
checks that it exports just those
functions, in order, and runs 44 calls in two other implementations of Wasm:
wabt's `wasm-interp`, and V8 in Node, through `calls.mjs`. The supported
examples cover arithmetic, signedness, bitwise operations, shifts, branches,
direct calls, loops and nested exits. Each engine's results must match the same
calls in native Rattle, and wabt's must match the script's expected output. Then
`model.mjs` decodes the module into the model's terms and writes a theorem for
each call: that the model validates the module and ends the call with the native
program's result within 3,000,000 steps. It also writes the module's bytes and a
theorem, `emitted-decodes`, that the model's own decoder, `decode-module`, reads
them as those terms. `antt` must check them all; `sum_to 100000` takes about
2.5 million steps. It also checks that u8, u64 and
unit functions, a module containing an unsupported function, and a missing
function fail without writing a module. It needs wabt and `node` on the `PATH`,
so it's `manual`:

```sh
bazelisk test //compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test
```

These are tests, not proofs that the module does what the source does. `antt`
checks the decoding, but not that the bytes in the theorem are those of the
module, which `model.mjs` copies into it; and each theorem says only what the
model does with the module on one call.

`model.mjs --slice` writes only the functions that the calls reach, and skips
each call that reaches what the model doesn't have. Its decoding of the slice
isn't checked; instead, when the whole module isn't the model's, a theorem,
`emitted-does-not-decode`, says that `decode-module` rejects its bytes. Given a
line `undecodable` instead of calls, `model.mjs` writes only the bytes and that
theorem. The model's [official.mjs](../../../../../wasm-model/official.mjs) uses
both for official test modules, which mix in features that the model lacks, and
for malformed ones.
