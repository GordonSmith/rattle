#!/bin/bash
# Copyright 2026 Anthropic PBC
# SPDX-License-Identifier: Apache-2.0

# Makes MIR of the crate's source, compiles functions of it to one Wasm module, and runs calls of them in two other
# implementations of Wasm: wabt's wasm-interp, and V8 in Node. Both print an i32 as unsigned. The native program makes
# the same calls, and each engine's output has to match both it and the results written below. Then the AnTT Wasm
# model has to finish each call with the native program's result.
set -euo pipefail
CRATE={crate} CRATES={crates} PATHS={paths} LISTING={listing} EMIT={emit} NATIVE={native} CALLS={calls}
COMPILER={compiler}
MODULE={module} ANTT=$PWD/{antt} LAY_OUT={lay_out} LAYOUT=({layout}) MODEL={model} TRANSLATE={translate}
out=$TEST_TMPDIR
for tool in wasm-interp wasm-validate wasm-objdump wat2wasm node; do
  command -v "$tool" > /dev/null || { echo "this test needs $tool on the PATH"; exit 1; }
done

exports=(answer add twice larger grade is_even increment sum_to halve remainder shift reinterpret negate
  unsigned_divide bit_mix unsigned_ge signed_shift nested_exit)
tar c --format=ustar --dereference --hard-dereference -T "$PATHS" > "$out/sources"
mapfile -t crates < "$CRATES"
library=$(sed -n 's|=library/.*||p' "$CRATES" | paste -sd,)
"$LISTING" mir --threads 8 --library-crates "$library" "${crates[@]}" < "$out/sources" > "$out/mir"
if [[ -n "$MODULE" ]]; then
  cp "$MODULE" "$out/module.wasm"
else
  "$EMIT" "$CRATE" "${exports[@]}" < "$out/mir" > "$out/module.wasm"
fi
if [[ -n "$COMPILER" ]]; then
  export_args=()
  for name in "${exports[@]}"; do export_args+=(--wasm-export "$name"); done
  "$COMPILER" wasm "$out/mir" --crate-name "$CRATE" --output "$out/cli.wasm" --unproved "${export_args[@]}"
  cmp "$out/module.wasm" "$out/cli.wasm"
fi
wasm-validate "$out/module.wasm"

# The named functions are the module's first functions, exported in order. What they call isn't exported.
wasm-objdump -x -j Export "$out/module.wasm" | sed -n 's/^ - func\[\([0-9]*\)\] .* -> "\(.*\)"$/\1 \2/p' \
  > "$out/exports"
diff -u <(for index in "${!exports[@]}"; do echo "$index ${exports[index]}"; done) "$out/exports"

# Each line is an export and its arguments, with each i32 unsigned, since wasm-interp takes no negative numbers.
cat > "$out/calls" <<'END'
answer
twice
add 2 3
add 2147483647 1
larger 4294967291 3
larger 7 3
grade 0
grade 1
grade 2
grade 3
grade 9
is_even 7
is_even 10
increment 41
increment 4294967294
sum_to 0
sum_to 1
sum_to 4
sum_to 100
sum_to 100000
halve 4294967289
halve 2147483648
halve 4294967295
remainder 4294967286
remainder 2147483648
shift 1 33
shift 3 31
shift 1 32
reinterpret 4294967295
negate 2147483648
negate 5
unsigned_divide 10 3
unsigned_divide 4294967295 3
bit_mix 240 204
unsigned_ge 4294967295 7
unsigned_ge 7 4294967295
signed_shift 4294967288 1
signed_shift 4294967295 32
nested_exit 0 5
nested_exit 2 2
nested_exit 4 5
nested_exit 1 0
nested_exit 1 4294967295
nested_exit 4294967295 3
END
while read -r -a call; do
  arguments=()
  for value in "${call[@]:1}"; do arguments+=("--argument=i32:$value"); done
  wasm-interp "$out/module.wasm" --run-export="${call[0]}" "${arguments[@]}" < /dev/null
done < "$out/calls" > "$out/wabt"
node "$CALLS" "$out/module.wasm" < "$out/calls" > "$out/v8"
"$NATIVE" > "$out/native"
diff -u "$out/native" "$out/wabt"
diff -u "$out/native" "$out/v8"
if [[ -n "${WASM_REFERENCE:-}" ]]; then
  node - "$out/module.wasm" "$out/native" <<'JS' > "$out/reference.wast"
const fs = require('fs');
const [, , modulePath, nativePath] = process.argv;
const bytes = fs.readFileSync(modulePath);
console.log('(module binary "' + Array.from(bytes, b => '\\' + b.toString(16).padStart(2, '0')).join('') + '")');
for (const line of fs.readFileSync(nativePath, 'utf8').trim().split('\n')) {
  const call = /^(\w+)\((.*)\) => i32:(\d+)$/.exec(line);
  if (!call) throw new Error(`Invalid native output: ${line}`);
  const args = call[2] ? call[2].split(', ').map(arg => {
    if (!/^i32:\d+$/.test(arg)) throw new Error(`Invalid argument: ${arg}`);
    return `(i32.const ${arg.slice(4)})`;
  }).join(' ') : '';
  console.log(`(assert_return (invoke "${call[1]}" ${args}) (i32.const ${call[3]}))`);
}
JS
  "$WASM_REFERENCE" "$out/reference.wast"
else
  echo "reference interpreter not configured; set WASM_REFERENCE to also check it"
fi
diff -u - "$out/wabt" <<'END'
answer() => i32:42
twice() => i32:84
add(i32:2, i32:3) => i32:5
add(i32:2147483647, i32:1) => i32:2147483648
larger(i32:4294967291, i32:3) => i32:3
larger(i32:7, i32:3) => i32:7
grade(i32:0) => i32:0
grade(i32:1) => i32:1
grade(i32:2) => i32:1
grade(i32:3) => i32:2
grade(i32:9) => i32:3
is_even(i32:7) => i32:0
is_even(i32:10) => i32:1
increment(i32:41) => i32:42
increment(i32:4294967294) => i32:4294967295
sum_to(i32:0) => i32:0
sum_to(i32:1) => i32:1
sum_to(i32:4) => i32:10
sum_to(i32:100) => i32:5050
sum_to(i32:100000) => i32:705082704
halve(i32:4294967289) => i32:4294967293
halve(i32:2147483648) => i32:3221225472
halve(i32:4294967295) => i32:0
remainder(i32:4294967286) => i32:4294967293
remainder(i32:2147483648) => i32:4294967294
shift(i32:1, i32:33) => i32:2
shift(i32:3, i32:31) => i32:2147483648
shift(i32:1, i32:32) => i32:1
reinterpret(i32:4294967295) => i32:4294967295
negate(i32:2147483648) => i32:2147483648
negate(i32:5) => i32:4294967291
unsigned_divide(i32:10, i32:3) => i32:3
unsigned_divide(i32:4294967295, i32:3) => i32:1431655765
bit_mix(i32:240, i32:204) => i32:252
unsigned_ge(i32:4294967295, i32:7) => i32:1
unsigned_ge(i32:7, i32:4294967295) => i32:0
signed_shift(i32:4294967288, i32:1) => i32:4294967292
signed_shift(i32:4294967295, i32:32) => i32:4294967295
nested_exit(i32:0, i32:5) => i32:0
nested_exit(i32:2, i32:2) => i32:4
nested_exit(i32:4, i32:5) => i32:2
nested_exit(i32:1, i32:0) => i32:0
nested_exit(i32:1, i32:4294967295) => i32:2
nested_exit(i32:4294967295, i32:3) => i32:2
END

# model.mjs decodes the module into the model's terms, and writes a theorem for each call: that the model validates
# the module and finishes the call with the native program's result; and one, emitted-decodes, that the model's decoder
# reads the module's bytes as those terms. antt checks them. sum_to 100000 takes about 2.5 million of the model's steps.
# The theorems say only what the model does on these calls, and that model.mjs copied the module's bytes isn't checked.
"$LAY_OUT" "$out/tree" "${LAYOUT[@]}"
node "$TRANSLATE" "$out/module.wasm" "$out/tree/calls" 3000000 std=../antt/lib "WasmModel=../$MODEL" < "$out/native"
theorems=$(grep -c '^pub call-' "$out/tree/calls/src/Calls.antt")
[[ $theorems == $(wc -l < "$out/calls") ]] || { echo "expected a theorem for each call, not $theorems"; exit 1; }
grep -q '^pub emitted-decodes :' "$out/tree/calls/src/Calls.antt" || { echo "expected a decoding theorem"; exit 1; }
(cd "$out/tree" && "$ANTT" check --no-cache calls/src) > "$out/antt" 2>&1 || { cat "$out/antt"; exit 1; }

# The source fixtures do not generate MIR's wrapping signed division. Check its
# select-based lowering through the translator, decoder, validator and executor.
cat > "$out/select.wat" <<'END'
(module
  (func (export "choose") (param i32 i32 i32) (result i32)
    local.get 0 local.get 1 local.get 2 select)
  (func (export "divide") (param i32 i32) (result i32)
    local.get 0
    i32.const 1
    local.get 1
    local.get 0 i32.const -2147483648 i32.eq
    local.get 1 i32.const -1 i32.eq
    i32.and select i32.div_s))
END
wat2wasm "$out/select.wat" -o "$out/select.wasm"
cat > "$out/select.calls" <<'END'
choose 13 29 0
choose 13 29 1
choose 13 29 4294967295
divide 2147483648 4294967295
divide 4294967289 3
divide 7 4294967293
END
node "$CALLS" "$out/select.wasm" < "$out/select.calls" > "$out/select.actual"
diff -u - "$out/select.actual" <<'END'
choose(i32:13, i32:29, i32:0) => i32:29
choose(i32:13, i32:29, i32:1) => i32:13
choose(i32:13, i32:29, i32:4294967295) => i32:13
divide(i32:2147483648, i32:4294967295) => i32:2147483648
divide(i32:4294967289, i32:3) => i32:4294967294
divide(i32:7, i32:4294967293) => i32:4294967294
END
node "$TRANSLATE" "$out/select.wasm" "$out/tree/select_calls" 100 std=../antt/lib "WasmModel=../$MODEL" \
  < "$out/select.actual"
(cd "$out/tree" && "$ANTT" check --no-cache select_calls/src) > "$out/select.antt" 2>&1 \
  || { cat "$out/select.antt"; exit 1; }

# What the backend doesn't support fails the whole module, and says so.
refuses() {
  local expected=$1
  shift
  if "$EMIT" "$CRATE" "$@" < "$out/mir" > "$out/refused.wasm" 2> "$out/error"; then
    echo "expected $* to be refused"
    exit 1
  fi
  grep -qxF "$expected" "$out/error" || { cat "$out/error"; exit 1; }
  [[ ! -s "$out/refused.wasm" ]] || { echo "expected $* to emit no module"; exit 1; }
}
refuses "error: the Wasm backend can't compile these 1 functions: UnsupportedMir" widen
refuses "error: the Wasm backend can't compile these 2 functions: UnsupportedMir" answer widen
refuses "error: the Wasm backend can't compile these 1 functions: UnsupportedMir" narrow
refuses "error: the Wasm backend can't compile these 1 functions: UnsupportedMir" unit
refuses "error: the MIR has no function \`$CRATE::missing\`" missing
refuses 'error: `answer` is exported twice' answer answer

if [[ -n "$COMPILER" ]]; then
  cli_refuses() {
    local output_state=$1 expected=$2
    shift 2
    printf 'keep existing output\n' > "$out/refused.wasm"
    if "$COMPILER" "$@" --crate-name "$CRATE" --output "$out/refused.wasm" > "$out/stdout" 2> "$out/error"; then
      echo "expected the CLI to refuse $*"
      exit 1
    fi
    grep -qxF "$expected" "$out/error" || { cat "$out/error"; exit 1; }
    if [[ $output_state == kept ]]; then
      diff -u <(printf 'keep existing output\n') "$out/refused.wasm"
    else
      [[ ! -e "$out/refused.wasm" ]] || { echo "expected no output on compilation failure"; exit 1; }
    fi
  }
  cli_refuses kept 'error: this step'"'"'s executable has no verdict, so it needs `--unproved`' \
    wasm "$out/mir" --wasm-export answer
  cli_refuses kept 'error: `wasm` needs one whole-program MIR file and at least one `--wasm-export`' \
    wasm "$out/mir" --unproved
  cli_refuses kept 'error: `wasm` needs one whole-program MIR file and at least one `--wasm-export`' \
    wasm "$out/mir" "$out/mir" --unproved --wasm-export answer
  cli_refuses kept 'error: only `wasm` takes `--wasm-export`' \
    mir "$out/mir" --wasm-export answer
  cli_refuses kept 'error: `wasm` doesn'"'"'t take `--processor`' \
    wasm "$out/mir" --unproved --wasm-export answer --processor x86-64
  cli_refuses kept 'error: only `build`, `object` and `verdict` take `--fuel`, `-O3` or `--baseline`' \
    wasm "$out/mir" --unproved --wasm-export answer -O3
  cli_refuses removed "error: the MIR has no function \`$CRATE::missing\`" \
    wasm "$out/mir" --unproved --wasm-export missing
  cli_refuses removed 'error: `answer` is exported twice' \
    wasm "$out/mir" --unproved --wasm-export answer --wasm-export answer
  cli_refuses removed "error: the Wasm backend can't compile these 1 functions: UnsupportedMir" \
    wasm "$out/mir" --unproved --wasm-export widen
  printf 'invalid MIR\n' > "$out/invalid.mir"
  cli_refuses removed "error: the input isn't a file of MIR" \
    wasm "$out/invalid.mir" --unproved --wasm-export answer
fi
echo "passed"
