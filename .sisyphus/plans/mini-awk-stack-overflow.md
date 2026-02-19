# MiniAwk Stack Overflow Fix Plan (AWK Quest)

## TL;DR
> Fix `Execution error: Maximum call stack size exceeded` triggered by accumulator/END-style programs (e.g. `{sum+=$1} END {print sum}`) by removing an infinite recursion between `evalExpr()` and `splitConcat()` when evaluating bare identifiers like `sum`.

## Context
- App: `awk/index.html` single-file web AWK learning game.
- Symptom: sum/max/header-footer (BEGIN/END) style levels error with `Maximum call stack size exceeded`.
- Repro command (user): `awk '{sum+=$1} END {print sum}' numbers.txt`

## Root Cause (Confirmed)
- `evalExpr('sum', state)` causes infinite recursion:
  - `evalExpr()` calls `splitConcat(expr, state)` before handling bare identifiers.
  - `splitConcat()` sees an identifier token and calls `evalExpr()` on the same identifier again.
  - This loops forever (`evalExpr` -> `splitConcat` -> `evalExpr` ...), overflowing the call stack.
- Why it shows up on sum/max levels: END block prints a variable (`print sum`, `print max`), which evaluates a bare identifier.

## Work Objectives
- Make bare identifier evaluation (`sum`, `max`, etc.) return `state.vars[name]` (or 0) without recursion.
- Keep behavior for string concatenation (e.g. `print $1 $2`, `print foo bar`) working.
- Avoid broad interpreter refactors; change only the minimal parts needed.

## Verification Strategy
- Primary: automated regression by executing known-correct answers for key levels using `MiniAwk.execute()`.
- Secondary: run through the game UI for the affected levels.

Evidence outputs should be saved to `.sisyphus/evidence/` by the executor.

## Execution Strategy
- Single-file change in `awk/index.html` within `class MiniAwk`.
- Implement minimal fix + a small node/browser snippet to validate.

---

## TODOs

- [x] 1. Reproduce + lock in failing case (stack overflow)

  **What to do**:
  - Run `MiniAwk.execute("awk '{sum+=$1} END {print sum}' numbers.txt", "10\n25")` and confirm error contains `Maximum call stack size exceeded`.
  - Run a direct call equivalent: `evalExpr('sum', state)` where `state.vars.sum` exists, and confirm stack overflow happens pre-fix.

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: none

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Blocks**: Task 2, Task 3

  **References**:
  - `awk/index.html#L373` - `evalExpr()`
  - `awk/index.html#L388` - `splitConcat()`

  **Acceptance Criteria**:
  - Baseline repro documented (error + stack trace snippet captured).

  **QA Scenarios**:
  ```
  Scenario: Baseline repro
    Tool: Bash (node)
    Steps:
      1. Load MiniAwk class from awk/index.html in Node vm
      2. Run execute() for sum command
    Expected Result: error contains "Maximum call stack size exceeded"
    Evidence: .sisyphus/evidence/task-1-baseline-repro.txt
  ```

- [x] 2. Implement minimal fix: resolve bare identifiers before splitConcat

  **What to do**:
  - In `evalExpr()`, move the bare identifier check `^[a-zA-Z_]\w*$` ABOVE the `splitConcat()` call.
    - This ensures `evalExpr('sum')` returns `state.vars.sum` (or 0) and never calls `splitConcat()`.
  - Optional defensive tweak: in `splitConcat()`, if the whole expr is a single identifier token, return `null` (meaning "not a concat expression").

  **Must NOT do**:
  - Do not refactor parser/evaluator broadly.
  - Do not add new AWK language features.

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: none

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Blocked By**: Task 1
  - **Blocks**: Task 3

  **References**:
  - `awk/index.html#L381` - `splitConcat()` is called too early
  - `awk/index.html#L385` - identifier resolution currently happens too late
  - `awk/index.html#L388` - identifier path in `splitConcat()` re-enters `evalExpr()`

  **Acceptance Criteria**:
  - `evalExpr('sum', stateWithVars)` returns a value without throwing.

  **QA Scenarios**:
  ```
  Scenario: Identifier eval no recursion
    Tool: Bash (node)
    Steps:
      1. Create state with vars={sum:35}
      2. Call evalExpr('sum', state)
    Expected Result: returns 35, no error
    Evidence: .sisyphus/evidence/task-2-identifier-eval.txt
  ```

- [x] 3. Regression verification on key levels (17/21/22/23) + spot-check

  **What to do**:
  - Validate these level answer commands via `MiniAwk.execute()` using the level data strings:
    - L17: `awk '{sum += $1} END {print sum}' numbers.txt` => `100`
    - L22: `awk '{sum += $2} END {print sum}' sales.txt` => `700`
    - L23: `awk '{if ($1 > max) max = $1} END {print max}' temps.txt` => `73`
    - L21: `awk 'BEGIN {print "=== REPORT ==="} {print $1} END {print "=== END ==="}' team.txt` => expected block output
  - Spot-check a few non-END behaviors:
    - L1 print all
    - L14 negate pattern `!/debug/`
    - L18 BEGIN+OFS

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: none

  **Parallelization**:
  - **Can Run In Parallel**: YES (with UI smoke)

  **References**:
  - `awk/index.html` - level definitions for expected outputs

  **Acceptance Criteria**:
  - All listed commands return `{ output: expected }` and no error.

  **QA Scenarios**:
  ```
  Scenario: Run key level commands
    Tool: Bash (node)
    Steps:
      1. Execute each command against its input data
      2. Assert output equals expected
    Expected Result: all PASS
    Evidence: .sisyphus/evidence/task-3-regression.txt
  ```

---

## Final Verification Wave
- Run all affected level answer commands (17, 21, 22, 23) and a small sampling of earlier levels.
- Confirm no stack overflow and exact output match.

## Commit Strategy
- One commit: `fix(mini-awk): stop infinite recursion on identifier eval`

## Success Criteria
- No `Maximum call stack size exceeded` for any of: sum, max, BEGIN/END levels.
- Level 17/21/22/23 accept the hint "Answer" commands.
