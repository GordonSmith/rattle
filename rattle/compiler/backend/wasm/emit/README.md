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

The thin `wasm_emit` IO wrapper remains unproved. Function selection,
transitive direct-callee discovery and MIR adaptation live in the
proof-checked [adapter](adapter), shared with the main compiler. The adapter
and backend have `never_panics` guarantees and allocation-only effect
allowances; these do not assert behavioral preservation.

## Main compiler

The source-built main compiler also accepts the same whole-program MIR:

```sh
bazelisk build //compiler/cli/rattle
bazel-bin/compiler/cli/rattle/rattle wasm crate.mir \
  --crate-name CRATE --wasm-export answer --wasm-export increment \
  --output crate.wasm --unproved
```

`--wasm-export` is repeatable and only accepted by `wasm`. Exactly one MIR file
and at least one export are required. Duplicate or missing exports and any
unsupported reachable function fail without emitting a module. Like other
main compiler steps, it removes an old output after argument validation;
argument errors leave that file untouched. This step
requires `--unproved`, because a general source-preservation verdict is not yet
available. It does not repurpose the native `build`, `object` or `verdict`
steps, and rejects native optimization, processor and runtime-layout options.
Use `listing mir` as above, not a per-crate `.rtm` file. The IO step has an
explicit read/write syscall allowance and is checked under the main compiler's
existing panic/effect gate.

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
unit functions, a module containing an unsupported function, and missing or
duplicate exports fail without writing a module. The scalar test also compares
the main CLI's bytes with the Bazel-produced module and checks CLI argument
rejections, malformed MIR, and the existing CLI output-cleanup behavior.
It needs wabt and `node` on the `PATH`,
so it's `manual`:

```sh
bazelisk test //compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test
```

To additionally validate the actual emitted bytes and all 44 native-derived
assertions with the pinned official interpreter, follow the
[toolchain setup](../../../../../wasm-model/README.md#reference-interpreter).
OCaml, Dune and Menhir are installed persistently in the development environment;
no Opam activation or temporary extraction is needed. From the `rattle/` Bazel
workspace, build the reference [interpreter](../../../../../wasm-model/spec/interpreter)
and run:

```sh
make -C ../wasm-model/spec/interpreter
bazelisk test //compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test \
  --test_env=WASM_REFERENCE="$(realpath ../wasm-model/spec/interpreter/wasm)" \
  --nocache_test_results
```

Keep the executable in the checkout, not the host's `/tmp`, which Bazel's
private `/tmp` hides. The
[reference suite instructions](../../../../../wasm-model/TESTS.md#official-reference-interpreter)
also cover the integer unit tests and 31 official suites.

Without this setting the test explicitly reports that reference-interpreter
execution is not configured; wabt, V8 and AnTT remain mandatory.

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
