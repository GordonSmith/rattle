# Working with this repository

Rattle is a Rust-like language whose contracts and proofs are written in AnTT, a proof assistant. Neither is Rust, Lean or Agda, so read the matching skill before you write any.

Before task-specific work in this repository, read every `skills/**/SKILL.md` file. Treat all repository skills as required context for every Copilot session, not only the skill matching the immediate task.

| To write | Read |
|---|---|
| Rattle code, contracts or proofs (`.rt` files, `specs/`, `proofs/`) | [skills/rattle/SKILL.md](skills/rattle/SKILL.md), then the one below |
| AnTT definitions or proofs (`.antt` files) | [skills/antt/SKILL.md](skills/antt/SKILL.md) |

When executing the Wasm backend plan, follow its
[continuation protocol](WASM_BACKEND_PLAN.md#continuation-protocol): resume at
the first incomplete TODO and keep working through the ordered checklist until
its completion criteria are met or every remaining step is specifically
blocked.

The compiler has to be [built from source](rattle/README.md#building-from-source) first, which takes hours. Check for `rattle/build/rattle` before you start that.

For Wasm backend or model work involving instruction semantics, binary
encoding, validation, or execution, consult
[T-Brick/lean-wasm](https://github.com/T-Brick/lean-wasm) as a comparative
reference for spec structure and edge cases. It is a Lean formalization, not
an AnTT proof dependency or authority for this repository's proof gate, and
its current sources contain unfinished proofs; use Rattle's own model and
checked proofs as the correctness basis.
