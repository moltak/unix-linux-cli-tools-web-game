# Repository instructions

## Project
- This repository hosts the Command Arcade: a static, dependency-free site served from `awk/`, whose root `awk/index.html` is a landing hub linking to four separate games.
- Games (each its own directory under `awk/games/`): `awk/` = AWK Quest (24-level MiniAwk game, HTML+CSS+data+interpreter inline), `lsof/`, `processes/` (kill & pkill), `services/` (systemctl & journalctl). The three command games share `awk/games/shared/engine.js` (quiz engine) and `shared/style.css`. There is no build system or package manifest.
- `awk/CNAME` is the custom-domain configuration (`awk-web-game.surge.sh`); preserve it unless the domain is intentionally changed.

## Coding rules
- Keep changes focused on the requested behavior and maintain the current dependency-free static-site structure unless a task explicitly calls for a migration.
- Keep English and Korean UI text in sync. New user-facing game text should be provided in both `ui.en`/`ui.ko` or each level's `mission`/`hints` objects, as appropriate.
- Preserve the existing level progressions, expected outputs, hint behavior, and scoring unless the task explicitly changes them. Do not merge command-game content into AWK Quest (or vice versa); games stay separate, new topics get a new directory plus a hub card.
- MiniAwk and the shared `run(command, world)` simulators are deliberately limited in-browser interpreters, not shells. Never execute submitted commands on a real system and never broaden them into arbitrary execution: each level runs against a fresh fixed world (process tables, services, logs), commands are matched against bounded whitelisted syntax, and every level ships a passing answer plus regression coverage for malformed/unknown inputs.
- Games are static pages: keep EN/KO mission and hint text in sync; engine DOM ids are relied on by `tests/engine-ui.test.cjs`.
- Avoid introducing external runtime dependencies or build artifacts without a demonstrated need. Keep browser-facing output escaped when rendered as HTML.
- Before changing interpreter/simulator behavior, inspect all relevant parsing/evaluation paths and add or update regression tests. Run `just test` (runs `node tests/awk.test.cjs`, `tests/arcade.test.cjs`, `tests/engine-ui.test.cjs`; each also runs standalone with `node`). Tests live in `tests/` at the repo root and must never be copied into `awk/`.
- Do not claim tests passed unless you actually ran them.

## Deployment rules
- The deployable site is the `awk/` directory; deploy only that directory, not the repository root.
- Use the repository's existing command `just deploy-awk` (which runs `surge` from `awk/`) for deployment. Do not substitute a different hosting target or change `awk/CNAME` without an explicit request.
- Deployment requires the Surge CLI and valid authentication in the deployment environment. If either is unavailable, report the blocker; do not claim a deploy succeeded.
- Run the available checks before deploying, review the exact changed files, and deploy only when the user requested deployment. After deployment, verify the published site/target before reporting success.
- Standing instruction (2026-11-15, user request): when a work task is finished, commit, push to `origin` (main), deploy with `just deploy-awk`, and post the live URL (https://awk-web-game.surge.sh) in chat. Verify the push exit code and the live URL (curl) before claiming success. This standing instruction replaces "push only when explicitly requested" for completed work tasks.
- The landing hub (`awk/index.html`) keeps a dated "Newly added · 방금 추가됨" list summarizing the most recently completed work (bilingual, 3-5 items); update it in the same change whenever games/features ship.
