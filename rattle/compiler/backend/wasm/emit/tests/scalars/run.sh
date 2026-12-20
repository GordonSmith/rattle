#!/bin/bash
# Copyright 2026 Anthropic PBC
# SPDX-License-Identifier: Apache-2.0

# Makes MIR of the crate's source, compiles functions of it to one Wasm module, and runs each of them with wabt's
# wasm-interp, which is another implementation of Wasm. wasm-interp prints an i32 as unsigned. The native program
# makes the same calls, and each run's output has to match both it and the results written below.
set -euo pipefail
CRATE={crate} CRATES={crates} PATHS={paths} LISTING={listing} EMIT={emit} NATIVE={native} out=$TEST_TMPDIR
for tool in wasm-interp wasm-validate; do
  command -v "$tool" > /dev/null || { echo "this test needs wabt's $tool on the PATH"; exit 1; }
done

tar c --format=ustar --dereference --hard-dereference -T "$PATHS" > "$out/sources"
mapfile -t crates < "$CRATES"
library=$(sed -n 's|=library/.*||p' "$CRATES" | paste -sd,)
"$LISTING" mir --threads 8 --library-crates "$library" "${crates[@]}" < "$out/sources" > "$out/mir"

"$EMIT" "$CRATE" answer add twice larger grade is_even increment sum_to halve remainder shift \
  reinterpret negate unsigned_divide bit_mix unsigned_ge signed_shift nested_exit \
  < "$out/mir" > "$out/module.wasm"
wasm-validate "$out/module.wasm"

run() {
  local export=$1 arguments=()
  shift
  for value in "$@"; do arguments+=("--argument=i32:$value"); done
  wasm-interp "$out/module.wasm" --run-export="$export" "${arguments[@]}"
}
{
  run answer
  run twice
  run add 2 3
  run add 2147483647 1
  run larger 4294967291 3
  run larger 7 3
  for score in 0 1 2 3 9; do run grade "$score"; done
  run is_even 7
  run is_even 10
  run increment 41
  run increment 4294967294
  for n in 0 1 4 100 100000; do run sum_to "$n"; done
  run halve 4294967289
  run halve 2147483648
  run remainder 4294967286
  run shift 1 33
  run shift 3 31
  run reinterpret 4294967295
  run negate 2147483648
  run negate 5
  run unsigned_divide 10 3
  run unsigned_divide 4294967295 3
  run bit_mix 240 204
  run unsigned_ge 4294967295 7
  run unsigned_ge 7 4294967295
  run signed_shift 4294967288 1
  run signed_shift 4294967295 32
  run nested_exit 0 5
  run nested_exit 2 2
  run nested_exit 4 5
  run nested_exit 1 0
} > "$out/runs"
"$NATIVE" > "$out/native"
diff -u "$out/native" "$out/runs"
diff -u - "$out/runs" <<'END'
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
remainder(i32:4294967286) => i32:4294967293
shift(i32:1, i32:33) => i32:2
shift(i32:3, i32:31) => i32:2147483648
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
END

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
echo "passed"
