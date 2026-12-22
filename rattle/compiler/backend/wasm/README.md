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

## Current proof boundary

Every successful function-body emission now has a complete decoder witness,
composed through all supported expression, statement, call and nested-control
paths. It includes arbitrary u32 local counts and indices, signed i32 constants,
boolean-parameter normalization, and the function end. `compile_module.general`
constructs the decoded body-code list and proves complete module decoding
without an assumed `bodies_decode` premise.

The adapter carries this evidence from the actual input units.
`compiled-frontend-and-wasm-callee-selected-at-index` derives source-program
selection and decoded Wasm function/type selection at the same index.
Successful emission also derives write bounds for every retained local prefix.
`compiled-frontend-trimming-preserves` proves equality of actual selected source
functions' `run_function` trees before and after trimming; for an instantiated
original context that can start, their full denotations are equal, including
frame/table reservations.

Every successful operand emission now carries source-indexed lowering and a
semantic proof for copies and supported i32/u32/bool constants. Actual call
emission carries arbitrary argument-list lowering, arity, callee identity and
exact call/store bytes. `compiled-frontend-call-arguments-enter` composes this
with actual frontend selection, argument execution, source frame/table
reservation and Wasm callee-frame setup. Argument representation, stack order,
extraction and typing are derived. Decoded local counts and initialized frame
capacity are tied to the selected definition.

Operand rvalues and assignments retain their lowering witness.
`emitted-operand-assignment-simulates` relates the actual encoded assignment
to source execution and two module-aware steps, deriving the related updated
locals and unchanged capacity under explicit source-definedness, typing and
destination bounds. General local lookup and successful-copy index bounds
are also proved.
`emitted-operand-assignment-types` constructs a static `BasicTyping` witness
under explicit copy/destination type lookups. The model proves that these
typed basic prefixes preserve continuation validation across arbitrary
signatures, enclosing labels and result types; general body/module validity
still requires the remaining lowering cases.

Wrapping i32 add/subtract/multiply also carry actual source-indexed operand and
opcode witnesses, including arbitrary supported constants and local indices.
Their exact expression fragments simulate in three basic steps, and the
assignment composition proves source execution and four module-aware steps
with related post-state locals and unchanged frame capacity under explicit
destination type and capacity bounds. The defined-source assignment theorem
derives the operand reads and result typing instead of assuming them.
Actual strict i32 add/subtract/multiply emission now carries the same exact
instruction witnesses; its assignment simulation derives agreement with
wrapping execution only for defined source results, preserving strict overflow
semantics. Argument-list and arithmetic typing compose through arbitrary
continuations. Other rvalue forms and
structured-body simulation still need their general proofs.
Boolean NOT now has corresponding source-indexed emission, exact decoding,
canonical result and static-typing proofs for arbitrary supported operands;
its defined-source assignment composition takes three module-aware steps and
preserves related locals, deriving the operand read and result typing while
retaining explicit destination type and capacity bounds.
Boolean AND/OR/XOR/equality/inequality have matching actual emission
witnesses, canonical-value proofs, exact assignment decoding, four-step
module-aware assignment simulation from defined source evaluation, and
compositional static typing.
Signed and unsigned integer AND/OR/XOR also have actual opcode/operand
witnesses, exact encoded assignment fragments, four-step defined-source
assignment simulation and static typing. The source `LocalsTyped` invariant
is derived at parameter initialization and preserved by successful writes;
the shared assignment simulation carries that preservation. Actual operand
emission proves its source type lookup, allowing typed reads and canonical
i32/u32 interpretations to be derived for subsequent operator proofs.
Signed and unsigned integer comparisons now carry actual opcode/operand
witnesses, exact encoded assignment fragments, four-step defined-source
assignment simulation and compositional static typing. These proofs use
source-local typing and actual operand type lookups to derive canonical
integer operands. Strict and wrapping add/subtract/multiply likewise have
shared i32/u32 emission witnesses and four-step defined-source assignment
simulations, reusing checked modular arithmetic facts while retaining the
source strict-overflow check.
Integer NOT and strict i32 negation also have actual constant/operand-order
witnesses and four-step defined-source assignment simulations, retaining
strict negation's overflow check. Exact and truncating casts from represented
scalars to i32/u32 carry actual operand-only emission witnesses and two-step
defined-source assignment simulations. Exact casts retain their source fit
check; boolean inputs use their canonical representation. These assignment
prefixes reuse the shared compositional static-typing proofs.
Cross-signedness saturating casts retain the actual four-operand order and
comparison/select suffix, with exact encoding, six-step defined-source
expression simulation, seven-step assignment simulation and static typing.
Same-type saturating casts have operand-only witnesses and two-step assignment
simulation. These results cover every supported scalar cast form locally;
they do not yet provide the general structured-body simulation.

All supported signed/unsigned division and remainder modes now retain actual
emission witnesses and have defined-source expression/assignment simulation,
including divisor-zero and strict-overflow exclusions derived from source
evaluation. Wrapping signed division's twelve-instruction comparison/select
sequence has exact encoding and a thirteen-step assignment simulation: the
selected divisor avoids the Wasm MIN/-1 trap and preserves the wrapped source
quotient. Its actual assignment prefix also has compositional static typing.
Strict/wrapping i32/u32 shifts likewise retain actual opcodes,
operand order and independently typed counts. Their four-step assignment
simulations prove modulo-width counts, including negative wrapping counts,
and arithmetic right-shift rounding, without dropping strict count checks.
The model's public `ControlRuns` traces now lift to module execution through
`control-runs-lift-to-module`, preserving arbitrary saved callers and
structured control frames for non-stuck traces. Calls use the separate module
dispatch rules, not `control-step`.

The model's `Control.StructuredTyping` now composes basic-prefix typing with
blocks, loops, conditionals, in-scope branches, returns and direct calls.
Its continuation-preserving theorem handles live and unreachable validation;
its function theorem includes an implicit final result without a `return`
instruction. `Module.StructuredTyping` derives complete call signatures and
validates arbitrarily many typed functions, including mutually recursive
calls, then assembles module validity under valid exports. These model
theorems require structural typing witnesses: successful backend emission
does not yet derive them for every body.

Actual call emission now proves static argument and destination typing.
The writer derives complete call signatures from parameter counts and
decoded codes; the adapter derives the selected callee's signature when
composing emitted calls with structured continuations. Actual exits now
compose their retained depth metadata with static branch typing and a
one-step module simulation through related source and synthetic frames.
Nested returns retain their actual operand/return emission via `emit_return`,
with exact encoding, structured typing and two-step module simulation under
arbitrary saved callers. The emitted instruction sequences are unchanged.

`Assignments.AssignmentLowering` unifies the scalar assignment families in
one source-indexed inductive relation. Its shared theorem composes their
actual emission witnesses with exact encoding, source statement execution,
module execution and preservation of related, typed locals under arbitrary
callers, frames and continuations. This theorem still takes a lowering
witness; successful emission does not yet construct that unified witness
for every source assignment.

General source-to-decoded-code execution refinement and generated-module
validation remain open. Callee-result correspondence is still a premise in
general call dispatch; `source-call-and-module-dispatch-derives-writes` now
derives caller writes and post-call local correspondence from typing,
representation and a destination bound. The public
`related-call-answer-resumes-caller` theorem preserves arbitrary saved caller
control frames, operand-stack tails, result types and continuations while
deriving the corresponding writes; it still assumes a represented callee
result. Byte decoding and
source-to-source trimming equality do not establish that missing simulation.

## Checked contracts and narrower compositions

The backend is proof-checked as a Rattle library during its Bazel build, with a
crate-wide `never_panics` guarantee and allocation-only effect allowance. Its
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
The model's decoder, in `wasm-model/src/Decode.antt`, is proved to read the
bytes of each width of `push_u32` and `push_i32`, followed by any others, back
as the number written, and the bytes of each width of `write_section` back as
the section of its payload.
Operand copies also have a checked byte contract when their local index is below
128. The named `copy_decodes` clause also proves that the model decodes those
bytes as `local.get` at that index, with any following bytes; its decoder lemma
is `decodes-one-byte-local-get`. Direct-call instruction emission has a checked byte contract for function
and local indices below 128. `emit_function_body` proves success, exact bytes,
and complete model decoding for a nullary i32 constant return across the full
32-bit range, including all five signed-LEB widths for positive and negative
values. It also proves a direct-call case: a nullary call to function index
zero, assigned to the sole i32 local and returned.
At the instruction level, `emit_operand` and `emit_rvalue` expose decoder
results for nonnegative i32 constants across the one- through five-byte
signed-LEB ranges; `emit_rvalue` now covers negative constants in all five
widths as well. `emit_assignment` composes both sign ranges with a `local.set`
decoder step for a single constant assignment to local 0. The separate
fixed-shape assignment/return contracts also decode negative constants. These
are reusable instruction-level and fixed-shape facts. The general encoding
contracts separately compose arbitrary successful function-body statements.
Signed-LEB byte correctness is proved for every i32 value, but this remains a
serialization/emission result rather than a general MIR-to-Wasm preservation
theorem. Section lengths above `u32::MAX` are outside the current
section-length contract.
`module_bytes` proves exact bytes for two nullary i32 definitions, the second
exported as `main`, including the existing `[0, 63]` fixture and a first body
containing the signed-LEB encoding of `-1`; its serialization contract also
handles any one-byte negative immediate from `0x40` through `0x7f`.
Its `general` contract covers any definitions: if the first number of each
layout is its definition's parameter count, the bytes of each `Ok` that it
returns are `module-bytes`, from the spec
[`shared-model/src/ModuleBytes.antt`](shared-model/src/ModuleBytes.antt), of
the number of functions, the definitions' parameter counts and export names,
and the bodies; that each payload is shorter than 2^32 bytes; that every byte
is below 256, since each payload is a `&[u8]`; and that the export names are
UTF-8 as the model reads them, since it calls `as_bytes` on each, which
ensures that a string is UTF-8. `passes-utf8` in
[`proofs/Writing.antt`](proofs/Writing.antt) shows that Rattle's test of UTF-8
passes only what the model's takes. Under it, `push_u32`
states its bytes as that spec's `u32-bytes`, and `write_section` as its
`section-bytes`. The crate's `logic` target mounts that spec as `backend` and
the Wasm model as `WasmModel`, so contracts can name the model's decoder.
`compile_module`'s own `general` contract passes the clause on: the bytes of
each `Ok` that it returns are `module-bytes` of the number of its definitions,
their parameter counts and export names, and some bodies, as many as the
definitions. With the model's `decodes-written-module`, it also proves that
`decode-module` reads those bytes as `written-module` of the definitions'
parameter counts and export names and the bodies' codes. It constructs the
per-body decoder evidence itself. For a one-i32-local function that assigns a constant and returns
that local, `emit_function_body` and `compile_module` now prove complete body
and module decoding, validation, and execution for all nonnegative constants
and all negative constants through the five-byte signed-LEB range. The
parsed-body composition relates these decoded modules to the source assignment
and return under explicit read and typing premises; the compiler's module
guarantees establish its decoded-module premise for this fixed body shape.
Runtime tests check exact emitted bytes at negative width boundaries.
These validation/execution guarantees remain shape-specific; general body
decoding is proved independently. `emit_function_body` also proves one
two-parameter constant-assignment/return body for any destination among the
two i32 parameters and one i32 local. For one-byte nonnegative constants, it
emits exact bytes and proves complete body decoding; the corresponding model
module validates and returns the constant for arbitrary two-i32 inputs.
`compile_module` now proves that the matching single-definition output decodes
to that module, validates, and executes with the same result; it also exposes
the emitted body's decoder fact. A parsed-body source simulation composes those
decoder facts with source execution under explicit read and typing premises.
An uncached runtime test checks exact output for all three destinations. This
remains one fixed validation/execution shape. `emit_function_body` also proves one
assignment-then-return body
shape: for no parameters, one i32 local, and wrapping addition of two copied
locals with indices below 128, it emits exactly
`[1, 1, 0x7F, 0x20, left, 0x20, right, 0x6A, 0x21, 0, 0x20, 0, 0x0B]`.
The model decodes this exact sequence as the two local reads, `i32.add`,
`local.set 0`, `local.get 0`, and function end. The general `decoded` clause now
covers every successful function body. Its loop invariant composes
assignments, calls, conditionals, switches, blocks, loops and returns, while
retaining the older fixture-specific facts. A second checked
body contract covers a no-parameter function that calls definition 0, stores
the result in local 0, and returns it; it proves the emitted body decodes as
the corresponding model code. The copied-local wrapping-addition body also
has a checked decoder result for arbitrary one-byte local indices. Both
nonnegative and negative one-byte i32 constant returns also have checked body
decoder results. These narrow body-decoding results do not discharge the
general premise. The nullary direct-call shape now also proves indexed body
decoding for any matching definition at a single-byte function index, provided
the selected definition is the least same-ID match. This checked contract
connects `emit_call`'s selected index to the call immediate and decodes the
complete call/local-set/local-get/return body. It remains a single body shape,
not the general per-definition decoder required by `compile_module`.
An uncached runtime test also puts the caller before its callee in the
definition list and checks that the emitted call immediate is index 1.
`emit_call` additionally proves exact bytes for the one-i32-argument copied
local case: `local.get 0`, `call 0`, and `local.set 1`. A one-parameter
function body now proves the corresponding complete bytes,
`[1, 1, 0x7F, 0x20, 0, 0x10, 0, 0x21, 1, 0x20, 1, 0x0B]`, and the model
decodes them as local read, direct call, result write, local read, and function
end. This remains a fixed one-argument copied-local shape, not a general
call-operand or function-body decoder theorem. The model validates a
corresponding two-function module and proves that its exported caller
executes with any i32 argument, enters the callee, stores the result, and
returns it. The model decoder also proves the one-local identity callee's
body bytes decode to its modeled local read, and `emit_function_body` proves
that a parameterized identity callee with one i32 local emits those bytes.
`WasmModel.Writer` now also proves that the model writer's complete two-body
argument-call module bytes decode to that module, validate, and return any
supplied i32 argument. The checked
`compile_module.i32_argument_call_decodes` clause now proves the actual
compiler output for the matching two-function MIR fixture decodes to that
module, validates, and returns any supplied i32 argument. Its compiler loop
invariant tracks the two `(1, 1, 2)` layouts and both emitted bodies; this is
still a fixed fixture, not a general body-decoding theorem.
`compiled-i32-argument-call-source-module-dispatch-preserves` now packages the
source caller/callee and module frame simulation with an explicit premise that
the compiled bytes decode to this model; the compiler clause above establishes
that premise for the fixture. The fixed identity-callee theorem derives source
call runnability and result-type checking from the concrete i32 result and
typed input, rather than assuming those two facts. Under an explicit
caller/callee context equality, the one-argument composition derives the source
caller write from that typed input and proves the corresponding Wasm local
update. The two-argument composition derives both its source write and Wasm
target-local update from context equality, first-argument typing, and the
represented call result. These remain fixture-specific results; source/Wasm
input relations, source call resolution, and general call/frame simulation are
not derived.
The emitter also proves the fixed body
`[1, 1, 0x7F, 0x20, 0, 0x20, 1, 0x10, 0, 0x21, 2, 0x20, 2, 0x0B]` for a
two-i32-parameter caller that passes both copied parameters and returns the
call destination; the model decoder reads it as two local gets, a direct call,
a local set, a local get, and function end. A separate two-parameter model
module is proved to decode, validate, and return the first supplied i32 after
the caller stores the result. For the matching fixed MIR shape,
`compile_module` also proves both function layouts and exact emitted body
sequences; its `two_i32_argument_call_decodes` clause proves the complete
output decodes to that module, validates, and returns the first input for both
supplied i32 arguments. This remains a fixed-shape case and does not generalize
body decoding. `compiled-two-i32-argument-call-source-module-dispatch-preserves`
likewise carries the compiler module-decoding premise alongside the parsed
source call, callee result, caller-frame write, and export execution.
For a constant Bool condition with one constant-i32 return in each arm,
followed by a top-level constant-i32 return, `emit_function_body` proves the
exact complete function-body bytes and that the model decodes them as its
structured `if` followed by the result and function end. The nested arm returns
use explicit Wasm `return` instructions; the top-level return emits only its
value because the function end returns that result. `emit_conditional` and
`emit_statements` separately prove their exact instruction suffixes. The
bounds and parser reads are explicit premises. This fixed shape does not
discharge `bodies_decode` for arbitrary `emit_function_body` or
`compile_module` output, and does not prove source/Wasm execution
correspondence for arbitrary conditional bodies.
`WasmModel.Writer.bodies-decode-append` composes decoding evidence for
concatenated body/code lists, but it does not prove that the emitter's
individual function-body outputs decode.
For this one-function shape, a `compile_module` clause proves the exact module
bytes, that they decode to the corresponding `written-module`, and that the
decoded module passes `validate-module`.
`Composition.constant-if-return-source-module-preserves-zero` and `...-one`
additionally prove that the parsed source body returns the selected constant
for conditions zero and one. The successful read of that selected constant
derives its source/Wasm value relation and composes it with execution of the
same `written-module`; `constant-if-return-written-module` identifies it with
the module used by the source simulation. These fixed-shape results connect
compiler output, decoding, and source/model execution for conditions zero and
one. `compiled-constant-if-return-source-module-preserves-zero` and
`...-one` package the compiler-byte decode premise with the source run,
explicit model-module validation, `run-export` execution, and selected-value
relation. They still do not establish preservation for arbitrary bodies. The
`compiled-constant-if-return-source-module-preserves-condition` result
proves that `condition < 2` yields exactly the zero/one Bool cases and provides
the corresponding preservation results for each case.
`WasmModel.Module`
also validates and executes a one-function model module with this code and
one zero-initialized local; its `main` export returns zero. Separately, the
model's writer theorem proves that the complete bytes in the shared
`backend.ModuleBytes` specification decode as that module.
`compile_module`'s checked `assignment_return_decodes` clause now proves that
the actual output for a one-function `main` containing `x = x + x; return x`
decodes to the fixture.
The checked `two_parameter_assignment_return` and
`two_parameter_assignment_return_decodes` clauses extend this bridge to one
exported `main` with two i32 parameters and a separate result local:
`result = parameter0 + parameter1` (wrapping), followed by returning local 2.
The layout is `(2, 1, 3)` and the exact body is
`[1,1,0x7F,0x20,0,0x20,1,0x6A,0x21,2,0x20,2,0x0B]`.
Actual compiler output decodes to the model's
`wrapping-add-two-parameters-module`, which validates and returns the wrapping
sum for arbitrary inputs in six model steps. Checked cases include signed and
unsigned overflow; a runtime test checks the complete `main` module bytes.
`Representation.antt` also proves the initial local relation for arbitrary
represented parameter lists and zero-initialized additional locals, leaving
unassigned source locals unconstrained. Constructing represented arguments
from arbitrary well-typed calls, general body preservation and control/call
simulation remain unproved. At the source-call seam,
`Composition.antt` proves that a source call emits its operation and that,
given a related i32 answer and successful writes, its continuation updates
the related local. The model's `execution-step-enters-prepared-call` separately
proves that a successfully prepared module call enters the selected callee.
`execution-step-enters-i32-function` derives that entry from explicit
function-index and function-type lookup facts, and now generalizes the
argument-stack extraction and typed-argument premises for i32-returning
callees. `WasmModel.Writer.written-module-indexed-lookups` proves that at any
selected list position, `declared-from` preserves the corresponding function
body and type index, while `function-types` preserves the parameter count.
`WasmModel.Writer.written-module-indexed-decoded-function` composes that
per-position body-decoding fact with the type and function lookups at the same
module index. The general `compile_module` success contract now exposes an
`EmittedBodyOrder` witness, proved by the zipped body-emission loop invariant.
Its indexed lemmas recover the definition/body pair at an arbitrary position.
`source-and-wasm-callee-selected-at-ordered-index` combines that witness with
the least-match lookup proof and `bodies_decode` to derive source selection,
body decoding, and Wasm type/function lookup at the same index. Successful
compilation now supplies its body-decoding premise; general source/module call
simulation remains open. The adapter's checked `from_units` contract connects actual
`Unit`/`PackedFunction` flattening, first-ID selection, supported-variable
prefix trimming, and ordered definition construction to `codegen.program_of`
of the input units. Each selected definition retains its original source
function's ID, signature, generics, entry, and body; only the specified
trailing-variable prefix trim changes its function record. The success witness
also carries the backend's module-byte equation, constructed body-code list,
unconditional module decoding, definition/body order and local-write bounds.
`frontend-and-wasm-callee-selected-at-ordered-index` combines those facts with
body decoding to derive actual source-program lookup and Wasm type/function
lookup at the same selected definition position. Unlike the backend-only
theorem, it does not substitute a program constructed from the chosen
definitions. The new compiled-output specialization obtains all decoder
premises from that success witness. Trimming now preserves the selected source
function's body tree and runnable-entry denotation; source/Wasm execution
simulation remains a separate obligation.
`WasmModel.Encoding.EncodedSequence` preserves arbitrary decoded continuations,
including delimiters and suffixes. Its composition lemmas and writer-extension
relation cover all supported expression and statement paths. The actual body
and module loops retain and complete those witnesses. Untyped select is
deliberately restricted to i32 operands in the model's supported profile.
`source-function-enter-reserves-frame` now proves generically that, when a
source function is selected by `Program.functions`, `Program.enter` begins
with `reserve for_frame` and continues with that function's table setup and
denotation. `source-call-and-module-dispatch-preserve` composes this source
frame entry with the caller's source call effect, module callee-entry step,
and caller-frame result write for related parameter lists. It still assumes
no generic arguments and successful source/module lookup and stack-extraction
premises; the callee ID and module index are distinct.
The generic composition also exposes a `run_body` equation for an arbitrary
explicit source continuation after the call; it does not relate that body to
the Wasm caller's remaining control sequence.
It does not derive that mapping from compiler output, nor prove that the
selected module body implements the source callee or returns a related result.
Changing the compiler decoder clause
to claim the old nullary module is rejected by the proof gate.
`nullary-direct-call-source-frame-simulation` specializes this seam to the
fixed emitted two-function fixture: it pairs the source call operation and
its answer continuation with the model's concrete callee-entry step and the
two-step caller-frame resumption that writes the returned i32. The source and
module result relation remains an explicit premise, and the theorem does not
derive the selected callee body from MIR.
`compiled-direct-call-operation-preserves` packages the fixed two-function
direct-call fixture's byte-decoding premise with the source call node and
continuation and the model module's validation and exported six-step
`run-export` result. Its caller supplies the relationship between the source
call answer and the module's returned value. The new
`compiled-nullary-direct-call-source-frame-preserves` theorem connects that
premise to a parsed MIR constant-return callee: it derives the source
`run_function` result and source/Wasm value relation, then combines them with
the caller's source call effect, module callee-entry step, and caller-frame
resumption. It exposes the source call operation and its answer continuation.
The compiler's direct-call fixture supplies its decoded-module premise.
`call-followed-by-return-exposes-invocation` proves that
`run_body` sequences the call's answer continuation into a return of the
destination local, and `call-followed-by-return-answer-preserves` reduces the
selected answer branch to the expected source return under the successful
write premise; the copy-local read is derived from the update. These source-side sequencing lemmas do not connect that continuation to
module-aware call execution. `compiled-direct-call-and-return-preserves` packages the source
call-and-return body with the fixed module's decoding, validation, and
exported execution result, and includes the model's exact export start and
first call-entry states. For the fixed constant-return callee, its source
constant read now derives the i32-width bound, source typing, and relation
between the source value and module result from a successful read, alongside
function-lookup, runnability, result-checking, and successful local-write
premises; its `run_function` result is exposed explicitly. The new frame
composition relates the caller's module dispatch and result write to this
source callee result for the fixed fixture. The MIR source
function is no longer assumed to be a separately constructed syntax value:
`one-return-body-meaning` derives the body meaning from the parsed MIR return,
and `one-return-function-meaning` derives the source function through
`Rattle.mir.specs.Items.function_of`. The composition still assumes the
`Program.functions` entry equals that mapped MIR function. The included
`Program.enter` result exposes `reserve for_frame` with a continuation
returning that source value; the composition does not interpret the
reservation. The generic dispatch theorem now exposes that reservation beside
the Wasm call-frame push, but does not equate their subsequent execution
states. It proves the
caller's invocation matches the one passed to `Program.enter`, and binding
that entry into the caller continuation yields the reservation node with the
source value supplied to the continuation. This is still only the fixed
constant-return fixture, not a general source-call/module execution
simulation.
For the argument-call fixture, `Composition.antt` additionally derives the
identity callee's source function from its parsed MIR body and proves
`run_function` returns its parameter. Its `Program.enter` theorem exposes the
frame reservation and parameter result. The fixed caller composition proves
the source `Call` operation, its call-then-return continuation, the Wasm
callee-entry step, the two-step caller-frame result write, and the model's
seven-step exported result for any related i32 input. It still assumes source
call resolution, the `Program.functions` index-0 lookup, runnability and
result-checking, and related argument/local states. For the one- and
two-argument fixtures, caller/callee context equality and typed inputs derive
the source writes, and the represented results derive the Wasm local updates.
The generic dispatch theorem still requires write correspondence explicitly.
It does not derive the MIR-to-module function-index mapping or prove a semantic
correspondence between `reserve for_frame` and Wasm call-frame setup. The
`compiled-i32-argument-call-source-module-dispatch-preserves` theorem now
accepts and returns the module-decoding premise established by the compiler
clause above, while keeping the source-side assumptions explicit. The caller's
two parsed MIR statements are now shown to mean exactly a call to function 0
with local 0, followed by a return of local 1, and the dispatch composition
includes the `run_body` equation for that parsed body. It also retains the full
post-call continuation: two model steps resume the caller and write the callee
result to local 2, leaving the caller's `local.get 2` pending; two further
steps read that local and finish the caller with the same i32 value. The source
write premise determines the Wasm locals used by this final return. This is
still a fixed fixture. It derives the invocation identity from the callee's ID
and empty generic arguments, then binds the proved `Program.enter` reservation
into the source caller continuation. General compiler definition/body order
and conditional ordered-index selection are now composed into
`source-call-and-module-dispatch-preserve-from-ordered-index`. That theorem
still assumes `bodies_decode`, source result/value correspondence, and the
existing call/frame premises. Actual successful compilation now supplies body
decoding and frontend-program selection; general source/module callee-body
simulation remains unproved.
The missing function-index bridge is not a mismatch of identifier types:
`FunctionId` and MIR `ItemId` are both represented by natural numbers.
`Rattle.mir.specs.Items.function_of` maps an individual MIR function to source
syntax, and `find_function_index` searches definitions by that numeric ID, but
`Composition.antt` now constructs a source `Program` whose function map selects
`function_of` from the ordered MIR definition list.
`find-selected-definition-at-first-index` proves that when a definition is
the first same-ID match at a list position, both the list search and
constructed `Program.functions` select that exact source function. Its
hypotheses now match a strengthened `find_function_index` success contract:
it proves that no earlier definition has the selected ID. `emit_call` carries
this least-match witness alongside its emitted index and selected definition.
`source-and-wasm-callee-selected-at-shared-index` composes it with the source
`Program` map and writer's indexed-decoding lemma, deriving the source function
and decoded Wasm function/type lookups at the same position. This bridge still
requires explicit definition/layout/body alignment and `bodies_decode`
evidence. `source-call-and-module-dispatch-preserve-from-shared-index` consumes
that bridge to derive the source and module lookup premises for call/frame
dispatch. It still needs alignment, body-decoding, and source-result evidence
from its caller; the compiler's general success witness now provides alignment
and body decoding, but not general source-result correspondence.
The generic
`source-call-and-module-dispatch-preserve` theorem no longer assumes that the
source callee ID equals the Wasm function index: it takes source-map and module
function lookups independently. It still assumes both lookups rather than
deriving them from the compiler's definition list.
The same checked output-to-model bridge now covers wrapping subtraction:
`two_parameter_sub_assignment_return_decodes` proves that a `main` with two
i32 parameters, one result local, `result = parameter0 - parameter1`, and a
return of local 2 decodes to `wrapping-sub-two-parameters-module`. The model
proves validation and six-step execution for arbitrary inputs, including
underflow. `Decode.antt` also proves that the complete local-declaration and
instruction bytes for a copied-local subtraction assignment followed by a
return decode as the corresponding instruction sequence, for local indices
below 128. This remains a fixture-level composition, not a general MIR
simulation.
`validate_function` proves the counts for any successful layout, plus exact
layouts for a nullary i32 function, a function with one i32 local, and two i32
parameters plus one i32 local.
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
modules and executes. A separate checked compiler clause composes the actual
negative-range output with that decoder, validation, and six-step execution
result; together with the positive-range clause, the complete one-byte fixture
range has a checked module-level correspondence with the model. The model's
general decoder, `decode-module`, is proved to read these bytes the same way.
The uncached `wasm_run` test also checks compiler output at runtime. These are
fixture-level connections, not general MIR-to-Wasm preservation or module
validity proofs.

[`proofs/Representation.antt`](proofs/Representation.antt) starts a source/model
state relation for signed and unsigned i32 values, canonical booleans, and
assigned locals. Its parametric proofs connect source local reads to Wasm
`local.get`, preserve the relation under successful local updates, and connect
a source local return to two Wasm control steps. Unassigned source locals impose
no value requirement on Wasm's initialized locals. These local simulation
lemmas do not establish general body, call, or emitter preservation.
Wrapping i32 addition is also related directly: Rattle's
`binary_value` result and the Wasm model's `i32.add` result preserve
`ValueRelated`, and the model step is proved for arbitrary locals and stack
tails. For one MIR assignment from two copied i32 locals, `run_statement` is
proved to update the source locals, while the corresponding `local.get`,
`local.get`, `i32.add`, `local.set` steps preserve `LocalsRelated`. The proof
assumes the operand reads and types and a successful target local write. This
assignment's `emit_rvalue` case now has a checked byte contract: when it
successfully emits wrapping i32 addition over two copied locals with indices
below 128, it appends `[0x20, left, 0x20, right, 0x6A]`. This connects the
assignment's arithmetic emission to exact bytes. For the narrower function
shape with no parameters and one i32 local, `emit_assignment` proves the full
bytes `[0x20, left, 0x20, right, 0x6A, 0x21, 0]` for a successful assignment to
local zero. The decoder proves these bytes, followed by any suffix, read as
`local.get left`, `local.get right`, `i32.add`, and `local.set 0`. Together with
the new assignment-then-return body contract, decoder theorem, and combined
source/model simulation, this establishes that narrow body's
byte-to-instruction-to-state connection under the stated read/type/write and
initial-local-relation premises. The body invariant explicitly proves the
assignment transition and remaining return parse. This still does not prove
whole-body preservation for other MIR shapes. The proof gate rejects a changed
local index and a changed decoding opcode.

Wrapping i32 subtraction has a parallel, narrower proof slice:
`Representation.antt` relates source subtraction evaluation and assignment to
the model's `i32.sub` step and local update, with reads, typing, and successful
write premises stated explicitly; it also composes the assignment with a
source return and the corresponding Wasm control steps. `emit_rvalue` proves
the copied-operand bytes `[0x20, left, 0x20, right, 0x6B]`; `emit_assignment`
proves the full
`local.get`, `local.get`, `i32.sub`, `local.set` bytes for two i32 parameters,
one i32 local, and indices below 3. `Decode.antt` proves the opcode and
instruction-sequence decoding. The model proves that the matching
two-parameter subtraction module validates and executes for arbitrary inputs,
including underflow and a signed-range result; `Writer.antt` proves the literal
module bytes decode to it. An uncached runtime test checks that the compiler
emits those exact bytes for assignment followed by return. The checked
`compile_module.two_parameter_sub_assignment_return_decodes` clause connects
this fixture to that validated model module.

Wrapping i32 multiplication also has a `ValueRelated` proof, source
assignment/Wasm local-state simulation, and exact copied-operand emission
contracts: `emit_rvalue` proves the `i32.mul` opcode `0x6C`, while
`emit_assignment.two_i32_parameter_mul_decodes` pairs the complete
local-get/local-get/i32.mul/local-set bytes for the two-parameter/one-local
layout with checked decoding of each instruction. The simulation still assumes
the source operand reads and types and the successful Wasm local write; it is
not yet composed into a whole-body compiler theorem. `emit_function_body` now
also proves exact bytes and complete body decoding for that copied-local
multiplication assignment followed by return, with two i32 parameters and one
i32 local. This proves that the body bytes decode as the expected model
`function-code`. The emitter now proves the same complete-body decoding for
two-parameter wrapping-add and wrapping-sub assignment/return bodies for all
local indices below three. The fixed two-parameter addition and subtraction
`compile_module` clauses also connect their exact serialized output to the
corresponding valid, executing model modules. The fixed multiplication
`compile_module` clause now proves
that its actual serialized output decodes as the multiplication model module
and that the module validates and executes with wrapping multiplication for
arbitrary i32 inputs, including overflow. The model also proves that its
complete literal bytes decode to that module. The
`Composition.compiled-wrapping-mul-assignment-return-preserves` now composes
the parsed MIR body, exact emitted body bytes, complete body decoding, source
`run_body`, six Wasm control transitions, and returned-value relation under
explicit read, type, local-relation, and write premises. Its result now also
includes an exact equality showing that the corresponding two-parameter model
module's `run-export` returns the very value produced by the body simulation.
`Composition` proves uniqueness of related i32 encodings and uses it to
connect the body result to the module's actual execution result. The same
composition is proved for wrapping addition and subtraction. It remains
conditional on the body's explicit premises and applies to these fixed
modules; it is not a general theorem for arbitrary `compile_module` output.
Corresponding `compiled-wrapping-add-assignment-return-preserves` and
`compiled-wrapping-sub-assignment-return-preserves` theorems now establish the
same conditional body-level composition for wrapping addition and subtraction.
The compiler also proves a broader parameterized multiplication case:
`two_i32_parameter_mul_assignment_return_local_decodes` covers any destination
and operand locals below three for the two-parameter/one-local assignment and
return shape. The actual module bytes decode and the corresponding parameterized
module validates and executes for arbitrary i32 arguments, reading the selected
arguments or zero-initialized local as required by the indices. This remains a
shape-specific result, not a decoder witness for every successfully emitted
supported body. `indexed-wrapping-mul-body-result-is-module-result` now
connects the conditional source-body result to execution of this parameterized
module when the source result is related to the product and the selected local
reads match the module's two arguments and zero-initialized local. It is still
a conditional, shape-specific composition and does not establish a general
source/module simulation.

`emit_function_body` proves complete body decoding for i32 constant returns
across all five signed-LEB immediate widths, including every negative i32 bit
pattern. For negative values, checked arithmetic bridges the emitter's
signed/modulo/floor-division formulas to the model's negative LEB readers.
These particular clauses are constant-return guarantees; the general `decoded`
postcondition independently covers every successful function body. Neither is
a general execution-preservation theorem.
`Composition.constant-return-body-preserves` conditionally connects a decoded
constant-return body to source `return constant` behavior and the execution of
the corresponding `written-module`, given a successful source read. The proof
derives source typing, the i32-width bound, and the source/Wasm value relation
from that read. Checked `compile_module` clauses now prove exact module bytes,
complete decoding, validation, and execution for one exported, nullary i32
function returning any 32-bit constant, partitioned by signed-LEB width. This
remains a narrow validation/execution case; it does not connect arbitrary
compiled source bodies to the model's execution.

For an i32 constant assignment followed by returning that local,
`Representation.constant-i32-assignment-return-local-simulates` now proves
the source assignment and return equations, all four Wasm control steps
(`i32.const`, `local.set`, `local.get`, and function end), and preservation of
`LocalsRelated`. `Composition.constant-i32-assignment-return-local-parsed-body-simulates`
connects those facts to the parsed MIR body and its decoded code. The source
read, typing, initial-local relation, successful target write, and body decoder
remain explicit premises; this does not prove that the general emitter produces
the body.

Structured-control decoding now composes blocks, loops, if/else (with or
without an explicit else), and arbitrary-width branch indices with an
enclosing continuation. The nested control emitters preserve the incoming
source-label stack on success and error. The checked `emit_exit` helper
selects the requested source label, emits and decodes the calculated `br`
depth, and leaves the writer unchanged on rejection.
`Representation.ControlStacksRelated` distinguishes source-label frames
from Wasm-only frames; its selection theorem proves that the emitted numeric
depth resolves to the corresponding source-label frame at arbitrary nesting
depth. The exit-step theorem combines that selection with source exit
evaluation and a Wasm control step. Maintaining this relation through
arbitrary compiled bodies remains part of the general simulation obligation.

[`proofs/Composition.antt`](proofs/Composition.antt) proves a whole-body
simulation for any finite sequence of copy assignments followed by a local
return. Given related initial locals, matching type/local counts and
source-side defined reads and well-typed destinations, it derives successful
target local writes and a finite trace of actual `control-step` transitions,
and relates the returned values. The sequential three-assignment swap case
checks that reads see preceding writes. This theorem does not yet connect
the complete body to module validity or cover nested control and calls.

At the emitter boundary, `emit_assignment` now proves that in a function with
two i32 parameters and one i32 local, a successful copy assignment appends
`local.get source; local.set destination` for any source and destination below
three. Its checked decoder clause proves that both emitted instructions decode
to the corresponding model instructions. This matches each copy step in
`Composition.copy-code`, and `emit_function_body` now proves exact bytes and
instruction decoding for any finite sequence of these assignments followed by
a local return, when all local indices are below three.
`Composition.copy-instructions-decode` decodes the instruction sequence to
that same control sequence, and `copy-instructions-decode-code` proves that
the complete local-declaration-plus-instructions body decodes as the modeled
function code. `copy-statements-body-of` identifies the parsed MIR body with
the source `copy-body`; `copy-sequence-preserves` composes that identity,
complete body decoding, the source-to-control-step simulation, and model
control-code and one-function module validation for the three-i32-local
layout. This proves validity of the corresponding model module; it does not yet
generalize to arbitrary compiler-produced modules. A copy-sequence
specialization of `compile_module` now proves that its serialized bytes decode
to this model module and that the module validates. The new
`compiled-copy-sequence-preserves` theorem composes that compiler-output
decoding fact with the parsed-body identity, source simulation, and model
validation result. Its strengthened preservation tuple also constructs a
`CopyLocalExecution` witness from arbitrary related i32 locals.
`compiled-copy-sequence-executes` composes that witness with module execution:
it relates the source body's result to `run-export` on the decoded one-function
module. The caller supplies the input representation (two i32 arguments and
the module's zero-initialized local), explicit source-definedness and typing
premises, and the compiler-output decoding premise. The model validation lemma
requires every referenced local to have i32 type; the composition derives that
from the checked index bounds. This end-to-end result remains limited to the
copy-only shape and does not prove decoding for every supported body or general
validation of generated modules.

The main compiler's explicit `wasm` step and the separate `wasm_emit` driver
share the proof-checked [`emit/adapter`](emit/adapter). The main step requires
`--unproved`; neither entry point certifies MIR-to-Wasm preservation. See
[`emit/README.md`](emit/README.md) for the whole-program MIR format, export
selection and the opt-in Bazel target. Its end-to-end test compares both entry
points' bytes, runs wabt, V8 and the AnTT model, and compares results with native
code. It can additionally run the pinned OCaml reference interpreter via
`WASM_REFERENCE`; the [persistent toolchain setup](../../../../wasm-model/README.md#reference-interpreter)
and [31-suite reference run](../../../../wasm-model/TESTS.md#official-reference-interpreter)
are documented alongside the model. Native compilation remains the default.

The encoder is not connected to a compiler-correctness theorem. Backend and
model tests check supported shapes, bytes, and abstract Wasm execution; they do
not prove MIR-to-bytes semantic preservation.
