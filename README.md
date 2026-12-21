# Rattle

Research preview. Not maintained and not accepting contributions.

> [!WARNING]
> Rattle is not security audited, so it should not be used for deployment or verification of untrusted or malicious code.

Rattle is a Rust-like, dependently-typed language with the following goals:

- **Correctness**: Rattle enables end-to-end verification of general-purpose programs, all the way down to their executable's bytes running on the target processor. It includes memory safety by default but scales up to functional correctness proofs of large systems, and it clearly states its assumptions on its environment.
- **Fast compilation**: Rattle aims for 10x faster debug builds than Rust and fast incremental builds, with less than 100ms from an edit to a binary in incremental mode.
- **Fast binaries**: Rattle is as expressive as Rust and is suitable for low-level systems programming, from OS kernels and drivers to language runtimes to distributed systems. It has a fully verified, self-hosted O3 backend that is competitive with LLVM O3.

We built Rattle to enable the development of high-performance, general-purpose programs with strong correctness guarantees and a relatively small trusted codebase. Our design of Rattle is intended to scale to large codebases and with increasing model intelligence, where smarter models can assist with mechanizing the proofs for increasingly complex implementations. We believe formal verification of programs is a critical technology for enabling the correct and secure development of software when LLMs write most code.

This repository contains several major artifacts:

| Folder | Contents |
|---|---|
| [`rattle/`](rattle/README.md) | The Rattle language: its compiler, program logic, standard library and examples |
| [`antt/`](antt/README.md) | AnTT, the dependent type theory and proof assistant in which contracts and proofs are written |
| [`x86-model/`](x86-model/README.md) | A formal model of x86 processors and Linux processes, in both Lean and AnTT |
| [`wasm-model/`](wasm-model/README.md) | An experimental executable AnTT model of an integer-only WebAssembly profile, with validation, execution and binary decoding |

## Overview

Rattle functions are annotated with `requires` and `ensures` contracts, which are expressed in AnTT. For example, this accessor of [a `Vec`](rattle/tests/programs/vec/vec/src/lib.rt) has no bounds check, since each caller proves that the index is in bounds.

```rattle
#[total]
pub fn at(&self, index: usize) -> &T
    requires { index < length self.now }
    ensures { specs.IsAt self.now index result.now }
{
    unsafe { &*self.buffer.as_ptr().add(index) }
}
```

Rattle has fully defined formal semantics on its MIR, the compiler's intermediate representation, and a function's contracts are lifted into proof obligations over its MIR. The compiler then lowers MIR into an x86 Linux executable via its verified backends, and each backend has to prove that it preserves the original program's semantics. Because the surface language does not currently have defined semantics, the frontend's compilation of Rattle source to MIR is trusted. 

The compiler itself is [bootstrapped directly from AnTT](rattle/README.md#bootstrapping). See [the threat model](rattle/docs/THREAT_MODEL.md) for more details.

The experimental [Wasm backend](rattle/compiler/backend/wasm/README.md) aims
to compile Rattle MIR to WebAssembly Core 3.0 and progressively prove that its
emitted modules preserve source behavior. Its current implementation and model
cover a limited integer/boolean subset; this does not amount to implementation
or verification of the full WebAssembly 3.0 specification.

### Wasm backend checklist

- [x] The compiler backend builds as a proof-checked Rattle library, with its
  crate-wide `never_panics` guarantee and allocation-only effect allowance.
- [x] Writer contracts specify the exact module header and byte/slice append
  behavior.
- [x] Unsigned `u32` LEB128 output is proved byte-for-byte for one through five
  bytes, including `u32::MAX`.
- [x] Signed `i32` LEB128 output is proved byte-for-byte across the complete
  signed i32 range and all five encoding widths.
- [x] Section writing is proved byte-for-byte for payload lengths through
  `u32::MAX`; the model proves decoding of the encoded section lengths.
- [x] The model decoder reads back the supported LEB128 encodings and section
  bytes as the values and payloads written.
- [x] General `module_bytes` serialization is connected to its shared byte
  specification; the general compiler contract carries that serialization
  result through for successful outputs.
- [x] The AnTT model defines executable integer, local, structured-control,
  module-validation, and direct-call semantics for its current profile.
- [x] Selected compiler body outputs have exact-byte and decoder proofs,
  including full-i32 constant returns, local-copy sequences, selected
  arithmetic bodies, a constant conditional, and fixed direct-call bodies.
- [x] A copy-only body theorem covers arbitrary finite copy sequences under
  explicit index/type premises, including source-to-control execution
  preservation.
- [x] Fixed two-i32-parameter wrapping add, subtract, and multiply shapes have
  compiler-output decode/validation results and model execution proofs for
  arbitrary inputs; their source/body/control compositions retain explicit
  read, typing, local-relation, and write premises.
- [x] A fixed constant-return compiler shape is connected to source execution,
  model validation, and model execution for every i32 bit pattern.
- [x] A fixed constant-conditional shape is connected to source/model
  execution for both valid Bool encodings (zero and one).
- [x] Direct-call fixtures have checked byte decoding, module validation, and
  model execution results. Narrow source-call theorems connect selected
  call-continuation and Wasm call-frame steps when the result relation is
  supplied as a premise.
- [x] An argument-bearing call fixture has checked one-argument emission/body
  decoding and model execution for any i32 argument. This is not yet a
  compiler-output-to-source-preservation theorem for that module.
- [x] The emitter implements a documented integer/boolean MIR subset with
  direct calls and structured control; unsupported cases are rejected
  explicitly. This implementation status is not a preservation proof.
- [x] The Wasm model's selected official/reference test runs and runtime tests
  pass for their stated coverage. Tests are not proof certificates.
- [x] (partial) Body decoding is proved for selected shapes, including
  constant returns, copy sequences, selected arithmetic, conditionals, and
  calls. The compositional theorem for **every** supported
  `emit_function_body` result remains to be proved.
- [x] (partial) General `compile_module` output is connected to its serialized
  byte specification, and fixed outputs are decoded and validated. The
  general decode result still assumes `bodies_decode`.
- [x] (partial) Source-to-Wasm value/local relations and preservation are
  proved for selected compiler shapes under explicit premises, including
  represented inputs, defined reads, typing, and writes.
- [x] (partial) Call proofs connect selected source-call continuations to
  module dispatch and caller-frame steps when function-index and result
  relations are supplied.
- [x] (partial) The AnTT model implements and checks an integer/boolean
  WebAssembly subset. This is progress toward, not completion of, full Core
  3.0 coverage.
- [x] (partial) Selected official/reference tests compare model behavior with
  external tools. These tests do not formally establish conformance to the
  normative specification.
- [ ] Prove compositionally that every supported emitted body decodes as its
  intended model code, removing `bodies_decode` from the general
  `compile_module` theorem.
- [ ] Prove that arbitrary successful `compile_module` output decodes to the
  intended module and that the module validates.
- [ ] Derive input/value relations for arbitrary well-typed supported calls,
  rather than requiring represented inputs as premises.
- [ ] Prove general source/MIR-to-Wasm preservation for supported assignments,
  arithmetic, conditionals, switches, blocks, loops, exits, returns, and their
  combinations, including the agreed behavior for faults and divergence.
- [ ] Derive source-callee to Wasm-function mapping and prove that each emitted
  callee body implements its source callee.
- [ ] Relate source `Call` effects and `reserve for_frame` behavior to Wasm
  argument setup, module dispatch, `CallFrame`s, result return, and caller
  continuation without assuming the result relation.
- [ ] Complete WebAssembly Core 3.0 (Wasm 3.0) feature coverage: specification,
  implementation, validation and execution model, binary handling, conformance
  suite, and proofs. This includes features beyond the current scalar profile,
  such as floating point, memory, tables/references, SIMD, threads/atomics, and
  other Core 3.0 capabilities.
- [ ] Formally connect the chosen normative Core 3.0 revision and its
  conformance cases to the model's semantics; selected reference-test results
  alone do not establish full-spec conformance.

See the [detailed backend proof status](rattle/compiler/backend/wasm/README.md),
the [Wasm model and test coverage](wasm-model/README.md), and the
[backend plan](WASM_BACKEND_PLAN.md). Full Core 3.0 coverage is broader than
the initial integer/boolean implementation milestone.

## Demos

### Rattle

- [A verified compiler](rattle/examples/exprc/README.md) from a small expression language to x86 executables. Its specification is just an interpreter, and its theorem is one line: when Linux loads and runs the bytes it emits, they print what the interpreter returns.
- [A verified zlib](rattle/examples/zlib/README.md) that decompresses whole files about 1.5x as fast as libdeflate, the fastest unverified library in our preliminary benchmark. Three implementations meet the same 500-line specification, and even the inline AVX-512 assembly is proved.
- [A verified ray tracer](rattle/examples/ray_tracer/README.md), proved from the physics over real numbers down to floating point, SIMD and threads. Its specification is proven to converge to the rendering equation, and the implementation is competitive with industry ray tracers on millions of shapes (preliminary).

### AnTT

- [Nearly all of Lean's Mathlib](antt/mathlib/README.md), as an AnTT library: over 230,000 theorems, translated and checked.
- [An existing Lean proof of the Generalized Riemann Hypothesis](antt/mathlib/README.md), based on Levent Alpöge's proof with Claude, and translated into 1.4 GB of AnTT proof terms and checked. The same checker that verifies your Rattle programs scales to research mathematics. Note that this proof has not been peer-reviewed yet.

### The formal x86 processor model

- [Linux boots on the model](x86-model/x86-examples/README.md), from reset to a shell on four processors. It can also boot a second Linux inside a virtual machine. The model is executable (in Lean) and complete enough to run a real kernel.
- [Full user-space applications](x86-model/x86-examples/README.md), such as GCC, Python, Java with its JIT, nginx and Doom run. Even Lean runs on the model, where it checks a proof about the model while running on the model.
- [A verified compiler for a small expression language in Lean](x86-model/x86-demo/README.md), the counterpart of the Rattle one, shows how to prove programs against the model.

### The experimental WebAssembly model

- [An executable integer-only model](wasm-model/README.md) covers `i32`/`i64` operations, traps, locals, structured control, direct calls and exported functions, with typed validation and a binary decoder for its restricted profile.
- [Compiler-to-model proofs](rattle/compiler/backend/wasm/README.md) connect byte writing and decoding, with validation and execution results for selected emitted module shapes. These are scoped results, not a fully verified Wasm backend.
- [Official test coverage](wasm-model/TESTS.md#official-test-files) records 1,524 passing assertions across 30 official test files, alongside invalid and malformed module checks and explicit counts of unsupported cases. These comparisons test the model; they do not prove equivalence to the full WebAssembly specification.

## Getting Started

- To write Rattle programs, [build the compiler](rattle/README.md#building-from-source) and read [the guide](rattle/docs/GUIDE.md).
- To learn AnTT, read [the primer](antt/docs/primer.md).
- To work with an AI model, give it [the two skills](skills). They follow the Agent Skills format, so you can copy them into your tool's folder of skills.
- To run binaries on the x86 processor model, follow [its build instructions](x86-model/README.md#building) and look at [the demo applications](x86-model/x86-examples/README.md).
- To check the experimental Wasm model and explore its supported profile, follow [its README](wasm-model/README.md). See [model test coverage](wasm-model/TESTS.md#official-test-files) for running official assertions in the model, or the [OCaml toolchain setup](wasm-model/README.md#reference-interpreter) and [reference-interpreter commands](wasm-model/TESTS.md#official-reference-interpreter) to run the upstream interpreter separately.

## Security considerations

[The threat model](rattle/docs/THREAT_MODEL.md) enumerates the trusted base, and lists known holes. [AnTT's README](antt/README.md#trusted-base) describes the proof checker's trusted base.

- AnTT and Rattle both have known holes, and there may be more. Please do not use either for production use cases.
- Bootstrapping the Rattle toolchain depends on AnTT, which is currently unverified, which then uses the Rust toolchain. Theorems about Rattle's compiler do not strictly carry over to the `rattle` executable since it statically links AnTT and musl.
- Our proofs end at a model of x86 and Linux, whose match with the real ones is tested, not proved. It makes assumptions about its environment, and nothing checks them at run time. For example, it assumes the processor and kernel have no bugs, no debugger is attached, and nobody (including the program itself) writes to its memory through `/proc`. See [the threat model summary](rattle/docs/THREAT_MODEL.md#the-machine) and the full lists of assumptions for [Linux](x86-model/x86-user/docs/CLAIM.md) and [the processor](x86-model/x86/docs/CLAIM.md).
- A check does not defend against hostile build files or forged caches. Do not share AnTT's or Bazel's cache with people or jobs that you do not trust.
- Rattle makes no guarantees for a program that's built without proofs.
- The scripts under `tools` and `tests` folders are for trusted input only.

## Open questions

- **Effects**: Contracts can say which system calls a function makes and whether it may panic or fail to terminate, but each statement has its own mechanism. Can we unify these with an effect system in the surface language?
- **Contract legibility**: How can we make contracts legible to human readers that aren't familiar with AnTT? And how can we design the "pit of success" for adopting formal methods?
- **Proving abort-freedom with stack and heap overflows**: Rattle's semantics model stack and heap overflows but currently don't provide a mechanism to rule them out. How should resource bounds look in contracts and get passed to the optimizing backend?
- **Proving liveness and constant time**: We can prove termination but can't show liveness or security properties around timing or side channels.
- **Proving FFI**: Calls to C take their declared contract as an axiom, and no theorem covers the resulting executable. Is there a way we can easily compose theorems across languages?
- **Rattle for kernel development**: Rattle is ideal for high assurance kernel development but needs a freestanding target, model of the hardware, and assembly stubs that don't conform to the calling convention.
- **More targets**: How should library crates be proven across multiple target architectures and operating systems? End-to-end verified compilation currently targets x86-64 Linux with no glibc; the experimental scalar Wasm backend and model do not yet have a general preservation theorem.
- **Scaling verification**: Rattle currently verifies a single userspace Linux process. How can it scale up to theorems for large distributed systems?
- **Incremental adoption**: How can we make it easy to incrementally adopt Rattle within an existing Rust crate graph as well as from other language ecosystems, like JavaScript, the JVM, and .NET?
- **Toolchain and package management**: Rattle currently assumes a monorepo-like setup driven by Bazel and doesn't provide any package registry.

## Acknowledgments

Rattle builds on decades of work from the programming languages community. We owe the most to:

- **Rust**: Rattle's syntax, type system, MIR, and standard library all follow Rust's, and our borrow checker follows Polonius. Our design for pinning comes from withoutboats's articles, especially Pinned Places (withoutboats, 2024).
- **RustBelt and its successors**: Our program logic builds on Iris (Jung et al., JFP 2018), RustBelt (Jung et al., POPL 2018), RustBelt Meets Relaxed Memory (Dang et al., POPL 2020), RustHornBelt (Matsushita et al., PLDI 2022), RefinedRust (Gäher et al., PLDI 2024) and its follow-up (Gäher et al., OOPSLA 2026), and Nola (Matsushita et al., PLDI 2025).
- **Semantics**: MIR's semantics draw on MiniRust, Miri (Jung et al., POPL 2026), Interaction Trees (Xia et al., POPL 2020), Choice Trees (Chappe et al., POPL 2023), and VIP (Lepigre et al., POPL 2022).
- **Termination and deadlock freedom**: We follow Deadlock-Free Channels and Locks (Leino et al., ESOP 2010), Modular Termination Verification (Jacobs et al., ECOOP 2015), and Ghost Signals (Reinhard et al., CAV 2021).
- **Verified compilation**: Our backend's proofs follow the papers on CompCert (Leroy, CACM 2009) and Concurrent CompCert (Cuellar et al., Princeton TR 2020), along with Sequential Reasoning for Optimizing Compilers under Weak Memory Concurrency (Cho et al., PLDI 2022).
- **Compilers and runtimes**: We take our approach to generics from Swift, many optimizations from LLVM, our compiler's data-oriented design from Zig, and our allocator's design from Mimalloc (Leijen et al., APLAS 2019).
- **Type theory**: AnTT implements Cartesian cubical type theory (Angiuli et al., MSCS 2021) with higher inductive types (Cavallo et al., POPL 2019). It draws on cooltt, redtt, Agda, and András Kovács's cctt and smalltt, and its libraries follow Lean and Mathlib.
- **Processor and memory modeling**: We implement a standard non-deterministic operational semantics that describe x86 processors. The instruction semantics are based on the Intel and AMD manuals, as well as on synthesis of observed experimental data, similar to Stratified Synthesis (Heule et al., PLDI 2016). We implement an x86-TSO memory model (Sewell et al., CACM 2010).

See [Rattle's related work](rattle/RELATED_WORK.md), [AnTT's sources](antt/docs/sources.md), and [the notices](NOTICE) for the full lists.

## License

Copyright 2026 Anthropic PBC

The code is under the [Apache License 2.0](LICENSE), except where a folder's `NOTICE` or license file says otherwise. [`NOTICE`](NOTICE) lists the notices for the work of others.
