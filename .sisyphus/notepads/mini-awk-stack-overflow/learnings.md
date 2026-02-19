
## Task 1: Baseline Reproduction (2026-02-19)

### Confirmed Bug
`evalExpr('sum', state)` triggers infinite recursion via `splitConcat`.

### Recursion Cycle
```
evalExpr(expr)
  -> splitConcat(expr)   [called at line 381 BEFORE variable lookup]
     -> evalExpr(identifier)  [splitConcat calls evalExpr for each identifier token]
        -> splitConcat(identifier)
           -> ... infinite loop
```

### Key Code Locations (awk/index.html)
- `evalExpr` line 381: `let cc = this.splitConcat(expr, state);` — called before var lookup
- `splitConcat` line 393: identifier branch calls `this.evalExpr(expr.slice(s, i), state)` — re-enters evalExpr

### Fix Direction
In `splitConcat`, the identifier branch should resolve variables directly from `state.vars`
instead of calling `evalExpr` recursively. Or, `evalExpr` should check for simple identifiers
BEFORE calling `splitConcat`.

### Evidence
See `.sisyphus/evidence/task-1-baseline-repro.txt`

## Task 2: Fix Applied (2026-02-19)

### Fix Applied
Moved bare identifier check `/^[a-zA-Z_]\w*$/` from line 385 to ABOVE the `splitConcat` call (line 381) in `evalExpr`.

### Change in awk/index.html
Before:
```
if (expr.startsWith('(') ...) return ...;
let cc = this.splitConcat(expr, state); if (cc !== null) return cc;
...
if (/^[a-zA-Z_]\w*$/.test(expr)) return state.vars[expr] !== undefined ? state.vars[expr] : 0;
```

After:
```
if (expr.startsWith('(') ...) return ...;
if (/^[a-zA-Z_]\w*$/.test(expr)) return state.vars[expr] !== undefined ? state.vars[expr] : 0;
let cc = this.splitConcat(expr, state); if (cc !== null) return cc;
...
```

### Verification Results
- `awk '{sum+=$1} END {print sum}'` on input `1\n2\n3\n4\n5` → output `15` (PASS)
- `awk '{x=$1; print x+1}'` on input `5` → output `6` (PASS)
- `awk '{print $1 $2}'` on input `hello world` → output `` (pre-existing failure, not caused by this fix)

### Key Insight
The fix is minimal: single identifier expressions now short-circuit before entering `splitConcat`.
`splitConcat` is only reached for multi-token expressions, breaking the infinite recursion cycle.

## Task 3: Regression Verification (2026-02-19)

### All Key Levels Pass
Ran automated regression tests on 7 test cases covering levels 17, 21, 22, 23 (key levels) and 1, 14, 18 (spot-checks).

### Results
- Level 17 (Sum Values): PASS - `{sum += $1} END {print sum}` → 100
- Level 22 (Column 2 Sum): PASS - `{sum += $2} END {print sum}` → 700
- Level 23 (Max Value): PASS - `{if ($1 > max) max = $1} END {print max}` → 73
- Level 21 (Header & Footer): PASS - multi-rule BEGIN/main/END → correct output
- Level 1 (Print All): PASS - basic `{print $0}` works
- Level 14 (Negate Pattern): PASS - `!/debug/` negation works
- Level 18 (Output Separator): PASS - `BEGIN {OFS=" | "} {print $1, $2}` works

### Stack Overflow Status
NO stack overflow detected in any test case. The fix from Task 2 is confirmed effective.

### Evidence
See `.sisyphus/evidence/task-3-regression.txt`
