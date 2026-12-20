# Verified scalar WebAssembly backend for Rattle

## TODO summary (ordered)

Status is for the current checkout. “Done” means the scoped local milestone is
implemented, not that the full compiler-correctness goal is proved.

1. **Done — backend and proof gate.** The experimental scalar MIR emitter
   supports its documented subset, including direct calls and structured
   control. The `wasm_run` runtime target passes; it remains separate from the
   theorem check.
2. **Done — executable model and narrow byte slice.** The AnTT model covers
   integer operations, control, modules and direct-call execution. Its checked
   byte codecs cover two canonical module shapes; the fixed direct-call shape
   decodes, validates and executes for the full one-byte signed-LEB range
   (`-64` through `63`). The spec reference is pinned to `wg-3.0`; a no-cache
   check admits all 347 model declarations with no holes. Its full `.wast`
   harness has not been run:
   the interpreter README requires OCaml 4.12+, dune and Menhir, while this
   environment has no `ocaml` or `dune` executable and no built interpreter.
3. **In progress — connect compiler output to the model.** The backend now
   models the writer as its emitted byte list and proves contracts for module
   headers, byte/slice appends, and finishing the writer. Successful section
   writes with payloads under 128 bytes now have a checked byte-sequence
   contract, covering the one-byte unsigned-LEB length path; successful section
   writes through `u32::MAX` have checked exact-byte contracts with one- through
   five-byte lengths. `push_u32` proves its one-byte case, the two-byte range
   `[128, 16383]` with bytes `[value % 128 + 128, value / 128]`, and the
   three-byte range `[16384, 2097151]` with bytes
   `[value % 128 + 128, value / 128 % 128 + 128, value / 16384]`; 128 encodes
   as `[128, 1]`. Four- and five-byte `push_u32` cases and the corresponding
   section contracts are also proved; the five-byte case includes
   `u32::MAX`. `push_i32` now proves signed-LEB encoding across the full i32
   range, from one through five bytes. Its ranges are `[-64, 63]`,
   `[-8192, -65] ∪ [64, 8191]`,
   `[-1048576, -8193] ∪ [8192, 1048575]`,
   `[-134217728, -1048577] ∪ [1048576, 134217727]`, and
   `[-2147483648, -134217729] ∪ [134217728, 2147483647]`. Checked contracts
   connect all these ranges through i32 constant and operand emission, and
   connect local-copy operands when the local index is below 128. Runtime
   boundary tests cover each signed-LEB width transition and both i32 extrema.
   Direct-call
   instruction emission now has a checked byte
   contract for function and local indices below 128. The canonical
   direct-call byte layout is one shared AnTT definition imported by both the
   backend proof package and the standalone model. `Body.next` now exposes its
   concrete `ReadsNext` parser relation alongside the semantic
   `TakesStatement` relation, preserving distinctions such as `Constant`
   versus `WideConstant` that `body_of` merges. `emit_function_body` has
   checked success cases for a single i32 constant return and a direct-call
   plus local-copy return. The constant case has no parameters or extra locals,
   and an i32 constant in `[0, 63]` emits the local-declaration count,
   `i32.const`, and `end` bytes. The private indexed lookup now proves that a returned
   position is in bounds and names a definition with the requested ID.
   `emit_call` also proves that an empty-operand call emits the direct-call
   bytes, preserves the writer, and emits the requested function identity;
   the index-zero case is established separately. `emit_function_body` also
   has a checked direct-call-plus-local-copy-return case: one nullary i32 call
   at function index zero, assigned to the sole i32 local and returned, emits
   the exact body bytes. The loop invariant's direct-call branch is selected
   explicitly, with a concrete parser read and determinism proof for the
   remaining return. `validate_definitions` proves acceptance of two
   definitions with distinct IDs, where the first is unexported and the second
   has an export name. `validate_function` proves that any successful layout
   reports the actual parameter and variable counts and their sum.
   The proof-gated `//compiler/backend/wasm:wasm` build,
   including typing and the package test theorem, passes; the uncached
   `//compiler/backend/wasm:wasm_run` test passes separately. These remain
   local facts: no theorem yet relates general `compile_module` output to the
   shared Wasm execution model for general compiler output.
   A narrow `module_bytes` direct-call contract is now checked for exactly two
   nullary i32 definitions, with the second exported as `main`, the specified
   layouts and bodies, and a first-body constant in `[0, 63]`. Its type,
   function, export and code sections compose into the specified module bytes.
   The required type, index, export-count, export and body loop invariants are
   proved, including the section-write error paths. `Writer::write_section`
   now also proves that payloads shorter than 128 bytes return success, in
   addition to its successful-write byte contract, and proves exact section
   bytes for payload lengths from 128 through `u32::MAX`. Focused
   `wasm.dev -- --only impl-Writer-push_u32` and
   `wasm.dev -- --only impl-Writer-write_section` checks, the proof-gated
   `//compiler/backend/wasm:wasm` build and uncached
   `//compiler/backend/wasm:wasm_run` test pass, including section-length
   runtime cases at 16,384, 2,097,151, and 2,097,152 bytes, plus a `u32::MAX`
   unsigned-LEB case. This remains a narrow
   serialization case, not a general MIR-to-Wasm preservation result.
   `validate_function` now proves exact layouts for the nullary-i32 and
   one-i32-local shapes, and checked success contracts cover local lookup,
   first-definition lookup, local-copy operand emission, direct-call emission,
   and the narrow direct-call function body. Focused `wasm.dev` trials for
   those helpers pass. A narrow `compile_module` theorem now proves both loop
   transitions, including the correspondence between zipped iterator elements
   and definitions/layouts, successful body emission, and final composition
   into `module_bytes`. For exactly two nullary i32 definitions, the first
   unexported and returning a constant in `[0, 63]`, and the second exported as
   `main` with one i32 local that calls the first and returns that local, the
   theorem proves the exact module bytes. This remains a single fixture shape,
   not a general MIR-to-Wasm preservation theorem. Signed-LEB encoding is now
   proved through all five widths for every i32 value, including exact
   byte-sequence contracts through `emit_i32_constant` and `emit_operand`.
   Section lengths above `u32::MAX` remain outside the Wasm section-length
   contract. The standalone model now also decodes, validates and executes the
   shared two-function direct-call byte shape with the one-byte signed-LEB
   immediate `0x7f` (`i32 -1`). A checked `compile_module` clause now carries
   that exact input through both definition loops and proves
   `direct_call_bytes 127`; the
   original `[0, 63]` clause remains intact. Its tagged loop-invariant cases
   distinguish the two first-function bodies, and the proof eliminations keep
   both guarantees. Together with the model's validation and execution proof
   for the shared `-1` bytes, this links this compiler fixture to the model.
   The proof-gated package build, uncached runtime test, and no-cache model
   check pass. The model's fixed direct-call decoder now covers every one-byte
   signed-LEB immediate (`0` through `127`), including `-64` through `-1`, with
   parametric validation/execution proofs and checked `-64`/`-2` cases. The
   uncached backend test also checks exact output for all 64 negative
   one-byte constants, but that is runtime evidence, not a contract.
   `emit_function_body` now has a checked byte contract across the same
   negative range, and `module_bytes` proves the fixed module serialization for
   any one-byte negative immediate. A checked `compile_module` clause
   (`direct_call_one_byte_negative`) now carries that range through both
   definition loops: for `byte` in `[64, 127]`, a first body returning u32 bits
   `4294967168 + byte` yields `Ok (direct_call_bytes byte)`. Both loop
   invariants take an explicit `byte` and record
   `64 ≤ byte × byte < 128 × bits ≡ 4294967168 + byte` in their negative
   disjunct, so the stored first body is `[0, 0x41, byte, 0x0B]`; the lemma
   `one-byte-negative-immediate` proves
   `modulo (signed (natural 32) (4294967168 + byte)) 128 ≡ byte`. The `[0, 63]`
   and `-1` clauses remain intact. A deliberate mutation of the new clause's
   result (`byte + 1`) is rejected by the proof-gated build. Thus every
   compiler output of this fixed direct-call shape across the one-byte
   signed-LEB range `[-64, 63]` is now linked to the model's validation and
   execution proofs through the shared `direct-call-bytes` definition. This
   remains a fixed direct-call fixture, not general MIR-to-Wasm behavioral
   preservation or a general module validity theorem.
4. **Then — complete the scoped preservation proof.** Prove MIR-to-Wasm
   behavioral preservation, generated-module validity, and byte-to-model
   correspondence, documenting trusted assumptions and resource limits. The
   fixed direct-call fixtures now compose exact `compile_module` bytes with
   the model's validation and execution proofs, but this is not a general
   simulation. `rattle/compiler/mir/specs/Bodies.antt` maps MIR bodies and
   statements to `RattleLanguage.Syntax`; `rattle/logic/semantics/denotation/src/Denotation.antt`
   gives that syntax a computation-tree denotation. The Wasm model instead
   defines and executes its own instruction and control-state semantics, and
   `wasm-model/src/Binary.antt` decodes only fixed answer/direct-call module
   shapes. Its direct-call slice covers the full one-byte signed-LEB range,
   while its answer slice remains `[0, 63]`; the compiler-output theorem now
   matches the full direct-call slice. A proved refinement relation across those
   representations, plus broader byte decoder/encoder correspondence for the
   supported subset, remains necessary before claiming broader preservation or
   generated module validity.
5. **Then — integrate a compiler target.** Add CLI and Bazel target selection,
   route builds to Wasm emission, and preserve native defaults. A previous CLI
   attempt was removed after effect and panic proof obligations failed; do not
   restore it by weakening the proof gate.
   Partly done: `rattle/compiler/backend/wasm/emit` adds a standalone
   `wasm_emit` program (`wasm_emit CRATE NAME.. < MIR > WASM`) and a `wasm_test`
   Bazel rule. It reads the `MirFile` that the source-built `listing mir` makes,
   because the `.rtm` files from the prebuilt `build/rattle` carry an older
   `SOURCE_HASH` that the source-built reader rejects ("written by another
   version of the compiler"). It exports the named root functions, adds their
   direct callees unexported, and passes each function's locals up to the first
   non-`i32`/`u32`/`bool` local (the trailing panic-report locals); the backend
   bounds-checks every local use, so trimming can't change behaviour. Backend
   changes found on real MIR: non-empty generic terms (core's methods) are
   accepted, since all their uses are rejected; strict add/sub/mul lower like
   wrapping, since an out-of-range strict result is MIR undefined behaviour that
   proved code rules out. Saturating arithmetic stays rejected. **Blocked:** main
   CLI and `rattle_library` target selection need a rebuilt
   `//compiler/cli/rattle:rattle` (whole-program proof, `proof_megabytes = 21500`,
   hours) that replaces `build/rattle` and invalidates every cache. The earlier
   attempt failed on effect and panic obligations. `wasm_emit` itself is
   `proved = False`, like other drivers.
6. **Then — verify end to end.** The targeted native runtime tests
   `//compiler/backend/runtime/tests:runtime_example_run` and
   `//compiler/backend/runtime/tests:linked_test`, plus
   `//compiler/backend/codegen/optimizing/x86/assemble:x64_assemble_test`,
   passed uncached in the latest run. The recorded
   `//examples/math:libarith.so` target is not present in this checkout: Bazel
   cannot resolve `examples/math` as a package, and repository search finds no
   `libarith` or `math_core` target/source references. Thus the earlier
   `math_core` proof-goal note cannot be reproduced here; this is a target /
   checkout mismatch, not a verified proof failure. The full native/JNI
   regression remains pending until the intended target is available.
   Real Rattle source now runs in an independent engine:
   `//compiler/backend/wasm/emit/tests/scalars:scalars_wasm_test` (manual; needs
   wabt) proves the `scalars` crate, makes its MIR with `listing mir`, emits one
   module exporting 18 functions (constant, wrapping add through core's
   `i32::wrapping_add`, a direct call, if/else, match → switch, bool `%`, strict
   `+` under `requires`, a `while` loop, signed `/` and `%`, `wrapping_shl`,
   `cast_unsigned`, `wrapping_neg`, unsigned division and comparison, bitwise
   operations, signed right shift, and a labeled exit from a nested loop),
   validates it with `wasm-validate`, runs 40 calls with `wasm-interp`, including
   i32 extrema, `MIN / 2`, negative remainders, shift counts above 31, and
   nested-loop exit paths, and diffs them against both a native Rattle program
   making the same calls and hand-written results. It also checks that `widen`
   (a `u64` result), `narrow` (u8 parameters/results), `unit` (a unit result), a
   module containing an unsupported function, and a missing function are
   refused with no module. A changed expected value and a changed native call
   each made the test fail. The `.wast` reference-interpreter harness is still
   blocked on OCaml, dune and Menhir.
   Compile a real Rattle source program through the target, execute its output
   in an independent Wasm engine, run the relevant reference tests and native
   regressions, and verify unsupported cases fail explicitly.
7. **Release work — publish reproducible pins.** Publish fork commits and
   update parent submodule pins only after the implementation and validation
   workflow is reproducible.

## Problem and agreed approach

Rattle currently emits x86-64 Linux executables. Adding WIT bindings cannot supply a
WebAssembly compiler backend. Implement a direct MIR-to-Wasm backend inside
GordonSmith/rattle, together with an AnTT execution model and incremental
correctness proofs. Keep rattle-bindgen responsible for build orchestration and,
in a subsequent phase, WIT adapters.

Target the WebAssembly Core 3.0 specification, initially emitting only an
integer/boolean subset. This is not a promise to support every Core 3.0 feature.
Preserve the existing x86 backend and native Java/JNI workflow.

Confirmed decisions:

- Scalar integer/boolean arithmetic, direct calls and structured control flow first.
- Floating point, linear-memory operations and WIT exports are deferred.
- Reject unsupported reachable MIR at compilation; never silently use another backend.
- Develop the model in AnTT; do not copy GPL-licensed lean-wasm implementation.
- Put wasm-model beside x86-model at the top level of the Rattle fork.
- Use GordonSmith/rattle as origin and anthropics/rattle as upstream.
- Pin the official WebAssembly/spec repository as a reference/test submodule.

## Evidence and existing seams

- Rattle MIR already parameterizes its target: pointer size/alignment, byte order,
  atomics, page size and availability of OS facilities. Extend this mechanism;
  do not treat the x86 target description as portable.
- MIR has mutable locals and structured Cond, Switch, Block, Loop and Exit,
  which map naturally to Wasm locals and structured branches.
- Arithmetic explicitly distinguishes strict, wrapping and saturating modes.
  A strict arithmetic fault is undefined MIR behavior, whereas Abort is defined.
  The model and theorem must retain this distinction.
- Current backend/build and codegen modules depend on x86 layouts, assembly,
  object linking and Linux runtime. Add a separate Wasm implementation, reusing
  only demonstrably target-independent MIR infrastructure.
- The root Bazel workspace explicitly uses the final bootstrapped compiler.
  New backend code requires a rebuilt compiler; the existing binary will not gain
  the feature automatically.
- The official spec repository supplies specification sources, reference
  interpreter and tests. An available version ref is wg-3.0 at
  9d36019973201a19f9c9ebb0f10828b2fe2374aa. Verify its normative version before
  choosing the implementation pin; do not track a moving main branch.
- GordonSmith/rattle already exists. The local Rattle submodule still has
  anthropics/rattle as origin.

Primary references:

- https://webassembly.github.io/spec/core/
- https://github.com/WebAssembly/spec
- Rattle: compiler/mir/src/{body,rvalue,operator,ty}.rt
- Rattle: logic/semantics/README.md
- Rattle: compiler/backend/build/README.md
- Rattle: compiler/backend/refinement/README.md
- https://github.com/T-Brick/lean-wasm (design reference only)

## Detailed milestones

### 1. Establish a safe development checkout and pinned specification

- Preserve the running bootstrap and current submodule pins; do not change source,
  branches or generated build outputs beneath its processes.
- Use an isolated worktree/checkout for the backend work, or wait for the
  bootstrap to finish before switching the current Rattle checkout.
- Confirm fork ancestry, preserve the official upstream remote, and create a
  dedicated backend branch in GordonSmith/rattle.
- Add wasm-model/spec as a nested submodule of the official WebAssembly/spec
  repository, pinned to an audited Core 3.0 revision. Record upstream licensing.
- Update the parent submodule URL/pin only when the fork commits are published.
  Document recursive initialization of the nested specification.

### 2. Specify the initial target, supported MIR and proof claim

- Define a no-OS Wasm32 target using Rattle's existing target mechanism.
  Although initial programs use no pointers, define the target properties
  consistently so frontend checks and proof dependencies agree.
- First support fixed-width signed/unsigned integers up to 64 bits, bool and unit.
  Narrow integers require explicit normalization; bool uses a canonical
  representation. Reject pointer-sized values, 128-bit integers and aggregates
  initially rather than inherit x86 layouts.
- Support constants, local assignment, scalar arithmetic/comparisons, integer
  conversions in the declared subset, direct monomorphic calls, return,
  conditionals, switches, blocks, loops and exits.
- Specify wrapping, strict and saturating arithmetic, signed division/remainder,
  shifts and casts operation by operation. For example, Wasm signed division
  traps on MIN/-1, so wrapping Rattle division needs explicit handling.
- Analyze reachable functions, including library helpers; reject unsupported
  operations anywhere in the reachable graph with function/operation diagnostics.
  Do not require the entire unused core library to fit the subset.
- Exclude memory, globals requiring runtime initialization, generics/witness
  tables, indirect/C calls, thread locals, atomics, assembly, syscalls and heap.
- Expose selected ordinary Rattle scalar functions as core Wasm exports.
  Do not reuse the x86 extern-C/JNI ABI as the target ABI.
- State observational preservation for well-typed, non-faulting supported MIR,
  including return values, divergence and defined aborts, with explicit permitted
  resource-exhaustion behavior. Do not equate every source fault with a defined
  Wasm trap or claim termination from one-way terminating-run tests.

### 3. Build the executable AnTT Wasm model

- Under wasm-model, define the supported instruction/module syntax, validation,
  values, locals, operand/control/call stacks, integer operations and reduction
  semantics against the pinned official specification.
- Model return, trap and nontermination explicitly. If an executable runner uses
  fuel, report exhaustion as inconclusive, not a semantic trap or successful proof.
- Implement a testable interpreter for the supported profile and connect it to
  the formal relations with checked lemmas.
- Add relevant official scalar, control-flow, call and validation cases, including
  invalid modules; report unsupported official tests explicitly.
- Keep host imports, WASI and the Component Model out of this first model.

### 4. Implement direct code generation and binary encoding

- Add compiler/backend/wasm as a Rattle module with a small interface:
  supported MIR plus target configuration -> Wasm bytes or explicit error.
- Normalize and validate reachable scalar MIR without relying on x86 runtime
  tables or an unproved target-specific specialization pass.
- Translate mutable locals to Wasm locals and nested control flow to correctly
  indexed branches; normalize narrow-width arithmetic and boolean results.
- Establish a deterministic function/export table and direct-call mapping.
- Emit valid type, function, export and code sections; correctly encode signed
  and unsigned LEB128 and section lengths. Emit no memory/import section unless
  later supported.
- Build arithmetic/call/control-flow slices alongside corresponding model
  tests and lemmas, rather than treating proof work as an unrelated final audit.
- Unsupported MIR must produce no success-shaped placeholder module.

### 5. Connect correctness proofs to emitted bytes

- Define representation relations between MIR values/locals and Wasm state.
- Prove scalar operations, locals, branches, direct calls and whole-module
  composition preserve the agreed behaviors and target restrictions.
- Prove generated modules validate; prove encoding/decoding connects emitted
  bytes to the module whose execution was proved.
- Include frontend target configuration, function selection and any MIR
  normalization/specialization in the proof chain or explicit trusted base.
- Add proof-running targets that fail on unchecked obligations. Tests and
  differential results must never be presented as formal certificates.
- Distinguish an experimental functional milestone from a verified milestone:
  the latter requires the complete scoped theorem, not only operation lemmas.
- Document interpreter/engine and proof-kernel assumptions; the x86 theorem is
  unchanged and does not certify the new output.

### 6. Integrate compiler, Bazel and bindgen tooling

- Add an explicit Wasm target selection to the final compiler CLI and Bazel
  rules; preserve x86 defaults and reject x86-only flags for Wasm builds.
  Final option spelling follows existing CLI conventions after implementation
  inspection; do not advertise unsupported commands.
- Route Wasm builds to byte emission rather than ELF/rattle_join.
- Build the changed compiler in isolation using the completed native compiler;
  do not reuse the currently running bootstrap's intermediates.
- In rattle-bindgen, add a scalar Wasm example and focused build/check scripts
  using that rebuilt final compiler. Keep native JNI scripts unchanged.
- Document which output is experimentally compiled versus formally verified,
  the exact supported profile, dependency pins and error modes.
- Keep wit-bindgen's existing RATTLE branch intact; WIT generation is a later
  milestone rather than a prerequisite for raw scalar exports.

### 7. Verify the supported profile and preserve native behavior

- Exercise emitted bytes with the pinned reference interpreter and an independent
  Core 3.0-capable engine using the declared feature profile.
- Compare supported functions against native Rattle and the AnTT model:
  integer extrema, wrapping/saturation, signedness, division/remainder,
  shift boundaries, conversions, narrow-width normalization, branch depths,
  loops, direct calls and unit returns.
- Include compile-time rejection of unsupported reachable features and invalid
  target/flag combinations, and binary-encoding boundary tests.
- Require a real Rattle-source-to-Wasm scalar export round trip; no handwritten
  replacement or emulator is an acceptable proxy.
- Run targeted existing compiler tests and native JNI regression checks.
- Publish fork commits before updating the parent submodule pin. Preserve the
  independent wit-bindgen staged changes and avoid unrelated cleanup.

The source-to-Wasm differential test currently covers the supported i32/u32
profile's wrapping arithmetic, strict addition under its precondition, signed
and unsigned division/comparison, bitwise operations, shifts, one
same-width signedness conversion, boolean results, direct calls, branches,
loops and nested exits. It explicitly rejects u8, u64 and unit-return
functions. Saturating casts, a broader conversion matrix, an AnTT-model
differential run, narrow-width normalization, module validity beyond the
independent engine's validator, and a pinned Core 3.0 reference-interpreter run
remain open; the present results are not a complete supported-profile
verification.

## Deferred expansion

After the scalar theorem and executable round trip are established:

1. Linear memory, pointers/layouts/provenance and a proved runtime allocation model.
2. Exact floating-point behavior.
3. WIT canonical-ABI adapters and Wasm components in wit-bindgen/rattle-bindgen,
   with separate marshalling specifications.
4. WASI/host effects, followed by selected further Core 3.0 capabilities.

No LLVM pipeline, x86 emulation, whole-language support or complete Wasm 3.0
formalization is part of the initial implementation.

## Completion criteria

- A Rattle source program in the declared scalar subset compiles through the new
  backend and executes as validated core Wasm in an independent engine.
- All supported operations have explicit semantics and no unsupported operation
  silently compiles or falls back.
- The scoped compiler-correctness proof reaches emitted bytes and its assumptions
  and resource limits are documented.
- The native x86/JNI workflow remains operational.
- Published fork/submodule pins reproduce the model, compiler, specification and
  validation workflow without depending on local branch configuration.
