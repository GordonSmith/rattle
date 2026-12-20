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
   byte codecs cover two canonical module shapes; direct-call constants in
   `[0, 63]` decode to valid modules and execute to the expected result. The
   value-42 fixture matches the backend's byte-test expectation. The spec
   reference is pinned to `wg-3.0`; a no-cache check admits all 335 model
   declarations with no holes. Its full `.wast` harness has not been run:
   the interpreter README requires OCaml 4.12+, dune and Menhir, while this
   environment has no `ocaml` or `dune` executable and no built interpreter.
3. **In progress — connect compiler output to the model.** The backend now
   models the writer as its emitted byte list and proves contracts for module
   headers, byte/slice appends, and finishing the writer. Successful section
   writes with payloads under 128 bytes now have a checked byte-sequence
   contract, covering the one-byte unsigned-LEB length path, and `push_u32`
   proves its one-byte case. `push_i32` now proves the nonnegative signed-LEB
   case `[0, 63]`; checked contracts connect that range through i32 constant
   and operand emission, and connect local-copy operands when the local index
   is below 128. Direct-call instruction emission now has a checked byte
   contract for function and local indices below 128. The canonical
   direct-call byte layout is one shared AnTT definition imported by both the
   backend proof package and the standalone model. `Body.next` now exposes its
   concrete `ReadsNext` parser relation alongside the semantic
   `TakesStatement` relation, preserving distinctions such as `Constant`
   versus `WideConstant` that `body_of` merges. `emit_function_body` has a
   checked single-return constant case: with no parameters or extra locals, an
   i32 constant in `[0, 63]` emits the local-declaration count, `i32.const`,
   and `end` bytes. The private indexed lookup now proves that a returned
   position is in bounds and names a definition with the requested ID.
   `emit_call` also proves that an empty-operand call emits the direct-call
   bytes, preserves the writer, and emits the requested function identity;
   the index-zero case is established separately. These remain local facts:
   no theorem yet connects `compile_module` to the shared layout. The
   direct-call-plus-local-copy-return body proof is in progress. The focused
   goal shows one statement remains and that it is a `Return`. The proof now
   supplies the concrete `Body.next` read, parser determinism, and a
   nonempty-definition fact derived from the index-zero lookup; `grind only`
   still reaches its distance limit before establishing the loop-invariant
   disjunction, including the equality between the parser remainder and the
   contract's `call-rest`. The generated
   `known.loop-statements.invariant` is a function, not a directly projectable
   pair: applying the 16-part direct-call premise tuple is rejected because
   that term expects the 5-part constant-return premise. The direct-call
   invariant branch therefore remains inaccessible at this call site. The
   proof-gated `//compiler/backend/wasm:wasm` build therefore remains blocked
   at this goal; no contract has been weakened. Next isolate the concrete
   parser-remainder equality and emitted-byte prefix as typed lemmas, then
   prove module serialization and compose the results into the shared layout.
   General LEB and multi-byte section paths remain separate proof obligations.
4. **Then — complete the scoped preservation proof.** Prove MIR-to-Wasm
   behavioral preservation, generated-module validity, and byte-to-model
   correspondence, documenting trusted assumptions and resource limits.
5. **Then — integrate a compiler target.** Add CLI and Bazel target selection,
   route builds to Wasm emission, and preserve native defaults. A previous CLI
   attempt was removed after effect and panic proof obligations failed; do not
   restore it by weakening the proof gate.
6. **Then — verify end to end.** A focused native x86 assembler runtime
   regression passes; the full native/JNI regression is still pending. Compile
   a real Rattle source program through
   the target, execute its output in an independent Wasm engine, run the
   relevant reference tests and native regressions, and verify unsupported
   cases fail explicitly.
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
