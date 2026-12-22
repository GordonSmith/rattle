# Verified scalar WebAssembly backend for Rattle

## TODO summary (ordered)

Status is for the current checkout. “Done” means the scoped local milestone is
implemented, not that the full compiler-correctness goal is proved.

## Continuation protocol

Treat execution of this plan as one ordered job across milestones and turns.
Resume at the first incomplete TODO, finish its implementation and proof gates,
update this plan, then continue to the next TODO without waiting for another
approval. Before ending a turn, check the TODO summary and completion criteria;
continue whenever an in-scope step remains actionable. If a step is blocked,
record the exact missing relation, failed gate, or unavailable input, then
continue with independent work. End only when all in-scope criteria are
verified, or every remaining item has a specific blocker and no independent
work remains. Report incomplete criteria as incomplete rather than implying
that a milestone closes the plan.

1. **Done — backend and proof gate.** The experimental scalar MIR emitter
   supports its documented subset, including direct calls and structured
   control. The `wasm_run` runtime target passes; it remains separate from the
   theorem check.
2. **Done — executable model and narrow byte slice.** The AnTT model covers
   integer operations, control, modules and direct-call execution. Its checked
   byte codecs cover two canonical module shapes; the fixed direct-call shape
   decodes, validates and executes for the full one-byte signed-LEB range
   (`-64` through `63`). A general decoder, `wasm-model/src/Decode.antt`,
   reads any module of the model's profile from its bytes, and is proved to
   read both shapes as their modules. The spec reference is pinned to
   `wg-3.0`; a no-cache check admits all 629 model declarations with no holes.
   Comparing the
   control validator with wabt 1.0.36 and V8 found that it accepted five
   invalid functions and rejected three valid ones. A `return` inside a block,
   loop or `if` arm was checked against no result instead of the function's,
   and a label whose body never falls through was itself treated as never
   falling through, instead of having its declared `[] → []` type. So, for
   example, `(func (result i32) (loop (br 0)))` was accepted. Both are fixed,
   and nine new theorems pin the corrected verdicts; reverting any of the six
   changed clauses fails at least one of them. The validator also accepted only
   depth-zero branches, though the emitted scalars module branches to outer
   labels (`br 2`, `br 6`). Branch depths now count enclosing labels outward,
   as in Core and as the interpreter already resolved them. Six more theorems
   cover branches to outer blocks and loops, including from an `if` arm, and a
   branch past the outermost label; four mutations of the new clause each fail
   at least one of them. The validator also rejected valid Core code: code
   after `unreachable`, `return` or a branch, labels entered above other
   values, a `return` above other values, and branches to the function's own
   label. It now follows the algorithm in Core's validation appendix for the
   modeled instructions, threading a flag like Core's unreachable flag, and the
   interpreter's `return` and function-label branches keep only the result
   values, as in Core. Nineteen validation theorems pin verdicts that wabt
   1.0.36 and V8 share; two control-step theorems and four `run-export`
   theorems cover the new execution paths, and the `run-export` results match
   V8 and `wasm-interp`. Each of 20 mutations of the new clauses fails at least
   one theorem. `run-export` validates a module, starts an export and runs it
   for a bounded number of steps; it is `unfoldable pub`, so other libraries
   compute whole runs by `refl`. The pinned OCaml reference interpreter now
   builds with system-installed OCaml 5.4.0, Dune 3.20.2 and Menhir 20250912.
   Its integer unit tests and 31 official suites pass, including text/binary
   round trips; [setup and rerun instructions](wasm-model/README.md#reference-interpreter)
   no longer require a temporary toolchain. Separately,
   `wasm-model/official.mjs` runs official `.wast` assertions in the model,
   through wabt's `wast2json` and the unproved `emit/model.mjs`, and checks
   `model.mjs`'s decoding with the model's decoder. On 30 integer, control,
   call and binary-format files, it passes 1,524 assertions, validates 39
   modules and 15 slices, and rejects 133 invalid modules and 877 malformed
   ones with no disagreement. The model's decoder reads 172 whole modules as
   `model.mjs` does, and rejects the 455 that `model.mjs` can't decode. It
   counts, without running, the 1,284 assertions, 47 modules and 393 invalid
   modules that reach features outside the model. Each of 40 mutations of the
   decoder fails at least one of its theorems. `br_if.wast` uses typed
   references that wabt 1.0.36's `wast2json`
   can't read. Before the validator followed Core, the model rejected the
   `unreachable.wast`, `unwind.wast` and `return.wast` slices. These runs are
   tests, not certificates; `wasm-model/TESTS.md` has the per-file counts.
3. **Done — connect compiler output to the model.** The backend now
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
   and signed-LEB byte and body-decoding contracts now cover every i32 bit
   pattern across the five positive and negative widths. The private indexed
   lookup now proves that a returned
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
   The model's general decoder, `wasm-model/src/Decode.antt`, reads LEB128
   numbers as Core does, checks that export names are UTF-8, and takes the
   type, function, export and code sections in order; it rejects other
   sections, including custom ones, and other types and instructions.
   `Binary.antt` proves that it reads the answer bytes and the direct-call
   bytes, for every constant in their ranges, as the modules whose validation
   and execution are proved, so the compiler-output theorems above reach it.
   Fifteen lemmas of `Decode.antt` prove that its LEB128 readers read back
   what `push_u32` and `push_i32` write: for each width that their contracts
   state, the contract's bytes, followed by anything, read as the number
   written. Lemmas on sections and modules build on them: what
   `write_section` writes, for each width of its contract, reads as the
   section of its payload, and the header and four sections decode to the
   module of what their payloads read as. `Writer.antt` proves that it reads
   the bytes which the shared spec `backend.ModuleBytes` says `module_bytes`
   writes, for any functions, as their module, and `module_bytes`'s `general`
   contract proves that it writes those bytes. `compile_module`'s `general`
   contract proves that the decoder reads its output as the module of its
   definitions' types and export names and the codes that its bodies decode
   as. No theorem yet says that those bodies decode, as code that does what
   their MIR does. The model's two-function i32 argument-call fixture has a
   whole-module writer theorem, and a new `compile_module.i32_argument_call_decodes`
   clause proves that the matching two-function MIR fixture emits bytes which
   decode to the model module, validate, and return any supplied i32 argument.
   `Composition.antt` also derives the identity callee's source behavior from
   its parsed MIR body and connects a fixed caller's call/return continuation,
   `Program.enter`, Wasm callee entry, and caller-frame result write under
   explicit lookup, typing, representation, and context premises. The fixed
   one- and two-argument specializations derive their source writes and
   corresponding Wasm local updates. The generic dispatch theorem still takes
   write correspondence explicitly. These remain fixture-specific: compiler
   body order and conditional source/Wasm index
   selection are now proved. The adapter now also ties actual frontend program
   lookup to its ordered compiler definitions, with exact supported-variable
   prefix trimming recorded. General source frame reservation is not yet
   related to Wasm frame setup. The fixed call theorem now retains the caller's
   full post-call continuation: two model steps resume the caller and write
   the callee result to local 2, leaving `local.get 2` pending; two more steps
   read that local and finish the caller with the same i32 result. The fixed
   specializations derive those caller-local states from the represented
   result; the general theorem still requires write correspondence. It also binds the
   proved `Program.enter` reservation into the parsed caller continuation, after
   deriving the invocation identity from the callee ID and generic arguments;
   this still does not identify that source reservation with Wasm frame setup.
   `WasmModel.Writer.written-module-indexed-lookups` now proves for arbitrary
   list positions that declared function bodies and function types are looked
   up at the corresponding indices in `declared-from` and `function-types`.
   This establishes the model-side list-order facts needed for a general index
   argument. The compiler's body loop now also proves definition/body order
   and exposes it in the general success contract. The adapter's `from_units`
   contract now connects those definitions to the actual frontend program table;
   general body decoding and execution refinement remain open.
   The proof-gated backend build and uncached `wasm_run` test pass.
   Separately, TODO 4 has the proved arbitrary-list slice for copy assignments
   followed by a local return: the emitter's exact bytes, complete
   function-body decoding as model code, the parsed MIR body's source meaning,
   and its conditional local-state simulation are composed under explicit
   bounds and source-definedness premises. The `compile_module` contract also
   composes the decoded `copy-code-module` with validation for any such list,
   and module-aware execution for every finite copy list from two zero-valued
   i32 parameters and one zero-initialized i32 local. It now also constructs a
   `CopyLocalExecution` witness for arbitrary related i32 locals and composes
   that trace with the module runner. `compiled-copy-sequence-executes`
   connects the decoded compiler output, source body result, and `run-export`
   result for this copy-only shape, given explicit input-representation,
   source-definedness, typing, and output-decoding premises. Its exact step
   bound is two steps per copy plus the final local read and function end; the
   proof is parametric in all bounded copy and return indices. This closes the
   copy-only arbitrary-input execution seam, not general supported-body
   preservation.
   The emitted-body decoder seam has compositional instruction-level coverage
   for nonnegative i32 constants: `emit_operand` proves decoding for each
   one- through five-byte signed-LEB range, `emit_rvalue` propagates those
   results, and `emit_assignment` composes them with the `local.set` decoder
   step for a single constant assignment to local 0. `emit_rvalue` now also
   proves decoding for negative i32 constants across all five signed-LEB
   widths, using the model's negative s32 readers and relating emitted
   immediates to their signed bit patterns. The separate fixed-shape
   `emit_assignment` contracts now compose each negative rvalue decoder with
   the `local.set` decoder step for a single constant assignment to local 0.
   The fixed-shape assignment/return contracts also decode negative constants.
   This still does not provide a statement-list induction or decode structured
   control, so it does not discharge `bodies_decode` for general compiler
   output. The `wasm.dev` trial, proof-gated `wasm` and `model` builds, and
   uncached `wasm_run` and `model_test` pass with these decoder clauses.
   The fixed identity-callee call composition also now derives source
   runnability and result-type checking from the matched concrete i32 result
   and typed input, removing those two assumptions from that theorem. It
   remains a fixed callee body and still needs the source/Wasm input relation,
   and a shared-index/program correspondence. With an explicit equality
   between the caller and callee contexts, the one-argument composition now
   derives the source local write from the typed input and derives the Wasm
   caller-local update. The two-argument composition likewise derives both
   the source write and Wasm caller-local update from context equality,
   first-argument typing, and the represented call result.
   A further conditional slice proves exact emission for a constant Bool
   condition with one constant-i32 return in each arm, followed by a
   top-level constant-i32 return. `emit_function_body` proves the complete
   function-body bytes and decodes them as the model's `i32-if-return-then-return-code`;
   the nested arm returns use explicit Wasm `return` instructions while the
   top-level return emits its result followed by the function end. The parser
   reads and immediate/depth bounds are explicit. `emit_conditional` and
   `emit_statements` also prove their respective exact instruction suffixes.
   The parsed source body is also proved to return the selected arm's value
   for conditions zero and one. A successful read of that selected constant
   derives the source/Wasm value relation. A fixed `compile_module` clause
   now proves exact module bytes and decoding to `written-module` for this
   body shape; `constant-if-return-written-module` identifies that decoded
   module with the model used by the source/execution composition. This
   connects the fixed compiler output to the fixed-condition source/model
   result, but does not generalize body decoding or simulation.
   This remains a fixed body shape, not the general `bodies_decode` theorem
   for `emit_function_body` or `compile_module`.
   For the fixed two-definition
   direct-call shape, `compile_module` also has a negative-immediate clause
   that separately proves exact output bytes and that those bytes decode,
   validate, and execute as the expected model module for every one-byte
   negative i32 constant. For the full negative i32 immediate range,
   `compile_module` now proves that
   the exact emitted bytes decode, validate, and execute in the module-aware
   model to the expected result. The two- through five-byte cases are
   partitioned at their signed-LEB boundaries and retain exact compiler-body
   invariants. The byte-alias bridge is an
   explicit equality theorem in `WasmModel.Binary`, not an unfolding
   assumption. This does not yet establish `bodies_decode` for every
   supported emitted body or whole-module preservation.
   The source-call operation-node theorem now has a conditional return
   continuation lemma: given related source/Wasm return values and successful
   writes, the source target local and Wasm local remain related. This still
   does not derive the callee's return relation. The model's
   `execution-step-enters-prepared-call` theorem exposes dispatch from a
   prepared call setup; `execution-step-enters-i32-function` further derives
   the entry state from function-index and function-type lookups, typed
   arguments, and their extraction from the operand stack for an i32-returning
   function. The composed
   `source-call-and-module-dispatch-preserve` theorem joins this module step
   with the source call effect/answer continuation and the caller's local
   write for a represented argument list. Its premises include an explicit
   source-callee-ID/function-index equality, empty generic arguments,
   `ParameterValuesRelated`, successful module lookups, and a typed extraction
   of the Wasm operand stack. These premises do not derive the index mapping
   from compiler output, show that the selected module body implements the
   source callee, or prove that its execution returns a related value.
   `compiled-direct-call-operation-preserves` adds a fixed-fixture
   composition: given bytes decoded as the two-function direct-call module and
   a related source answer for callee ID zero, it combines the source call
   node and caller write with model-module validation and the exported
   six-step `run-export` result. The answer relation is still a premise, so
   this does not prove that the source callee computes the value returned by
   the module callee. The source `run_body` now also has a proved sequencing
   step: a call followed by returning its destination exposes the call answer
   through the return continuation, and a related answer with successful
   local write premises reduces that continuation to the expected source
   return; the copy-local read is derived from the update. This narrows the
   source-side sequencing gap but does not connect the continuation to the
   module-aware call execution. `compiled-direct-call-and-return-preserves`
   packages this source `run_body` sequence with the fixed direct-call
   module's decoding, validation, and exported result; it remains conditional
   on successful local writes. For this fixed constant callee, the relation
   between the source value read from its constant body and the Wasm result is
   now derived from source constant semantics and the i32 bit bounds rather
   than supplied as an answer-relatedness premise. It also exposes the model's
   exact export start state and the
   six-step fixture's first call-entry state, so the source call effect is
   composed alongside the actual module dispatch rather than only its final
   result. It now also carries the source `Program.enter` result for the fixed
   constant-return callee, under explicit function lookup, runnability, result
   checking, and read premises (successful reads establish source typing and
   the i32 bit bound). The composition also exposes `run_function`'s proved
   result as that source value and derives its relation to the module result.
   Entry exposes `reserve for_frame` with a continuation returning the source
   value, and the composed theorem proves the source call's invocation equals
   the one passed to `Program.enter`. Binding that entry into the caller's
   continuation yields the reservation node with the source value supplied to
   the caller continuation. The reservation itself still has no proved
   correspondence to the Wasm module's call-frame setup. The MIR side of this
   fixed callee is now explicit: `one-return-body-meaning` derives the source
   body from a one-statement parsed MIR return, and
   `one-return-function-meaning` derives the syntax function via
   `Rattle.mir.specs.Items.function_of`. The source composition now requires
   `Program.functions[0]` to equal that mapped MIR function, rather than a
   separately assumed constant-return syntax function. It still does not
   derive that program-table entry or the source-ID-to-Wasm-index mapping from
   compiler output.
   The proof-gated backend build and uncached `model_test`,
   `wasm_run`, and `scalars_wasm_test` all pass for this composition.
   Separately, the arbitrary-list copy sequence now
   carries an explicit `CopyLocalExecution` trace and composes it with the
   module-aware runner for represented inputs. `ControlRuns` is now public
   in the model, and `control-runs-lift-to-module` lifts every non-stuck
   control trace, including structured frames and returns, into module
   execution with arbitrary saved callers. Calls still require the separate
   module-dispatch simulation: `control-step` does not execute calls.
4. **In progress — complete the scoped preservation proof.** Prove MIR-to-Wasm
   behavioral preservation, generated-module validity, and byte-to-model
   correspondence, documenting trusted assumptions and resource limits. The
   **current proof boundary** is:
   - General emitted-body and module decoding are proved. Every successful
     expression, statement, and nested-control emitter has a continuation-
     preserving encoding witness. The body proof includes arbitrary u32
     local declarations, boolean-parameter normalization, and the final
     return/end. `compile_module.general` constructs decoded codes and proves
     module decoding without assuming `bodies_decode`; the adapter carries
     these witnesses from the actual frontend units.
   - Actual frontend/program selection and decoded Wasm function/type
     selection are composed without an external body-decoding premise by
     `compiled-frontend-and-wasm-callee-selected-at-index`.
     Decoded local counts are also proved equal to the selected definitions'
     variable counts, and frame capacity includes the actual parameter count.
   - Every successfully emitted operand has source-indexed lowering and an
     execution proof for copies and all supported i32/u32/bool constants.
     `local_type.listed` identifies arbitrary parameter/local lookups with the
     actual concatenated type list; successful copy operands also prove their
     index bound. Operand rvalues and their assignments now retain the lowering
     witness. `emitted-operand-assignment-simulates` composes actual encoded
     assignment bytes with source execution, two module-aware target steps,
     related post-state locals and unchanged frame capacity, for arbitrary
     destinations and surrounding caller/control/operand stacks, under explicit
     source-read, value-typing and destination-bound premises.
     Static validation also composes for these actual operand-assignment
     witnesses: `emitted-operand-assignment-types` constructs a model
     `BasicTyping` trace from source-copy and destination type lookups.
     `basic-typing-preserves-validation` proves that such a prefix preserves
     the validator's continuation verdict for arbitrary call signatures,
     enclosing labels and function result types. This does not yet supply
     validation witnesses for every emitted rvalue or structured body.
   - Actual wrapping i32 add/subtract/multiply rvalues and assignments now
     retain source-indexed lowering for arbitrary supported operands, not
     just bounded one-byte local-copy fixtures. The operation witness ties
     the MIR operator, emitted numeric opcode and model operator together.
     `emitted-wrapping-i32-binary-simulates` proves exact fragment encoding,
     source evaluation, represented results and a three-instruction trace.
     `emitted-wrapping-i32-assignment-simulates` composes that with actual
     assignment bytes, source execution and four module-aware steps,
     preserving related locals and frame capacity. Scalar layout facts now
     derive result typing. `defined-wrapping-i32-assignment-simulates` also
     derives both integer operand reads from successful source evaluation,
     operand lowering and the locals relation, retaining only destination
     type lookup and capacity bounds. Actual strict i32 add/subtract/multiply
     emission carries the same exact instruction witnesses.
     `defined-strict-i32-assignment-simulates` proves their four-step assignment
     simulation by deriving strict-to-wrapping agreement only when the source
     result is defined; the source overflow check is not weakened. The reusable
     `lowered-rvalue-assignment-simulates` covers the pure operand/unary/binary/
     cast forms without assuming that effectful intrinsics are pure.
     Arbitrary argument-list typing and typed arithmetic/assignment
     continuations are also proved. Other integer/boolean operators, casts,
     structured statements and callee-body simulation remain open.
   - Actual boolean-NOT emission and assignments now retain source-indexed
     operand lowering. `related-boolean-is-canonical` and
     `i32-eqz-boolean` derive the target value and canonical NOT result.
     `emitted-bool-not-simulates` proves exact bytes, decoding, source
     evaluation and two basic steps for arbitrary supported operands; its
     assignment composition proves three module-aware steps, corresponding
     source execution and related updated locals.
     `defined-bool-not-assignment-simulates` derives the boolean operand and
     canonical result from successful source evaluation, without separate
     read or result-typing premises; destination type and capacity bounds
     remain explicit. Both forms also have compositional static typing.
     Actual boolean AND/OR/XOR/equality/inequality emission now carries
     source-indexed opcode and operand witnesses as well.
     `defined-boolean-binary-assignment-simulates` derives the canonical
     operands and result from successful source evaluation, proves exact
     assignment bytes and four module-aware steps, and preserves related
     locals and capacity under destination type/bound premises. Their
     assignment prefixes also have compositional static-typing proofs.
     Signed and unsigned integer AND/OR/XOR now have corresponding actual
     opcode/operand witnesses, exact assignment encoding, defined-source
     four-step assignment simulation and static typing. These proofs use
     general integer operand-read extraction rather than assumed reads.
     `LocalsTyped` is established for well-typed arguments plus unassigned
     variables and preserved by successful source writes. The shared
     assignment simulation now preserves that invariant as well as value
     correspondence. Successful actual operand emission retains its source
     type lookup, and typed operand reads and canonical i32/u32 interpretations
     are derived. All supported signed/unsigned integer comparisons now carry
     actual opcode/operand witnesses. Their defined-source expression and
     four-step assignment simulations derive canonical operands using the
     typing invariant and actual operand type lookup; exact assignment
     encoding and compositional static typing are proved.
     Strict and wrapping add/subtract/multiply now also have shared i32/u32
     source-indexed emission witnesses and defined-source four-step assignment
     simulations. Unsigned arithmetic reuses the checked modular arithmetic
     correspondence; strict results still require the source overflow check.
     Integer NOT and strict i32 negation now retain their actual constant/
     operand order and XOR/subtraction witnesses. Their defined-source
     expression and four-step assignment simulations derive result typing
     and preserve source-local typing; strict negation keeps its source
     overflow check. Exact and truncating casts from represented scalars to
     i32/u32 now retain actual operand-only emission witnesses and have
     defined-source expression and two-step assignment simulations. Exact
     casts keep the source fit check, and canonical boolean inputs are
     handled explicitly. These unary and cast assignment prefixes reuse the
     shared compositional static-typing proofs.
     Signed-to-unsigned and unsigned-to-signed saturating casts now retain
     their actual four-operand emission order and comparison/select suffix.
     Their defined-source six-step expression and seven-step assignment
     simulations derive canonical typed results, exact assignment encoding
     and compositional static typing. Same-type saturating casts retain
     operand-only witnesses and have corresponding two-step assignment
     simulation. Every supported scalar cast form is now covered by these
     local simulations.
     Strict/wrapping unsigned division and remainder and strict signed
     division and strict/wrapping signed remainder now have actual
     opcode/operand witnesses, exact assignment encoding, defined-source
     expression and four-step assignment simulation. Successful source
     evaluation supplies the nonzero-divisor and strict-overflow conditions.
     Wrapping signed division retains its actual repeated operands, three
     constants, comparisons, AND, select and signed division. Its checked
     twelve-step expression and thirteen-step assignment simulation prove
     the selected divisor avoids the Wasm MIN/-1 trap while preserving the
     source wrapped quotient. Strict/wrapping i32/u32 left and right shifts
     now have actual opcode/operand witnesses and four-step assignment
     simulation. The count's signedness is retained independently from the
     left operand and derived from actual emission type checks. Canonical
     count interpretation, negative wrapping counts, modulo-width behavior
     and signed right-shift rounding are proved; strict source count checks
     remain in force. The shared typed-operand composition now supports
     different left/right integer kinds without assuming input reads.
     Wrapping signed division's actual thirteen-instruction assignment also
     has compositional static typing, including its repeated operands and
     comparison/select suffix.
     The model now has a general `StructuredTyping` relation for stack-neutral
     basic prefixes, blocks, loops, conditionals, in-scope branches, returns
     and direct calls. `structured-typing-preserves-validation` composes their
     actual validator behavior with an arbitrary continuation in both live
     and unreachable modes. `structured-function-validates` includes the
     backend's implicit final-return form. `FunctionsTyping` derives the
     complete call-signature list and validates mutually recursive functions;
     `structured-module-validates` assembles module validation from those
     typing witnesses and valid exports. These are checked model theorems,
     not evidence that the actual emitters construct the required witnesses.
     That emitter-to-typing derivation remains open, as does the general
     source-body execution refinement.
     General structured-body and module-validity proofs remain open.
     Actual direct-call emission retains arbitrary argument-list lowering,
     evaluation order, arity, selected nongeneric callee and exact call/store
     bytes. `compiled-frontend-call-arguments-enter` composes those bytes with
     argument execution, actual source-program and decoded-function selection,
     source frame/table reservation, and Wasm call-frame entry. It derives
     represented arguments, stack extraction and argument typing rather than
     assuming them. The initial callee locals are related and have the proved
     frame capacity. This establishes entry, not callee-body execution.
   - `source-call-and-module-dispatch-derives-writes` derives successful source
     and target caller writes, post-call local correspondence and unchanged
     local capacity from value typing, representation and the destination
     bound. Callee-result correspondence remains a premise.
     `related-call-answer-resumes-caller` additionally derives the caller write
     while preserving arbitrary saved control frames, operand-stack tails,
     caller result types and continuations. The old empty-stack model theorem
     is now a specialization of this general context-preserving return step.
   - Successful emission also proves that every assignment/call destination
     lies in the retained local prefix. The adapter derives, for each actual
     selected source function, equality of `run_function` before and after
     trimming. Given an instantiated original context that can start, it
     additionally proves equality of the complete function denotations,
     including frame/table reservations. The original source function is
     selected from `codegen.program_of`, not a replacement program.
   - Still open: an inductive relation connecting each successfully lowered
     source statement/rvalue to execution of its actual decoded control
     sequence; its preservation through loops, exits and module calls; and
     general generated-module validation. General callee-result correspondence
     must still be derived rather than assumed by dispatch compositions.
     The encoding witness alone establishes neither execution refinement nor
     validation. TODO 4 remains incomplete until those results compose with
     actual successful compilation.
   - Actual direct-call emission now also proves static typing of every
     emitted argument and its destination against the complete scalar local
     frame. `declared-function-signatures` derives call signatures for the
     writer's arbitrary parameter-count/code lists. The adapter specializes
     this to successful frontend compilation and composes actual emitted
     call fragments with structured continuation typing, deriving the callee
     signature from the selected definition rather than assuming it.
   - Actual exits retain their existing source-level/depth/byte metadata as
     `EmitsExit`. Their static branch typing and one-step module simulation
     now compose with related source/control stacks, including synthetic
     frames. Nested returns go through `emit_return`, preserving the same
     operand/return bytes while retaining an `EmitsReturn` witness and actual
     operand typing. Their exact encoding, structured typing and two-step
     module simulation preserve arbitrary saved callers and control frames.
     These local control results do not establish the remaining general
     body/loop preservation or derive callee-body results.
   - `AssignmentLowering` now unifies all checked scalar assignment families
     in a source-indexed inductive relation, retaining actual emission
     witnesses, result types, instruction counts and decoded expression code.
     Its shared simulation theorem derives exact assignment encoding,
     source statement execution, target module execution, local
     correspondence, capacity preservation and source-local typing for
     arbitrary saved callers, control frames and continuations. Operand-only
     assignments also derive their result typing from actual operand typing.
     Constructing this unified witness for every successful emitter result
     and composing it through general structured bodies remain open.
   The backend/model/adapter proof gates, emitter/main-CLI builds, and uncached
   backend/scalar runtime tests pass for the general decoding and trimming
   changes. The scalar test includes six select/wrapping-division model calls.
   The later operand/argument/assignment, actual call-frame, general-context
   return and derived-write additions pass the backend/model/adapter proof
   gates. Emitter/main-CLI builds and uncached `wasm_run` and
   `scalars_wasm_test` also pass after these additions; diff whitespace and
   shell/JavaScript runner syntax checks pass. Five targeted mutations
   (select operand order, block delimiter, assignment destination bound and
   negative signed-LEB byte, and reversed arithmetic operand emission) were
   each rejected; the last also fails the new source-indexed arithmetic proof.
   All were restored and the
   proof gates passed again.
   A later unsigned-LT-to-GT opcode mutation is also rejected by the actual
   source-indexed comparison proof, with the exact unsigned case identifying
   emitted opcode 75 instead of required opcode 73; the mutation is restored.
   The wrapping signed-division safe-divisor mutation (1 to 0) and signed
   right-shift opcode mutation (117 to 118) are also rejected by their actual
   emission proof answers. A nested-return opcode mutation (15 to 0) is
   likewise rejected by its actual emission proof. All three are restored;
   the backend/model/adapter proof gates, emitter/main-CLI builds and both
   uncached runtime tests pass again after restoration. The unified
   assignment relation and its simulation also pass the backend/model/adapter
   proof gates, emitter/main-CLI builds and both uncached runtime tests.
   Diff whitespace and shell/JavaScript runner syntax checks pass.
   The stopping point contains no unfinished emitter-witness contract or
   proof hole; deriving that witness for all successful emissions is the
   next open assignment-lowering obligation.

   **Historical progress below records earlier proof boundaries; the current
   status is the boundary above.** The
   fixed direct-call fixtures now compose exact `compile_module` bytes with
   the model's validation and execution proofs, but this is not a general
   simulation. `rattle/compiler/mir/specs/Bodies.antt` maps MIR bodies and
   statements to `RattleLanguage.Syntax`; `rattle/logic/semantics/denotation/src/Denotation.antt`
   gives that syntax a computation-tree denotation. The Wasm model instead
   defines and executes its own instruction and control-state semantics.
   `wasm-model/src/Binary.antt` decodes fixed answer/direct-call module
   shapes, and `wasm-model/src/Decode.antt` decodes any module of the model's
   profile; `Binary.antt` proves that the two agree on both shapes. Its
   direct-call slice covers the full one-byte signed-LEB range, while its
   answer slice remains `[0, 63]`; the compiler-output theorem now matches the
   full direct-call slice. A proved refinement relation across those
   representations, plus a theorem that the general decoder reads each
   supported `compile_module` output as the intended module, remains necessary
   before claiming broader preservation or generated module validity.
   Partly done for that theorem: `Decode.antt` proves that `read-unsigned 32`
   reads each of the five widths of `push_u32`'s contract, and
   `read-signed (2 ^ 32) 32` each of the ten widths of `push_i32`'s, as the
   number written, whatever bytes follow; a width's lower bound isn't needed,
   since padded numbers read the same. The contracts' bytes are copied as they
   are, except that a negative `push_i32` value is stated as `negsuc n`, with
   the bytes that its `modulo` and `floor_div` reduce to, and reads as the
   word `4294967295 - n`. Each of 14 mutations of these statements (a bound,
   a byte, the width, the modulus or the result) is refused. A scratch library
   that mounted both `RattleIntegers` and the model restated all ten
   `push_i32` clauses with the contract's own ℤ hypotheses and terms, read as
   `modulo value 4294967296`, and proved them from these lemmas; it is not
   kept, since the model mounts no Rattle library. The backend crate's
   `logic` target, which mounts the model beside Rattle's libraries, is now
   such a library. On the decoder's
   side, sections and modules are now done too. `reads-section` proves that
   a section whose size bytes read as its payload's length reads as what its
   contents reader reads from exactly the payload, and six lemmas give that
   for the bytes of each clause of `write_section`'s contract, the
   `[ id, 128, 1 ]` one included. `decodes-after-header` and
   `decodes-four-sections` prove that the header, then the type, function,
   export and code sections, decode to the module of what their payloads
   read as, if each size reads as its payload's length and each payload reads
   to its end. Each of 24 mutations of these ten statements is refused, and a
   test decodes a module whose code section's size takes two bytes by these
   lemmas and the LEB ones alone, with no reader unfolded. The payloads are
   done as well. The shared spec
   `rattle/compiler/backend/wasm/shared-model/src/ModuleBytes.antt` states
   the bytes that `module_bytes` writes for any functions, from each one's
   parameter count, export name or none, and body: `push_u32`'s bytes for
   each width of its contract, and each section as `write_section` writes
   it, in the writer's order. `wasm-model/src/Writer.antt` proves
   `decodes-module-bytes`. If there are as many parameter counts, names and
   bodies as functions; the number of functions, each parameter count, and
   the length of each name, body and payload are below 2^32; the names are
   UTF-8; each body decodes as its code; and every byte is below 256: then
   those bytes decode as the module in which function `i` has type `i`, from
   its parameter count of i32s to one i32, with its code's locals and body,
   and each named function is exported under its name at its index. Its
   lemmas read each part on the way, from `push_u32`'s bytes to each
   section's vector. Two tests tie it to the backend. The bytes that
   `module_bytes`'s contract states for the direct-call fixture are
   `module-bytes` of its two functions, for every immediate, and for each
   immediate below 64 the theorem decodes them as
   `emitted-direct-call-module`, as `Binary.antt` computes directly. A
   function of 200 parameters takes the two-byte widths. Each of 58
   mutations, of the theorem, its lemmas, the spec and the tests, makes a
   statement false, and is refused at that statement. `module_bytes` now has
   a general contract, `general`: if the first number of each layout is its
   definition's parameter count, the bytes of any `Ok` that it returns are
   `module-bytes` of the number of functions, the definitions' parameter
   counts and export names, and the bodies. The backend's
   `specs/Definitions.antt` reads those counts and names from the
   definitions. The crate's `logic` target mounts the shared spec as
   `backend` and the model, whose library is now named `WasmModel`, under
   that name, so the contract imports `backend.ModuleBytes`, and it and
   `decodes-module-bytes` name one definition.
   Under it, `push_u32` states its bytes as the spec's `u32-bytes` of any
   value, and `write_section`, when it returns `Ok`, that the payload is
   shorter than 2^32 bytes and that it wrote the spec's `section-bytes`.
   Each of `module_bytes`'s six loops has an invariant that what it has
   written, followed by the spec's entries for the elements still to come,
   is the spec's whole payload; they are proved in `proofs/Lib.antt`, with
   lemmas in `proofs/Writing.antt`, beside the fixture invariants. The
   proof-gated build refuses a spec whose export section has id 8, and a
   body that writes 0x7E (i64) for each parameter, which the fixtures, whose
   functions take no parameters, never reach. `compile_module` passes it on
   in its own `general` contract: the bytes of any `Ok` that it returns are
   `module-bytes` of the number of its definitions, their parameter counts
   and export names, and some bodies, as many as the definitions. Its
   layouts loop has an invariant that the layouts' parameter counts,
   followed by those of the definitions still to come, are the definitions',
   with `layout-counts-snoc` in `proofs/Writing.antt` for each step. Its
   bodies loop has one that the bodies and the definitions still to come
   number as many as the definitions. The proof-gated build refuses the
   contract with one function too many, and with one body too many. The
   decoding of each supported `compile_module` output is now proved too, but
   for one hypothesis. `module_bytes`'s `general` adds that each payload is
   shorter than 2^32 bytes, from `write_section`, and that every byte of the
   module is below 256: each payload is a `&[u8]`, whose facts bound its
   items, and the model's `all-bytes-of-items`, `u32-bytes-in-range`,
   `section-in-range` and `module-in-range` lift that to the module. It also
   adds that the export names are UTF-8 as the model reads them
   (`names-utf8`). Rattle's `&str` facts give only a name's length, but
   `as_bytes` ensures `IsUtf8`, and the exports loop calls it on each name.
   The loop's invariant carries that, if the names of the definitions still
   to come are UTF-8, so are all of them. In `proofs/Writing.antt`,
   `passes-utf8` proves that Rattle's own test of UTF-8, which core's
   `test_in` derives from `IsUtf8`, passes only bytes that the model's
   `utf8-from` takes, since both read the same ranges from a character's
   first byte. The model's `decodes-written-module` derives the other bounds
   of `decodes-module-bytes` from the payloads' (the count from the function
   section's, each parameter count from the type section's and each name's
   length from the export section's), and states the module as
   `written-module` of the parameter counts, names and codes.
   `compile_module`'s `general` adds, for the bodies of its bytes equation,
   that if each body decodes as its code (`bodies-decode`), `decode-module`
   reads its bytes as `written-module` of the definitions' parameter counts
   and export names and those codes. It shares the bodies with the bytes
   equation, since a separate claim about some bodies would hold of bodies
   that never decode. The proof-gated build refuses the contract with the
   list of codes repeated, and `module_bytes`'s with a byte 256 after the
   module. It refuses `passes-utf8` with each continuation byte's lower
   bound one higher, and an exports invariant that the names are UTF-8
   before the loop has read any, at the loop's start. The model refuses
   `all-bytes-of-items` for items below 257 and `u32-bytes-in-range` for
   values below 2^37. The generic model decoder now also proves the negative
   half of the fixed direct-call body's decoding bridge: for every immediate
   byte in `[64, 127]`,
   `direct-call-negative-bodies-decode` proves both bodies decode as the
   expected codes, and `decodes-negative-direct-call-fixture` proves
   `decode-module` reads the corresponding module bytes as the expected
   `written-module`. Together with the existing `[0, 63]` theorem, this covers
   the full one-byte signed-LEB fixture through the generic decoder. This does
   not prove that the expected code preserves the MIR body's behavior. The
   first representation steps are now checked in
   `rattle/compiler/backend/wasm/proofs/Representation.antt`. `ValueRelated`
   relates Rattle's signed/unsigned i32 values by their bits and booleans by
   their canonical i32 encoding. `LocalsRelated` relates every assigned source
   local to the corresponding Wasm local, without requiring unassigned source
   locals to equal Wasm's initial zeros. Parametric theorems connect the actual
   denotation's local reads to `local.get`, preserve the relation through
   successful `local.set` updates (including all other locals), and connect a
   source local return to two Wasm control steps, with arbitrary enclosing
   frames. The relation also covers wrapping i32 addition: Rattle's
   `binary_value` result is related to the Wasm `i32.add` result for arbitrary
   related inputs, and the model step is proved for arbitrary locals and stack
   tails. A combined theorem records both computations and the value relation.
   For one MIR assignment of wrapping i32 addition over two copied locals,
   `run_statement` is proved to update the source locals, while the sequence
   `local.get`, `local.get`, `i32.add`, `local.set` preserves `LocalsRelated`
   and reaches the updated Wasm locals. The theorem states the operand reads,
   typing and successful local-write premises explicitly.
   All eighteen declarations pass the backend proof gate, including the
   combined assignment-then-return simulation; the original nine local-state
   declarations also passed an earlier no-cache check. Changing the get's local
   index to its successor is rejected.
   `emit_operand` also has a new checked `copy_decodes` clause: for a successful
   copy at an index below 128, its written bytes are `[0x20, index]`, and the
   model decodes that instruction with any following bytes as that `local.get`.
   `Decode.antt` proves the decoding from its unsigned-LEB reader. Changing the
   clause's opcode to `0x21` is refused by the proof-gated backend build.
   `emit_rvalue` now has a checked `wrapping_i32_add` contract: on success, for
   two copied i32 operands whose local indices are below 128, it appends exactly
   `[0x20, left, 0x20, right, 0x6A]`. This connects the assignment's arithmetic
   emission to the modeled instruction bytes. `emit_assignment` additionally
   proves the complete bytes `[0x20, left, 0x20, right, 0x6A, 0x21, 0]` for a
   successful assignment to local zero in a function with no parameters and
   one i32 local. The decoder proves this sequence, with any suffix, reads as
   `local.get left`, `local.get right`, `i32.add`, `local.set 0`. Together these
   exact-byte and decoding contracts connect the one-assignment emitter result
   to the instruction sequence in the source/model simulation, whose operand
   reads, typing and successful write remain explicit premises. The body
   invariant now records both the initial two-statement body and the state
   after this assignment, and `loop-statements-preserved` proves the parser
   transition using `Reads-deterministic`. `emit_function_body` therefore has
   a checked assignment-then-return case that emits exactly
   `[1, 1, 0x7F, 0x20, left, 0x20, right, 0x6A, 0x21, 0, 0x20, 0, 0x0B]`.
   The model decoder reads those bytes as `local.get left`, `local.get right`,
   `i32.add`, `local.set 0`, `local.get 0`, and function `end`. A combined
   simulation theorem composes the source assignment and return with the five
   instruction steps, function completion, and the final `ValueRelated`
   result. These results still require explicit operand-read, typing,
   successful-write, and initial-local-relation premises. **Remaining:** this
   is one assignment-then-return shape, not a whole-body refinement theorem.
   Other arithmetic, general source assignment typing/evaluation,
   control-stack and call relations, initial parameter/local states, and
   composition with other supported `emit_function_body` branches still need
   proofs. Thus the generic `bodies-decode` premise still cannot establish
   behavioral preservation or unconditional validity for arbitrary generated
   bodies. `WasmModel.Module` also validates and executes a one-function module
   containing that sequence, with one zero-initialized local; its `main` export
   returns zero. This confirms the model's validation and execution semantics
   for the concrete code shape. `Writer.antt` now also proves that the complete
   module bytes in the shared `backend.ModuleBytes` specification decode to
   this one-function module. This is a decoder theorem about the shared byte
   specification. `compile_module` now has checked `assignment_return` and
   `assignment_return_decodes` clauses for this shape (one exported `main`,
   no parameters, one i32 local). The latter connects the actual output to
   `WasmModel`'s `wrapping-add-assignment-return-module` using a literal-byte
   decoder theorem in `Writer.antt`. The `assignment_return` clause states:
   `result ≡ Ok (module_bytes_of 1 [0] [Some "main"]
   [[1,1,0x7F,0x20,left,0x20,right,0x6A,0x21,0,0x20,0,0x0B]])` with
   `left ≡ 0`, `right ≡ 0` (the only local). It rests on new clauses:
   `validate_definitions.single`, `emit_rvalue`/`emit_assignment`
   `wrapping_i32_add_success`, `emit_function_body`
   `wrapping_i32_add_assignment_success`, and `module_bytes.assignment_return`
   (literal bytes), plus a third shape in the `compile_module` and
   `module_bytes` loop invariants. The proof-gated build (`~/.local/bin/bazel
   build //compiler/backend/wasm:wasm`) passes. This remains a narrow theorem
   for the fixed local-0 assignment/return shape, not a general refinement
   theorem.
   **Done — two-parameter assignment/return extension.** The checked
   `compile_module.two_parameter_assignment_return` clause now covers one
   exported `main` with two i32 parameters, one i32 result local at index 2,
   `Assign(2, Add Wrapping (Copy 0) (Copy 1))`, and `Return(Copy 2)`.
   It proves `Ok (module_bytes_of 1 [2] [Some "main"] [body])`, where
   `body` is `[1,1,0x7F,0x20,0,0x20,1,0x6A,0x21,2,0x20,2,0x0B]`.
   The companion `two_parameter_assignment_return_decodes` clause proves
   that these actual output bytes decode to
   `WasmModel.Module.wrapping-add-two-parameters-module`.
   That module validates and its `main` executes in six model steps for
   arbitrary two i32 inputs, returning their wrapping sum. Separate checked
   cases cover `0xffffffff + 1 = 0` and `0x7fffffff + 1 = 0x80000000`.
   The compiler proof chain includes the `(2,1,3)` layout, parameter/local
   lookup, operand and rvalue success, assignment bytes, exact function-body
   emission, both definition-loop transitions and full module serialization.
   Loop invariants retain the suffixes of the two-parameter list and the
   assignment/return parser state; no contracts or proof gates were weakened.
   `Representation.antt` also establishes `LocalsRelated` for a source entry
   state with precisely two assigned parameters and a Wasm entry state with
   those represented parameters and a zero-initialized result local. It does
   not require unassigned source locals to equal zero.
   **Additional verified subtraction slice.** `Representation.antt` proves
   wrapping i32 subtraction evaluation, the Wasm `i32.sub` step, preservation
   of `ValueRelated`, and a source assignment/Wasm local-state simulation for
   copied operands and an arbitrary destination. It also composes that
   assignment with a source return and the corresponding Wasm control steps.
   The source and target assignment reads, result typing, and successful local
   write remain explicit premises. `emit_rvalue` now proves the exact
   `[0x20, left, 0x20, right,
   0x6B]` bytes for copied locals below 128, and `emit_assignment` proves
   `[0x20, left, 0x20, right, 0x6B, 0x21, destination]` for the two-i32-
   parameter/one-i32-local layout with all indices below 3. `Decode.antt`
   proves decoding of the subtraction opcode and the complete local-get,
   local-get, i32.sub, local-set instruction sequence. The model also proves
   that the corresponding two-parameter subtraction module validates and
   executes for arbitrary inputs, including underflow and a signed-range
   result; `Writer.antt` proves the literal complete module bytes decode to
   that model module. An uncached runtime test checks that the compiler emits
   those exact module bytes for a two-parameter wrapping-subtraction
   assignment followed by return. The checked
   `compile_module.two_parameter_sub_assignment_return_decodes` clause now
   proves that the actual output for this one exported `main` fixture decodes
   to `wrapping-sub-two-parameters-module`; the module validates and its
   `main` executes in six model steps for arbitrary i32 inputs. This connects
   the concrete compiler output to the model's validated execution theorem.
   The conditional parsed-body source simulation and exact module-run result
   are now composed for this shape in `Composition.antt`, under explicit
   source and local-state premises. Wrapping i32 multiplication now also has a proved
   `ValueRelated` result, source assignment/Wasm local-state simulation, exact
   copied-operand `emit_rvalue` and two-parameter `emit_assignment` byte
   contracts (`i32.mul` opcode `0x6C`), and a decoder theorem for the complete
   local-get, local-get, i32.mul, local.set sequence. Its premises likewise
   state the reads, result typing, and successful local write. The
   `emit_function_body` loop invariant now also proves the full copied-local
   multiplication assignment followed by return: for two i32 parameters and
   one i32 local, it emits the exact body bytes and proves that the complete
   local-declaration-plus-instruction sequence decodes as the expected model
   `function-code`. The proof-gated `wasm` and model builds, uncached
   `wasm_run` and `model_test`, and focused `emit_function_body`,
   `emit_assignment`, and `compile_module` proof trials pass. The fixed
   `compile_module` output now decodes to the validated arithmetic module,
   while the conditional body theorem is composed with the module's actual
   `run-export` result. The model now
   also validates the corresponding two-parameter module, proves its
   six-transition execution returns wrapping multiplication for arbitrary
   inputs (including an overflow case), and proves that its complete literal
   module bytes decode to that module. The checked compiler clause connects
   this fixture's output to that module. `Representation.antt` now
   also composes the wrapping-multiply assignment with its return, and
   `Composition.compiled-wrapping-mul-assignment-return-preserves` joins the
   parsed two-statement MIR body, exact emitted body bytes, full body decoding,
   source `run_body`, six concrete Wasm control transitions, and returned-value
   relation. Source operand reads, typing, initial local relation, and
   successful target write remain explicit premises. This closes the
   conditional source-to-control proof for this body shape, not its
   `compile_module` bytes-to-valid-module bridge or general preservation.
   **Reusable copy-body composition:** `Composition.antt` now proves that
   every finite sequence of copy assignments followed by a local return
   preserves the returned value. Its premises are related initial locals,
   matching source-type/target-local counts, defined source reads and
   well-typed destinations. It derives bounded target reads/writes and a
   trace of actual `control-step` transitions; a three-assignment swap checks
   sequential overwrite order. Changing the target copy to read its
   destination instead of its source is rejected by the full proof gate.
   The actual `emit_assignment` now also proves, for the two-i32-parameter/
   one-i32-local layout, that any successful copy assignment with source and
   destination below three emits exactly
   `[0x20, source, 0x21, destination]`. Its decoder contract proves the
   emitted `local.get` and `local.set` instructions separately, and the proof
   uses the existing copy-operand byte contract. Changing the claimed decoded
   `local.get` to `local.set` is rejected by the proof gate. This matches each
   copy step in `copy-code`. The arbitrary-list extension is now established
   for this copy-only shape: `emit_function_body` proves exact output bytes
   for any finite list followed by a local return and proves that the complete
   local-declaration-plus-instructions body decodes as the modeled
   `function-code`. `copy-statements-body-of` identifies the parsed MIR body
   with the source `copy-body`; the composed `copy-sequence-preserves` theorem
   combines that identity and complete body decoder result with the existing
   source-to-control-step simulation. A model theorem also validates this
   arbitrary copy-code and its corresponding one-function module when every
   referenced local has i32 type, and the composition derives that premise
   from its checked three-local index bounds. A copy-sequence specialization
   of `compile_module` now proves that the serialized compiler bytes decode to
   this one-function model module and that this model module validates; it
   does not cover arbitrary compiler output. `compiled-copy-sequence-preserves`
   composes that output-decoding guarantee with the body-level source/model
   simulation and validity proofs. The strengthened body simulation now
   constructs an explicit execution trace for arbitrary related i32 locals.
   `compiled-copy-sequence-executes` composes that trace with module execution
   and relates the source return value to the model's `run-export` result,
   provided the two input parameters are represented and the third local is
   Wasm's zero-initialized local. It still depends on explicit source
   definedness/typing conditions and a compiler-output decoding premise.
   The initial attempt at the emitter contract did fail: it needed an eighth
   loop-invariant component and exposed separate success/error obligations.
   The invariant and proof were subsequently completed without weakening
   contracts or proof gates.
   **Remaining in TODO 4:** `compile_module.general` still requires the
   `bodies_decode` premise for the general supported-body case. The new
   `decode-code` theorem, model-module validator, and compiler-byte decoding
   and validity specialization close those obligations for the copy-only
   function shape. A separate `direct_call_decodes` contract proves that the
   narrow direct-call emitter output decodes as the corresponding model code.
   `emit_call` now also proves exact bytes for a one-i32-argument copied-local
   call (`local.get 0`, `call 0`, `local.set 1`). A one-parameter caller body
   proves its complete encoded bytes and decoding to the matching model
   sequence. The model now validates a matching two-function module, proves
   the exported call starts with the supplied argument in the caller's
   parameter local, and executes the call through callee entry, result-local
   assignment, and return for any i32 argument. A separate decoder theorem
   covers the identity callee's body with one extra i32 local, and
   `emit_function_body` now proves that an identity callee with a parameter and
   one i32 local emits exactly those bytes and decodes to the modeled local
   read. This is still a fixed argument-bearing fixture: `compile_module` is
   not shown to emit the matching module, and source-call preservation is not
   established. General
   argument-list and body-decoding invariants remain open.
   `compiled-constant-return-preserves` now composes a compiled-byte decoding
   premise with the source constant-return run, model validation and execution,
   and derives the `ValueRelated` result for every i32 bit pattern from the
   successful source constant read; source typing and the i32-width bound are
   derived from that read as well.
   The one-byte-negative direct-call compiler clause separately proves exact
   bytes, decoding, validation, and six-step execution of the expected model
   module for its one-byte signed-LEB range. The Wasm model and
   `compile_module` now prove exact direct-call bytes, decoding, validation,
   and six-step execution for every negative i32 immediate, partitioned into
   one- through five-byte signed-LEB ranges. The compiler proof uses loop
   invariants that retain exact emitted first-body and call-body bytes, then
   composes the compiler's general module writer with each model
   module-preservation theorem. The model and `compile_module` now decode,
   validate, and execute the positive direct-call ranges across two- through
   five-byte signed-LEB encodings (`64 ≤ bits < 2147483648`). General
   supported-body decoding and module-aware source-call simulation remain
   open. The focused
   `wasm.dev -- --only compile_module` trial, proof-gated
   `//compiler/backend/wasm:wasm` build, `//compiler/backend/wasm/model:model`
   proof build, and uncached `//compiler/backend/wasm:wasm_run` test all pass
   with this result. The latest uncached `./antt/target/release/antt check
   --no-cache wasm-model/src` run admits all 799 Wasm-model declarations with
   zero rejected declarations or holes. The proof-gated backend and model
   builds pass, as do uncached `wasm_run` and `model_test`. This is a
   fixed-value extension only: the general formal
   compiler-output theorem for negative immediates still covers only the
   one-byte range. The source compiler rebuild also now completes through
   Stage 5: bootstrap dependency discovery was corrected to read only BUILD
   `deps` blocks, rather than treating `rattle_logic.libraries` entries as
   compiler crates. The rebuilt compiler passes the proof-gated Wasm backend
   build, and the uncached `wasm_run` test passes.
   The one-local nullary direct-call body now has an indexed decoder clause:
   for any matching definition at a single-byte Wasm function index, with a
   least-match witness, `emit_function_body` proves exact bytes and decoding
   to the model's call/local-set/local-get/return sequence. The loop invariant
   carries that selected-index evidence, and the build checks the proof
   against `emit_call`'s least-match contract.    The general per-definition body decoder and source/module execution
   simulation remain open. The later general compiler body-order witness now
   derives conditional index correspondence when `bodies_decode` is supplied.
   The uncached `wasm_run` test now also compiles a caller placed before its
   callee and checks that the emitted call immediate is index 1, exercising
   this nonzero-index case at runtime.
   The copied-local wrapping-addition body now also has a `decode_code`
   postcondition for arbitrary one-byte local indices, composed from the
   emitter's exact-byte theorem and the model's instruction decoder. A
   standalone model theorem also decodes the complete one-local body bytes for
   copied-local wrapping subtraction followed by return, with local indices
   below 128; the fixed two-parameter compiler fixture is connected to its
   validated, executing model module. The multiplication fixture now also has
   a complete body-byte decoder theorem, composed with its exact
   `emit_function_body` result. Its fixed two-parameter `compile_module` clause
   now proves that the complete output decodes as the multiplication module
   and that the decoded module validates and executes with wrapping
   multiplication for arbitrary i32 inputs. The parsed-body/source/control
   simulation now also proves that the matching module's `run-export` returns
   the same encoded value, under its explicit read, typing, local-relation,
   and write premises. The corresponding fixed two-parameter addition and subtraction
   compiler clauses now provide the same decode, validity, and arbitrary-input
   execution guarantees for their respective modules. `emit_function_body`
   also proves complete body decoding for two-parameter wrapping-add and
   wrapping-sub assignment/return bodies for every local index below three.
   The conditional parsed-body/source/model-control composition is now
   established for wrapping addition and subtraction as well as multiplication;
   the source read/type/local-write premises remain explicit, and these
   body-level theorems now compose with their matching two-parameter module
   runs: `Composition.antt` proves that any encoded result related to the
   source result equals the model arithmetic result, then rewrites
   `run-export` to return the body simulation's encoded value. Each compiled
   arithmetic body theorem now includes that exact module-run equality in its
   result tuple. This closes the conditional result bridge for these three
   fixed module shapes, but not a general theorem chaining arbitrary compiler
   bytes, their decoding, and source execution.
   i32 constant-return bodies now decode across all five signed-LEB widths for
   both nonnegative and negative values. For negative values, the proof
   connects the emitter's signed/modulo/floor-division byte formulas to the
   model's negative signed-LEB reader lemmas, and proves exact bytes and
   decoded function code for every negative bit pattern. The model also proves
   validation and execution for a nullary constant-return module, and a
   conditional source/model bridge now connects a decoded constant-return body
   to source `return constant` behavior under explicit read and `ValueRelated`
   premises. The body decoder clauses can supply that bridge's decode premise,
   and `compile_module` now proves exact bytes, complete decoding, validation,
   and execution for one exported nullary i32 return with any 32-bit constant,
   partitioned across all positive and negative signed-LEB widths. The
   two-arm constant-i32 conditional shape now also has exact body and module
   bytes, decoding, and decoded-module validation guarantees in `compile_module`.
   `constant-if-return-written-module` identifies that result with the model
   module used by source simulation for conditions zero and one. The selected
   source value relation
   follows from the successful source constant read. This connects one fixed
   conditional compiler output to source/model execution; the
   `compiled-constant-if-return-source-module-preserves-zero` and `...-one`
   theorems package its decode premise with the source run, explicit model
   validation, `run-export` execution, and selected-value relation. The
   `compiled-constant-if-return-source-module-preserves-condition` result
   proves that `condition < 2` yields the zero/one Bool cases and provides the
   corresponding preservation results for each. The body shape remains fixed.
   These are fixed-shape
   compiler-output cases only: no theorem yet discharges decoding
   for every supported
   `emit_function_body` result or connects arbitrary `compile_module` bytes to
   a valid decoded model module; the addition, subtraction, and multiplication
   clauses are fixed-fixture exceptions. The latest proof-gated backend and
   model builds pass, as do the uncached `model_test`, `wasm_run`, and
   `scalars_wasm_test` targets. General
   control-stack/call-state simulation remains open: `Control.control-step`
   returns `control-stuck` for `call-function`, while `Module.execution-step`
   resolves calls against a module function table and maintains `CallFrame`s.
   The    existing `ControlRuns` relation therefore cannot cover direct calls.
   `source-function-enter-reserves-frame` now derives the generic source
   `Program.enter` reservation and post-reservation callee denotation.
   `source-call-and-module-dispatch-preserve` combines that source frame entry
   with the generic module callee-entry step and caller-frame result write,
   under explicit lookup, argument, index, and related-result premises.
   Compiled-byte decoding is packaged with fixed one- and two-argument
   fixtures, and a fixed nullary composition connects source callee execution
   to module frame dispatch/return. Deriving these premises from arbitrary
   compiler output, relating the source and module callee bodies, and proving
   a general source/module execution relation remain open.
   `initial-parameters-related` covers arbitrary represented parameter lists
   and zero-initialized extra locals, but deriving those representations from
   arbitrary well-typed calls remains open. Addition, subtraction and
   multiplication fixtures and the copy-only list theorem do not discharge
   these broader obligations; other supported forms still need end-to-end
   compiler/model composition. This extension is not a general
   compiler-correctness theorem.
5. **Done for the experimental scalar profile — integrate a compiler target.**
   Add CLI and Bazel target selection,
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
   proved code rules out. Saturating arithmetic stays rejected. `rattle_library`
   now accepts `wasm_exports` and adds a `NAME.wasm` target without changing the
   native target or its defaults; the target makes MIR with `listing` and
   invokes `wasm_emit`. The scalar end-to-end test consumes this target.
   **Earlier dependency repairs:** the earlier CLI integration attempt failed
   on effect and panic obligations. A baseline build initially reported
   proof failures in recursion/pass, lower, codegen/baseline,
   optimizing/lowering, quick-specialize and optimize before reaching the CLI;
   those included `TakesStatement` answers treating a product of facts as one
   equation and an unresolved `_` in an optimizing/lowering answer. The
   requested incremental rebuild `./bootstrap.sh build/rattle` completed from
   the existing compiler; stages 4 and 5 were byte-for-byte identical. A
   post-rebuild attempt again exposed that `Body.next`'s strengthened contract
   returns a product with `TakesStatement` and `ReadsNext`, while some dependent
   proof answers still used it as an equation. Those answers now select the
   semantic component explicitly. The repaired recursion, lower, baseline and
   optimizing lowering, quick-specialize, optimize, and quick-codegen theorem
   tests all pass. `//compiler/cli/rattle:rattle` now builds successfully with
   its proof gate intact, so the dependency-proof/rebuild blocker is resolved.
   **Main CLI now integrated:** the source-built `rattle wasm MIR --crate-name
   CRATE --wasm-export NAME --output MODULE.wasm --unproved` step accepts
   repeatable exports and exactly one whole-program `listing mir` file.
   Native defaults remain unchanged; native optimizer, processor and runtime
   layout flags are rejected. `--wasm-export` is rejected by other steps.
   Function selection, transitive direct-callee discovery and local adaptation
   are shared in the proof-checked `emit/adapter:wasm_adapter` library.
   The adapter accepts decoded units rather than depending on `cli`, avoiding
   the compiler-source-hash dependency cycle. Both it and the backend now have
   crate-wide `never_panics` guarantees and allocation-only effect allowances.
   The new IO step declares only its read/write syscall effects, and the
   unchanged main `panics_only_if { AnttMayPanic }` gate and executable verdict
   test pass. The standalone thin IO wrapper remains `proved = False`; it is
   not imported by the main CLI and was not used to bypass a proof gate.
   The CLI explicitly requires `--unproved`, because these panic/effect
   guarantees are not the missing TODO 4 behavior-preservation theorem.
   **Rebuild note:** when recompiling the Rattle compiler, rebuild from the
   latest existing compiler with `./bootstrap.sh build/rattle` (run from
   `rattle/`, about 45 minutes), not a complete bootstrap from AnTT
   (`./bootstrap.sh` with no argument, four to six hours).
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
   wabt) proves the `scalars` crate and consumes its `scalars.wasm` target,
   generated from source by `listing mir` and `wasm_emit`. The target built
   successfully, and the end-to-end test passed uncached. It validates one
   module exporting 18 functions (constant, wrapping add through core's
   `i32::wrapping_add`, a direct call, if/else, match → switch, bool `%`, strict
   `+` under `requires`, a `while` loop, signed `/` and `%`, `wrapping_shl`,
   `cast_unsigned`, `wrapping_neg`, unsigned division and comparison, bitwise
   operations, signed right shift, and a labeled exit from a nested loop),
   validates it with `wasm-validate`, checks that exactly those 18 functions are
   exported, in order, and runs the same 44 calls in two independent engines,
   wabt's `wasm-interp` and V8 in Node 22 (`emit/calls.mjs`). The calls include
   i32 extrema, `MIN / 2`, `-1 / 2`, negative remainders including `MIN % 7`,
   shift counts of 32 and above, and nested-loop exit paths. Both engines'
   results are diffed against a native Rattle program making the same calls,
   and wabt's against hand-written results. It also checks that `widen`
   (a `u64` result), `narrow` (u8 parameters/results), `unit` (a unit result), a
   module containing an unsupported function, and a missing function are
   refused with no module. A changed expected value, a changed native call and
   a changed V8 result each made the test fail. The same module also runs in
   the AnTT model: `emit/model.mjs` decodes it into the model's terms and
   writes a theorem for each of the 44 calls, that the model validates the
   module and ends the call with the native result within 3,000,000 steps, and
   `antt` must check them all (`sum_to 100000` takes about 2.5 million steps).
   A changed result makes `antt` refuse that call's theorem. In Bazel,
   `//compiler/backend/wasm/model:model_test` checks every model theorem, and
   `//compiler/backend/wasm/shared-model` checks the definitions that the
   backend proofs share with it. `model.mjs` is unproved, but its decoding is
   checked: it also writes the module's bytes and a theorem, `emitted-decodes`,
   that the model's decoder reads them as the terms of the call theorems, and
   the test fails without it. That those bytes are the emitted module's, which
   `model.mjs` copies, is unchecked, and the theorems say only what the model
   does on these calls. The OCaml
   reference interpreter now also passes: OCaml 5.4.0, Dune 3.20.2 and Menhir
   20250912 are installed persistently from Ubuntu packages, together with
   `libmenhir-ocaml-dev`, replacing the earlier temporary extraction.
   They build the pinned interpreter without source changes. Its integer
   unit tests and the 30 documented official suites plus `br_if.wast` were
   rerun successfully with the system toolchain,
   including text/binary round trips. `scalars_wasm_test` now optionally takes
   `WASM_REFERENCE` and passes all 44 native-derived assertions on the actual
   emitted bytes in that interpreter too. The mandatory test also checks
   byte equality between main CLI and Bazel emission and ten CLI rejection
   cases, including the existing output-cleanup semantics. See
   [TESTS.md](wasm-model/TESTS.md#official-reference-interpreter) for reproduction.
   Compile a real Rattle source program through the target, execute its output
   in an independent Wasm engine, run the relevant reference tests and native
   regressions, and verify unsupported cases fail explicitly.
7. **Release work — publish reproducible pins.** Publish fork commits and
   update parent submodule pins only after the implementation and validation
   workflow is reproducible.

### Latest autonomous validation

- The persistent reference-interpreter toolchain builds with
  `make -C wasm-model/spec/interpreter`; its integer unit tests and all 31
  suites listed in [TESTS.md](wasm-model/TESTS.md#official-reference-interpreter)
  pass. The full upstream Core suite remains available for future runs; it
  was not part of this environment verification.
- An earlier uncached batch of 14 targeted theorem/runtime tests passed. They
  include all seven
  repaired compiler packages, both native runtime tests, x86 assembly, both
  model packages, the Wasm runtime, and the 44-call source-to-Wasm test.
- The final proof-gated Wasm library build and uncached `wasm_run` test pass.
  The backend proof gate includes the representation and emitter theorems.
- `antt check --no-cache wasm-model/src` admits 629 declarations, with no
  errors or holes. The backend proof gate also passes with all 20 representation
  declarations, including the wrapping-add and assignment-then-return
  simulation theorems.
- The latest uncached `antt check --no-cache wasm-model/src` admits all 785
  Wasm-model declarations with zero rejections or holes; the proof-gated
  `//compiler/backend/wasm/model:model` target passes.
- The documented 30-file official regression passes again: 1,524 assertions,
  39 whole modules and 15 slices validated, 133 invalid and 877 malformed
  modules rejected, and 172 decoded/455 decoder-rejected modules. Unsupported
  cases remain counted rather than represented as passing assertions.
- The missing native/JNI example remains a TODO 6 checkout blocker. The
  reference-interpreter dependency blocker is resolved with persistent Ubuntu
  packages; the former temporary local toolchain is no longer needed.
- TODO 7 is deferred by the user's explicit no-push/no-publish/no-merge
  instruction. No remote publication or parent submodule-pin update was made.
- The fixed one- and two-argument caller compositions now derive source and
  Wasm local writes from context equality, typed inputs, and the represented
  call results. The proof-gated `wasm` and `model` builds, uncached
  `wasm_run` and `model_test`, and `git diff --check` pass. General emitted-body
  decoding, frontend program-to-definition selection, and general source/module
  call simulation remain open TODO 4 obligations.
- The assignment-then-return extension described under TODO 4 is retained:
  the proof-gated `//compiler/backend/wasm:wasm` build and uncached
  `//compiler/backend/wasm:wasm_run` test pass, and
  `antt check --no-cache wasm-model/src` admits all 629 declarations with no
  holes. The model also validates and executes the concrete one-local module
  whose body is this assignment-return sequence, and `Writer.antt` decodes its
  complete shared-spec module bytes as that module. The checked compiler
  decoder clause now connects the actual complete output and proves that the
  decoded module validates and executes to the expected zero result. The
  proof-gated backend build and uncached `//compiler/backend/wasm:wasm_run`
  pass with this strengthened clause. `git diff --check` passes. Bazel lives at
  `~/.local/bin/bazel` (not on PATH); uncached
  `//compiler/backend/wasm/model:model_test` and `//compiler/backend/wasm:wasm_run`
  pass with this change. No unproved CLI integration was added.
- The two-parameter extension passes the proof-gated Wasm build; all six
  uncached tests pass: `wasm_run`, `model_test`, the 44-call
  `scalars_wasm_test`, both native runtime tests and `x64_assemble_test`.
  `antt check --no-cache wasm-model/src` admits all 629 declarations with
  no errors or holes. A deliberate mutation making the two-parameter compiler
  decoder clause claim the old nullary module fails the proof gate; the
  correct clause was restored and the build passes.
- The fixed two-parameter multiplication `compile_module` clause now carries
  the compiler bytes through the general module writer/decoder and proves both
  decoding as the model multiplication module, model validation, and
  arbitrary-input wrapping multiplication execution. The proof-gated
  backend/model builds and uncached `wasm_run`, `model_test`, and
  `scalars_wasm_test` pass. Its conditional source/body/control simulation is
  now extended with an exact `run-export` result for the corresponding model
  module. The matching fixed addition and subtraction `compile_module` clauses
  also prove output decoding, model validity, and arbitrary-input execution.
  The emitter proves complete body decoding for two-parameter add/sub
  assignment-return bodies with all local indices below three. `Composition`
  proves parsed-body/source/model-control and module-result composition for
  wrapping add, sub, and mul. The `wasm` proof-gated build and uncached
  `wasm_run`, `model_test`, and `scalars_wasm_test` all pass with these proofs.
- The latest normal build passes for `wasm`, `wasm_adapter` and the main
  `rattle` executable. The reusable copy-body theorem passes; a wrong-copy-
  source mutation failed at `copy-body-simulates`, and the restored proof
  passes again. Allocation-only effects and `never_panics` are checked, not
  assumed.
- All eight targeted tests pass uncached: `cli_test`, `rattle_verdict_test`,
  `wasm_run`, `model_test`, `scalars_wasm_test`, both native runtime tests and
  `x64_assemble_test`. The scalar test includes the main CLI, all ten CLI
  rejection cases and the official reference interpreter. Thirty-one
  official reference suites plus integer unit tests pass separately.
- The emitter-to-copy-code bridge now covers arbitrary finite copy-assignment
  lists followed by a local return in the two-i32-parameter/one-i32-local
  layout. The proof-gated contract establishes exact bytes; the AnTT decoder
  reads the complete body as `function-code` containing `copy-code`; a
  parser-denotation lemma identifies the MIR body with `copy-body`; and
  `copy-sequence-preserves` composes that relation with conditional
  local-state simulation and model control-code/one-function-module
  validation. A runtime fixture checks three sequential copies. Decoding every
  supported body, connecting general compiler module bytes to model modules,
  and general control/call refinement remain open. The final proof-gated
  `//compiler/backend/wasm:wasm` and
  `//compiler/backend/wasm/model:model` builds pass, as do uncached
  `//compiler/backend/wasm:wasm_run` and
  `//compiler/backend/wasm/model:model_test`. `git diff --check` and
  `git diff --cached --check` pass.
  The one-byte-negative direct-call output/model composition and the
  subtraction body decoder also pass their focused proof checks. The focused
  `wasm.dev -- --only emit_assignment` and
  `wasm.dev -- --only compile_module` trials pass.
  The earlier rejected arbitrary-list trial was subsequently repaired; it is
  not the current boundary.
  TODO 6's `examples/math:libarith.so` package remains absent; no JNI result is
  claimed. TODO 7 remains deferred: nothing was pushed, published or merged.
- The singleton nullary-i32 `compile_module` slice now covers every 32-bit
  constant bit pattern: positive and negative signed-LEB encodings across all
  five widths. For each width, the proof establishes exact module bytes,
  complete model decoding, validation, and the exported execution result.
  The proof-gated `wasm` and model builds pass, as do uncached `wasm_run`,
  `model_test`, and `scalars_wasm_test`. This closes the constant-return
  fixture range only; general supported-body decoding, arbitrary compiler
  output composition, and module-aware direct-call source simulation remain
  open TODO 4 obligations. An additional `wasm_run` test now checks exact
  direct-call module bytes at positive and negative signed-LEB width
  boundaries, including the i32 extrema. The uncached `wasm_run` target passes
  all 49 tests; this runtime coverage does not expand the formal one-byte
  direct-call theorem. The remaining call-simulation seam is explicit:
  `Denotation.run_statement` emits a source `Call` effect and continues with
  the returned value, `Control.control-step` leaves Wasm `call-function`
  stuck, and only `Module.execution-step` resolves module functions, pushes
  caller frames, and resumes callers. `run-call-statement-emits-invocation`
  now proves that, under explicit callee, argument, and result premises, a
  source call statement produces one `Call` operation node whose answer
  continues by updating the target local. No proved relation yet connects
  that operation node and answer to the module-aware Wasm call steps, so the
  model's direct-call execution theorem is not a source-call preservation
  proof.
  **Latest recheck:** the backend proof failure was caused by a leftover
  `64 ≤ n < 8192` restriction in `module_bytes.loop-definition.invariant.1`
  from the incomplete two-byte negative direct-call experiment. Removing that
  experimental restriction restores the general loop invariant without
  weakening contracts. The existing two-function -65 fixture now reuses the
  shared exact module bytes. `module_bytes` proves the exact serialization,
  and `compile_module` proves it emits those exact bytes for the specified
  source fixture. Those bytes now also decode, validate, and execute through
  the module-aware model to the expected -65 result, with an explicit
  equality lemma bridging the model's emitted-byte alias to the shared
  fixture. The focused `wasm.dev -- --only module_bytes` and
  `wasm.dev -- --only compile_module` trials, proof-gated
  `//compiler/backend/wasm:wasm` build, and
  `//compiler/backend/wasm/model:model` proof build pass; uncached
  `//compiler/backend/wasm:wasm_run` passes. The previously documented
  `//wasm-model:model_test` label is unavailable in this checkout because
  `wasm-model` has no Bazel package; the model proof target above is the
  available check. General supported-body preservation and module-aware
  direct-call source simulation remain open TODO 4 obligations.
  The new `compiled-constant-return-preserves` composition also passes the
  proof-gated backend build; it packages, for arbitrary i32 bits, the
  compiled-module decode premise together with source execution, model
  validation/execution, and a source/target value relation derived from the
  successful source constant read. The i32-width bound and source typing are
  also derived rather than assumed.
  **Continuation:** the model's parameterized two-byte-negative module
  decoder/validator/execution composition passes an uncached check of all 717
  Wasm-model declarations. The source-call invocation-node theorem passes an
  uncached check of all 189 denotation declarations. The backend compiler
  still needs rebuilding against the updated denotation logic before its
  downstream proof gate can be rerun.
  **Positive direct-call ranges:** compiler output preservation is now proved
  for the two-, three-, four-, and five-byte positive signed-LEB ranges,
  completing the positive half of the fixed direct-call immediate range.
  The five-byte case includes values through `2147483647`. The proof-gated
  `//compiler/backend/wasm:wasm` and model proof builds pass, as does uncached
  `//compiler/backend/wasm:wasm_run`; the uncached model check admits all 759
  declarations with zero rejected declarations or holes. An uncached
  six-target regression batch also passes `wasm_run`, `model_test`,
  `scalars_wasm_test`, `runtime_example_run`, `linked_test`, and
  `x64_assemble_test`. General
  supported-body decoding and module-aware direct-call source simulation are
  still the remaining broad TODO 4 obligations.
  **Copy-module execution extension:** a recursive model theorem proves
  `run-export` for every finite copy list from represented i32 parameters and
  the zero-initialized local, with all source, destination, and result indices
  in range. The copy-sequence `compile_module` contract composes execution
  with arbitrary-list byte decoding and validation. `copy-body-simulates`
  now derives a `CopyLocalExecution` witness from arbitrary related source and
  model locals, and `compiled-copy-sequence-executes` joins the compiler-byte
  decoding, source-body result, and module execution results under explicit
  source-definedness, typing, and input-representation premises. The exact
  fuel remains two steps per copy plus the final read and end. The
  `//compiler/backend/wasm:wasm` proof gate passes after this extension, as do
  `//compiler/backend/wasm/model:model`, uncached
  `//compiler/backend/wasm/model:model_test`, uncached
  `//compiler/backend/wasm:wasm_run`, and `git diff --check`. The independent
  scalar Wasm end-to-end test and native runtime/link/assembly tests also pass
  uncached.
  The latest `//compiler/backend/wasm:wasm` and
  `//compiler/backend/wasm/model:model` proof-gated builds pass with the
  conditional call-dispatch composition. The uncached `model_test`, `wasm_run`,
  scalar Wasm, runtime example, linked runtime and x86 assembly tests all pass.
  The new caller-body composition additionally proves that the direct-call
  source `run_body` sequence reaches its local-return continuation and records
  the model's exact export start and first callee-entry states. The proof-gated
  `//compiler/backend/wasm:wasm` build and uncached `model_test`, `wasm_run`,
  and `scalars_wasm_test` pass with this addition. TODO 4 remains open:
  `compile_module.general` still needs a `bodies_decode` proof for every
  supported emitted body. The call result is still conditional because source
  calls are `Call` effects whose selected callee executes through
  `Program.enter` (including a `reserve for_frame` operation). The fixed
  constant-return callee now has a proved pure body result and a `Program.enter`
  theorem that exposes this reservation and its result continuation; the
  composed caller theorem includes that entry and exposes `run_function`'
  source result explicitly. Its successful constant read establishes source
  typing and the i32-width bound; together with function-lookup, runnability,
  result-checking, and local-write premises, it proves that result related to
  the module's result. The Wasm module model still has no corresponding
  source-effect handler or MIR-to-callee refinement: the fixed call effect is
  now bound through `Program.enter` and its result continuation, but the
  resulting `reserve for_frame` has no proved correspondence to the Wasm
  module's call-frame setup, and
  `compile_module.general` still lacks `bodies_decode` for all supported
  emitted bodies. The emitter handles assignments, calls, conditionals,
  switches, blocks, loops, and returns, while its current proof invariant
  covers selected fixture shapes rather than a compositional
  decoder-preservation fact for every branch and nested control emitter.
  `nullary-direct-call-source-frame-simulation` now specializes the call seam
  to the fixed emitted two-function fixture: it pairs the source call operation
  and answer continuation with the model's concrete callee-entry step and the
  two-step caller-frame resumption that stores the returned i32. The source and
  module result relation remains an explicit premise; this does not interpret
  `reserve for_frame` or derive the selected callee body from MIR. The backend
  proof gate passes with this theorem, and the model/runtime/scalar regression
  targets pass.
  `WasmModel.Writer.bodies-decode-append` now composes body-decoding evidence
  for concatenated body/code lists. This supports accumulating decoded bodies
  compositionally, but does not yet prove that `emit_function_body` outputs
  decode. The uncached model check admits 786 declarations with zero
  rejections or holes.
  The latest conditional-body extension proves exact complete function-body
  bytes and model decoding for a constant Bool conditional with two
  one-byte constant-i32 return arms followed by a one-byte constant-i32
  top-level return. The model's body shape uses the function end for that
  final return, matching the emitter. Fixed-condition source-to-model
  execution composition is proved for condition zero and one; successful
  selected-arm reads derive the source/Wasm value relation. The proof-gated
  model and backend builds and the uncached model, backend-run, and scalar-Wasm
  tests pass. General body decoding, general compiler-output connection, and
  conditional simulation for arbitrary conditions and bodies remain open.
  The fixed compiler-output clause proves exact bytes and complete module
  decoding to the same `written-module` used by the condition-zero/one source
  simulation; it does not prove generated-module validity for arbitrary
  supported bodies.
  **Argument-call continuation:** `compile_module.i32_argument_call_decodes`
  now proves that actual compiler output for a one-i32-parameter identity
  callee and one-argument caller decodes to the two-function argument-call
  model, validates, and returns every supplied i32 value. The body-loop
  invariant tracks both emitted bodies and their layouts. `Composition.antt`
  derives the identity callee's body and function from parsed MIR, proves its
  `run_function` result and `Program.enter` reservation, and packages the
  caller's call operation and local-return answer with the concrete Wasm
  callee-entry step, two-step caller-frame result write, and seven-step
  exported execution. The caller's two-statement MIR body is now parsed as a
  call to function 0 with copied local 0, followed by a return of local 1; the
  source-call/module composition also gives the resulting `run_body` equation
  for that parsed body. `compiled-i32-argument-call-source-module-dispatch-preserves`
  packages this source/frame result with an explicit decoder premise for the
  compiled module; `compile_module.i32_argument_call_decodes` establishes that
  premise for the fixed fixture. The one- and two-argument theorems derive
  their caller source writes from caller/callee context equality and typed
  inputs, and derive the Wasm local updates for their represented call
  results. The source
  composition still requires
  explicit source call resolution, program function lookup,
  runnability/result-checking, related argument/local states, and successful
  writes; it does not derive MIR-to-module function-index order or interpret
  `reserve for_frame`.
  The emitter now proves and decodes the caller body for a fixed two-i32
  argument call followed by a return of its destination local. The model also
  proves a corresponding two-parameter module's complete body decoding,
  validation, callee entry, caller result write, and export result for both
  supplied i32 values. The `compile_module` layout and body-emission loops now
  also prove the exact two-body output for this fixed two-parameter MIR
  fixture. Its new `compile_module.two_i32_argument_call_decodes` theorem
  connects those emitted bodies to the complete module bytes, proving that
  the output decodes to the two-parameter module, validates, and returns the
  first input for both supplied i32 arguments. This remains a fixed-shape
  case, not general body preservation. The companion
  `compiled-two-i32-argument-call-source-module-dispatch-preserves` composition
  carries the module decoder premise alongside source callee execution,
  frame dispatch, caller continuation, and export execution; the compiler
  clause establishes that premise for this fixture.
  The constant-assignment slice now has helper-level emission contracts:
  `emit_rvalue` emits `[0x41, bits]` and `emit_assignment` emits
  `[0x41, bits, 0x21, 0]` for `bits < 64`. `emit_function_body` composes those
  facts with local-return emission to prove that a one-i32-local body containing
  this assignment followed by `return (copy 0)` emits exactly
  `[1, 1, 0x7F, 0x41, bits, 0x21, 0, 0x20, 0, 0x0B]`. Its model decoder theorem
  proves those bytes decode to the matching constant-assignment/local-return
  code. A corresponding one-function model module validates and returns the
  normalized i32 value. A parser theorem identifies the two-statement MIR body
  with the source assignment-then-return expression, and the parsed-body
  preservation theorem connects its model decoding and module execution to
  source behavior under explicit operand-read, local-type, and value-typing
  premises. A checked `compile_module.constant_i32_assignment_return_decodes`
  clause now carries that fixed shape through the layout and body-emission
  loops and proves the exact module bytes decode, validate, and return the
  normalized i32 value. The proof-gated
  `//compiler/backend/wasm:wasm` build and uncached
  `//compiler/backend/wasm:wasm_run` test pass with this addition. This remains
  a fixed body shape, not the general supported-body preservation result.
  `compiled-constant-i32-assignment-return-preserves` now lifts the parsed
  source-body simulation to the decoded one-function module, returning the
  source body result, model validation and export execution, and the source /
  Wasm value relation. Its explicit module-decoding premise is established for
  this shape by the `compile_module` clause above; source operand-read and
  local-typing premises remain explicit.
  The same helper-emission, function-body, model-decoding, module-execution,
  compiler-output, and parsed-source composition is now proved for positive
  two-byte signed-LEB constants (`64 ≤ bits < 8192`). Uncached
  `//compiler/backend/wasm:wasm_run` passes with exact-byte boundary checks at
  64 and 8191, and the proof-gated `//compiler/backend/wasm:wasm` build passes.
  This remains a fixed body shape, not a general decoder/refinement result.
  The assignment-body proof now extends through the positive three-byte range
  (`8192 ≤ bits < 1048576`), including exact emission, complete model body
  decoding, module validation and execution, compiler-output decoding, and the
  parsed-source preservation composition. Uncached `wasm_run` also checks the
  exact module bytes at 8192 and 1,048,575; the proof-gated model and backend
  builds and the uncached backend runtime test pass. The assignment-body
  composition now covers all positive i32 bit patterns
  (`0 ≤ bits < 2147483648`), with exact module-byte tests at 1,048,576,
  134,217,727, 134,217,728, and 2,147,483,647. The proof-gated backend build
  and uncached `wasm_run` pass after this five-byte extension. Negative
  assignment constants now also have compiler body/module decoding,
  validation, execution, and parsed-source body preservation through the
  five-byte signed-LEB range (`4294967295 - n`, `n < 2147483648`). Compiler
  body/module guarantees now include exact bytes, decoding, validation, and
  execution across all negative widths; uncached runtime checks cover -64,
  -1, -65, -8192, -8193, -1048576, -1048577, -134217728, -134217729, and
  -2147483648. The existing parsed-source simulation covers the same
  four- and five-byte negative ranges under explicit MIR-read and typing
  premises, and the compiler guarantees establish its decoded-module premise
  for this fixed one-local assignment/return shape. The proof-gated backend
  build and uncached `wasm_run` pass. The fixed nullary direct-call composition
  also exposes the source call operation and answer continuation alongside
  the module's callee-entry and caller-frame result-write steps, using the
  decoded-module premise. `source-function-enter-reserves-frame` and the
  extended generic `source-call-and-module-dispatch-preserve` expose the
  source `reserve for_frame` operation and module `CallFrame` push together
  under explicit correspondence premises; the generic theorem now also
  exposes the source `run_body` equation for any explicit caller continuation,
  without relating that continuation to Wasm control flow.
  `WasmModel.Writer.written-module-indexed-decoded-function` composes that
  selected-body decoder fact with the module's type and function lookups at the
  same index, conditional on `bodies_decode`; it does not establish that
  compiler-emitted bodies satisfy this premise. The fixed two-i32
  source/module composition now uses it to derive the selected callee's module
  lookups from body-decoder evidence and the writer's fixed ordering. The
  general `compile_module` result now also exposes an `EmittedBodyOrder`
  witness: a proved body-loop invariant retains each zipped definition/body
  pair in output order, and indexed lemmas recover the definition and body at
  any position. `source-and-wasm-callee-selected-at-ordered-index` consumes
  that witness, the `find_function_index` least-match evidence, and
  `bodies_decode` to derive source selection and decoded module type/function
  lookups at one index; parameter-count and body-code selection are derived
  from the lists. This removes the previously assumed compiler definition/body
  alignment from that bridge. The witness is not yet composed with the actual
  frontend program table in the backend-only theorem. The adapter composition
  below now supplies actual frontend selection; general emitted-body decoding
  and call preservation remain open.
  The concrete selection path is
  [`wasm_adapter::compile`](rattle/compiler/backend/wasm/emit/adapter/src/lib.rt):
  it flattens `Unit::functions()`, finds exports and direct callees by ID,
  trims supported variables, constructs `FunctionDef`s, and calls
  `compile_module`. `Unit` stores `PackedFunction` MIR, not the source
  interpreter's `Program` directly. Its checked `from_units` success contract
  now relates the actual ordered definitions to `codegen.program_of` of those
  input units, using the existing `code_of`, `functions_of`, and `function_of`
  specifications rather than constructing a substitute source program.
  The collection loops prove exact ID/function order; export and reachable-callee
  selection retain first-matching-ID evidence; the remaining loops prove exact
  supported-variable prefix trimming and definition construction. Each emitted
  definition has an original function selected by that actual source program,
  with all fields preserved except the specified variable-prefix trimming.
  The same success witness carries `compile_module.general`'s module bytes,
  conditional decoding, and definition/body order.
  `frontend-and-wasm-callee-selected-at-ordered-index` derives the actual
  source lookup and the decoded Wasm function/type lookups at the same
  definition position, conditional on `bodies_decode`. This closes the missing
  actual frontend selection link. It does not prove that dropping trailing
  locals preserves source reservation behavior, nor establish general emitted
  body decoding or source/module execution simulation.
  The model decoder now has a reusable signed-i32 constant assignment/local
  return composition: for any signed immediate byte sequence, a read proof
  composes its decoded value with indexed `local.set`, `local.get`, and
  function end. Specialized theorems cover each canonical signed-LEB width
  and every local index below 128. This remains model-side evidence and does
  not prove general compiler-emitted-body decoding or discharge
  `compile_module.general`'s `bodies_decode` premise.
  The source/model simulation now also has a parsed constant-assignment/local
  return trace: it proves the source assignment and return equations, all four
  Wasm control steps, and preservation of `LocalsRelated`. Definedness,
  typing, initial-local relation, successful target write, and decoded-body
  evidence are still premises; this does not establish a general body
  refinement theorem.
  The function-index gap is not a mismatch of identifier types:
  `RattleDenotation.FunctionId` and MIR `ItemId` are both represented by
  natural numbers. `Rattle.mir.specs.Items.function_of` maps an individual MIR
  function to source syntax, and `find_function_index` searches the ordered
  definitions by the same numeric ID. `Composition.antt` now constructs a
  source `Program` whose function map selects `function_of` from the ordered
  MIR definition list. `find-selected-definition-at-first-index` proves that
  when a definition is the first same-ID match at a list position, both the
  list search and constructed `Program.functions` select that exact source
  function. `find_function_index` now has a successful-lookup postcondition
  proving that no earlier definition has the selected ID, and `emit_call`
  propagates that least-match witness alongside its emitted index and selected
  definition. The proof-gated backend build passes with the strengthened
  contracts. `source-and-wasm-callee-selected-at-shared-index` composes
  that least-match condition with the source `Program` map and
  `written-module-indexed-decoded-function`, deriving the source function and
  decoded Wasm function/type lookups at the same index. The compiler's general
  success contract now provides the zipped definition/body order witness used
  by `source-and-wasm-callee-selected-at-ordered-index`; its `bodies_decode`
  premise remains explicit because general emitter decoding is not proved.
  The base `source-call-and-module-dispatch-preserve`
  theorem still assumes its lookups, and fixed call fixtures still state
  correspondence as a premise.
  `source-call-and-module-dispatch-preserve-from-shared-index` now specializes
  that dispatch composition to the same-index writer module and
  derives both lookup premises from the shared-index theorem rather than
  assuming them. The new ordered-index theorem can derive body alignment from
  the compiler's output witness. A new
  `source-call-and-module-dispatch-preserve-from-ordered-index` composes this
  selection directly into the call dispatch theorem, deriving the source
  function, body, code, function-type and function lookups at the same index.
  It still requires `bodies_decode`, source result/value correspondence, and
  the existing call/frame premises; these are not yet derived for arbitrary
  successful compiler output.
  The compiler-side decoder gap remains upstream of module decoding:
  `compile_module.general` can lift `bodies_decode` to a module theorem, and
  its body-emission loop now retains general definition/body order, but it does
  not yet retain a per-definition `emit_function_body` decoder witness.
  Closing that gap requires a loop invariant that composes each emitted body
  with its decoded code across the zipped definition/layout traversal.
  The immediate missing contract is below that loop: `emit_function_body`
  and `emit_statements` have only shape-specific byte/decode ensures, while
  the successful `Switch`, `Block`, `Loop`, and `Exit` emission paths do not
  expose a compositional decoder relation. A general body proof therefore
  first needs an emitted-instruction/code relation for every successful
  statement branch, then a body-level decoder invariant and its lift through
  `compile_module`.
  The structured-control foundation now has checked decoder composition for
  blocks, loops, if/else (including absent else arms), and branches with
  arbitrary unsigned-LEB index widths. All six nested statement/control
  emitters preserve their incoming source-label stack, including error
  returns. Exit lowering is factored into `emit_exit`, whose checked success
  clauses select the source label at `length controls - levels - 1`, prove
  that its absolute depth is below the current Wasm depth, state the exact
  `br` bytes, and decode the emitted unsigned-LEB branch index. Invalid exits
  leave the writer unchanged. `Representation.ControlStacksRelated`
  inductively distinguishes source-label frames from Wasm-only frames;
  `control-stack-selects-frame` proves that this numeric branch depth resolves
  to the corresponding source-label frame at arbitrary nesting depth.
  `exit-selects-related-control-frame` combines that selection with the
  source exit equation and an actual Wasm control step. The relation is not
  yet maintained by a whole-body simulation. The full backend/model proof
  build and all 62 backend runtime tests pass, including source-label
  selection across Wasm-only frames, multi-byte branch depths, and invalid
  exits without partial writes.
  One additional shape-specific compiler theorem now covers wrapping
  multiplication assignment/return with any destination and operand locals
  below three. It derives the selected body bytes from a new body-loop
  invariant and proves that the compiled module decodes, validates, and
  executes as the corresponding parameterized model module for arbitrary
  i32 inputs (with the third local initialized to zero). This remains a
  shape-specific result and does not provide the general per-definition
  decoder witness needed by `compile_module.general`.
  The generic source-call/module-dispatch theorem treats the source
  `FunctionId` and Wasm function index independently; it no longer assumes
  `callee.id = function-index`. Its ordered-index composition derives the
  synthetic `Program.functions` and module function/type lookups from the
  compiler body-order witness, conditional on body decoding. Actual frontend
  program selection is now supplied by the adapter's `from_units` contract and
  actual-program ordered-index theorem. General callee-result simulation
  remains open: the
  current call composition assumes the source/Wasm result relation and
  successful caller writes, with no inductive relation composing general MIR
  body evaluation and module execution through control flow and calls.
  `indexed-wrapping-mul-body-result-is-module-result` now composes a related
  source wrapping-multiplication result with execution of the parameterized
  indexed-local module. Given explicit source operand representations and local
  reads matching the two arguments or zero-initialized third local, it proves
  that the module returns the exact related body-result word. This provides a
  source-body/module-execution seam for the multiplication fixture, but is
  still conditional and shape-specific; it does not yet compose the compiler's
  output theorem with general source execution, or establish general body
  decoding or source/module simulation. Actual frontend-program selection is
  now covered separately by the adapter contract above.
  The emitter now has another bounded body-decoding slice: with two i32
  parameters, one i32 local, and a one-byte nonnegative i32 constant, assigning
  to any destination below 3 and returning that destination emits exact bytes
  and decodes as the complete model body. The matching model module validates
  and returns the assigned constant for arbitrary two-i32 inputs.
  `compile_module` now proves that the matching single-definition output
  decodes to this module, validates, and executes with that result, and exposes
  the body's decoder fact. A parsed source-body theorem composes those decoder
  facts with source execution under explicit read and typing premises. An
  uncached runtime test checks destinations 0, 1, and 2. This remains one fixed
  statement-list shape and does not discharge the general `bodies_decode`
  premise; general supported-body decoding and source/module execution
  simulation, including the semantic effect of trailing-local trimming and
  source reservations, remain open.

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
- Status: `run-export` is the executable runner, and its `execution-advanced`
  result for exhausted steps decides nothing. `wasm-model/official.mjs` runs
  the assertions, invalid modules and malformed modules of 30 official files
  in the model, checks `model.mjs`'s decoding with the model's decoder, and
  counts unsupported ones by reason (TODO 2).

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
- Status: `//compiler/backend/wasm/model:model_test` and
  `//compiler/backend/wasm/shared-model:shared-model_test` fail on any
  unadmitted model declaration, as the backend's proof-gated builds do on
  unchecked obligations. The scalars module's model theorems and the official
  runs check `model.mjs`'s decoding with the model's decoder, but depend on its
  unproved copy of each module's bytes and, for slices, on its unchecked
  slicing, so they are tests, not certificates. The model's decoder is proved
  to read back every LEB128 width that `push_u32`'s and `push_i32`'s contracts
  state, and every width of `write_section`'s, and to decode the header and
  four sections from what their payloads read as. It is also proved to decode
  the bytes that the shared spec of `module_bytes` states, for any functions,
  as their module, and `module_bytes`'s `general` contract proves that it
  writes those bytes when each layout gives its definition's parameter count.
  `compile_module`'s `general` contract passes that on, with as many bodies as
  definitions, and proves that the model's `decode-module` reads its bytes as
  the module of the definitions' parameter counts and export names and the
  bodies' codes, if each body decodes as its code. The bounds and byte range
  come from the writer's contracts and the slices' facts, and the names' UTF-8
  from `as_bytes`. Each body's decoding needs general preservation, which
  remains open (TODO 4).

### 6. Integrate compiler, Bazel and bindgen tooling

- Done for the experimental scalar slice: the explicit `wasm` CLI step and
  opt-in `wasm_exports`/`NAME.wasm` Bazel target preserve x86 defaults, reject
  native flags and emit Wasm bytes rather than ELF/rattle_join. The CLI
  requires `--unproved`; no source-preservation verdict is advertised.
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

The source-to-Wasm differential test runs each call in two independent engines,
wabt's interpreter and V8, and in the AnTT model, and currently covers the
supported i32/u32 profile's wrapping arithmetic, strict addition under its
precondition, signed and unsigned division/comparison, bitwise operations,
shifts, one same-width signedness conversion, boolean results, direct calls,
branches, loops and nested exits. It explicitly rejects u8, u64 and unit-return
functions. Saturating casts, a broader conversion matrix, narrow-width
normalization and general module-validity proofs remain open. The pinned
Core 3.0 reference interpreter has also passed the 44 native-derived calls,
and its integer unit tests and 31 official suites pass with the persistent
Ubuntu toolchain. Official `.wast` assertions run separately in the AnTT model,
through an unproved translator whose decoding the model's decoder checks;
the present results are not a complete supported-profile verification.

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
