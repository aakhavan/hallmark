# Batch 7: rename governor → Hallmark (sections 51–58)

*Written by Claude on 27 Nov 2026 for the factory (steps H1–H5), from Amir's rename prompt (`claude/hallmark-rename-prompt.md` in the Turing College project). Batch 6 (X1–X3) is merged; `main` is at `d4866ff`. Step ids start with H (Hallmark); `.factory/state.json` holds no H step.*

**This batch is a rename only.** No behaviour changes, with two thin exceptions the names need: a `python -m hallmark` help dispatcher (there is no top-level CLI today, §54) and reading the old names for backward compatibility (§55).

**Roles.** Implementer `cursor-grok`, reviewer `claude-me-opus`; only H5 has a human gate. *Effort:* the factory's profile schema (`factory/src/factory/config.py`, `Profile`: tool, model, family, account, active_until, enabled, allow_same_family, bare, review_budget_usd) has no effort or reasoning key. For Cursor the reasoning level is part of the model id, so `cursor-grok` runs exactly as `%USERPROFILE%\.factory\agents.yaml` defines it. If that model id is not the highest-reasoning Grok variant, Amir changes it there (one line); this batch does not touch `agents.yaml`.

## 51. Rules for the whole batch

1. **Rename only.** If something unrelated looks broken, write it in `docs/rename/notes.md` and move on.
2. **Every hit has one class** (§53): (a) `rename`, (b) `history`, (c) `manual`.
3. **History files are never edited.** History paths (a fixed list; acceptance enforces it): `docs/capstone/**`, `docs/adr/**`, `docs/design/**`, `evaluation/**`, `NOTES.md`, `NOTES-archive.md`, `PLAN.md`, `PROVENANCE.md`, `plan/**`, `plan*.yaml`, `_launch_batch*.ps1`, `_finish_batch*.ps1`. The factory appends to `NOTES.md` as usual. The single "Formerly called governor" line goes in the README (§56), not into history files. The `capstone-submitted` tag stays as it is.
4. **Frozen files stay byte-identical.** Everything under `evaluation/` (golden sets, `FROZEN.sha256`, `FROZEN_CAPSTONE.sha256`, reports, logs). Every prompt file under the package's `prompts/` and `certified_prompts/` folders moves with the package but keeps its exact bytes (`evaluation/reports/PROMPTS_FROZEN.sha256` pins them by file name). In `knowledge/*.yaml` only comment lines may change: the parsed YAML must stay identical, because certified templates are hashed (`template_sha256`).
5. **Things that live outside the repo keep working** (class c): Postgres schemas and roles (`dev_governor`, `governor_build`, `governor_ask`, `governor_deploy`, `governor_admin`, `governor_analyst`, `governor_finance_admin`, `governor_certified`, `governor_gaps`, `governor_published`, the `*_local` passwords), Docker volumes that hold data (`governor-data`, `governor_pgdata`), the target repos (`olist-dbt` and the other `*-dbt` / `*-governor` folders next to this repo) with their generated `profiles/profiles.yml` and `<target>/governor/` folder, Amir's Windows `GOVERNOR_*` user env vars, the Slack app config, MCP client configs, the GitHub repo name, folder names on disk, and anything outside this repo that runs `python -m governor…`.
6. **Persisted names keep their names.** Database tables and columns, SQLite tables (for example `governor_finished_threads`), JSON keys and file names in run state, event field names in run logs and recorded demos, browser `localStorage` keys (for example `governor-console-theme`). Rename only what is code-internal or shown to people. A persisted name that stays goes in the inventory as `manual` with the note "persisted".
7. **Tests.** Every test that passes in the baseline (§53) still passes. A renamed test keeps its id under the exact substitution governor→hallmark, Governor→Hallmark, GOVERNOR→HALLMARK (in file names, class names, test names and Vitest titles). A test that is no longer collected counts as a failure.
8. **Look past grep.** Watch for string-built names (`"gov" + "ernor"`), f-strings, case variants, URL paths, logger and metric names, JSON fixtures, snapshot files, Dockerfile `WORKDIR`/`USER`, CI cache keys, console route names, React Flow node types, `window` globals, and env var names read through helpers or held in constants.
9. **Repo rules hold** (`AGENTS.md`): agents never commit, push, branch or stash; never read `.env`; never touch other repos (`olist-dbt`, `factory`, `lineage-lab`, the target folders).

## 52. Names (decided; apply, do not reopen)

- Product **Hallmark**. Python package `hallmark` (`src/hallmark`), distribution `hallmark`, CLI `hallmark`.
- Modules keep their plain names under the new package. Today that means `hallmark.core`, `hallmark.build` (the agentic medallion builder; certification stays `hallmark.build.certify`, since it is not its own package today), `hallmark.ask` (governed natural-language answers, including the MCP servers `hallmark.ask.mcp_server` and `hallmark.ask.mcp_certified`), `hallmark.eval`, `hallmark.api`, `hallmark.integrations.console` (the web console's API), `hallmark.integrations.slack`. There is no triage module in this repo. No module is split, merged or renamed beyond the package.
- In prose: "Hallmark Build", "Hallmark Ask", "Hallmark Console".
- One-line description (README top, `pyproject` description, console where a tagline fits):
  > Hallmark — an agentic data platform: agents build a governed medallion warehouse from raw tables, people approve each step, and business users get answers only from certified data.
- Env vars `HALLMARK_*`; Slack `/hallmark`; Docker image `hallmark` (`hallmark:local`); console package `hallmark-console`; React Flow node type `hallmark`.

## 53. H1: inventory and test baseline (no code changes)

**A hit** is either
- a line in a tracked or untracked-but-not-ignored text file that matches `governor` case-insensitively: exactly what `git grep -I -n -i --untracked -e governor` prints; or
- a file path (`git ls-files -co --exclude-standard`) that contains `governor` case-insensitively, recorded with line `0`.

Files under `docs/rename/` are not part of the universe.

**`docs/rename/inventory.csv`** has the header `path,line,class,note` and one row per hit. `class` is `rename`, `history` or `manual`. History rows may use `*` as the line to cover every hit in that file. `*` is allowed only for history paths, and `NOTES.md` must be one `*` row. Rules:
- `history` if and only if the path is a history path (§51.3). Code, tests, configs and current docs are never history.
- `manual` for anything in §51.5 and §51.6, with a short note ("DB role", "persisted", "target repo", "Windows env").
- A line that mixes a rename with a kept name (for example `${GOVERNOR_PG_PASSWORD:-governor_local}`) is `rename` with a note that starts with `partial:` and names what stays.
- `rename` for everything else.

**`docs/rename/inventory.md`** is the human view. In its first 15 lines it has exactly this counts line, with numbers that match the CSV (a `*` row counts every hit it covers):

`rename: N · history: N · manual: N · total: N`

Then a short table per top-level folder (hits by class), and a section `## Manual` listing every class-(c) item in plain words (at least the DB schemas/roles, the target repos and their `profiles.yml` env names, the Windows env vars, the Slack slash command, the MCP client config, the Docker volumes, and external callers of `python -m governor…` such as Airflow DAGs or other repos, where the repo shows them).

**`docs/rename/baseline.json`** records the test baseline before any rename. Write it with the locked helper (it unsets every `GOVERNOR_*`/`HALLMARK_*` var for the run, as the acceptance scripts do):

`uv run python plan/accept/_rename.py baseline docs/rename/baseline.json`

It holds, for `tests`, `tests/build` and `tests/integrations`, the ids of passing tests and the skipped/failed counts (from JUnit XML), and the passing Vitest titles of the console. The baseline must have no failures. If it does, stop and say which.

Also create `docs/rename/notes.md` (start with "No unrelated issues so far." if there are none).

## 54. H2: package and imports

1. `git mv src/governor src/hallmark` as one move, so history follows the files.
2. Every import, module path string and `-m` command: `src/`, `tests/`, `scripts/`, `fixture/*.py`, `apps/streamlit/`, `airflow/`, `testbed/*.py`, `Dockerfile`, `docker-compose.yml`, `langgraph.json`, `pyproject.toml`. This includes `uvicorn hallmark.api.app:app` and `python -m hallmark.core.harvest`. Test files and test names that contain governor are renamed with the exact substitution (§51.7). Logger names follow the package (`hallmark.…`).
3. `pyproject.toml`: `name = "hallmark"`, the one-line description (§52), `packages = ["src/hallmark"]`, and `[project.scripts] hallmark = "hallmark.__main__:main"`. Regenerate `uv.lock` with `uv lock` (no other dependency changes).
4. `src/hallmark/__main__.py` (new, small): `python -m hallmark --help` (and the `hallmark` script) prints the product line and the entry points that exist today. List them from the code; do not invent commands: every `hallmark.<module>` that has a `__main__` block or `__main__.py`. `python -m hallmark <module> [args…]` runs `hallmark.<module>` with those args (via `runpy`). Unknown module: usage message, exit 2. Test: `test_cli_help_lists_entry_points`.
5. Env var names, Slack, Docker image names and DB names do **not** change in H2 (that is H3), and the README and docs do not change either (that is H4).
6. No `governor` import shim. Anything outside the repo that imports or runs `governor…` is a manual item (§57).

## 55. H3: runtime names with backward compatibility

**One env helper, `src/hallmark/core/env.py`:**
- `get(suffix: str, default: str | None = None) -> str | None` reads `HALLMARK_<suffix>`, then `GOVERNOR_<suffix>`:
  1. If the new name holds a non-empty value, return it.
  2. Else if the old name holds a non-empty value, return it.
  3. Else, if either name is set to an empty string, return `""` (new first). An empty value keeps today's meaning.
  4. Else return `default`.
- Whenever the old name is set (whether or not the new one is), emit **one** `FutureWarning` per old name per process: `"GOVERNOR_<suffix> is deprecated; set HALLMARK_<suffix> (the old name still works)"`, plus `"; it is ignored because HALLMARK_<suffix> is set"` when the new name wins. Never put a value in the message.
- `child_env(base: Mapping[str, str] | None = None) -> dict[str, str]` returns a copy of `base` (default `os.environ`) where every `HALLMARK_X`/`GOVERNOR_X` pair is resolved by the rules above and set under **both** names. Every subprocess that may read these vars (dbt runs, the testbed loaders, any child Python) gets its env from `child_env`. This keeps existing target repos working: their generated `profiles.yml` read `env_var('GOVERNOR_…')`.
- `reset_warnings()` for tests.
- All code reads its vars through `env.get` (constants hold the suffix, for example `TOKENS_ENV = "API_TOKENS"`). The literal `GOVERNOR_` appears in `src/` only in `env.py`. Docstrings and messages name `HALLMARK_*`.

**Kept external names in one place, `src/hallmark/core/legacy.py`:** every hard-coded default that names something outside the repo, with its current value. That covers the DB schema `dev_governor`, the role defaults (`governor_build`, `governor_ask`, `governor_deploy`, …), the target state folder name `governor` (`<target>/governor/approved.yaml`, `profile_fingerprint.json`) and the persisted names from §51.6 that code spells. Code imports them from there. Where an env var already overrides one (for example `BUILD_USER`), it keeps working under both names. Existing schemas, roles, volumes and target folders are not renamed or migrated.

**Other runtime names:**
- `build/workspace.py`: newly created targets get a `profiles.yml` with `env_var('HALLMARK_…')`. Defaults are unchanged, and the role and schema names come from `legacy.py`. `init_target` stays idempotent, so existing targets are never rewritten.
- Slack: the same handler answers `/hallmark` and `/governor` with identical strict parsing. Help and usage text show `/hallmark`.
- MCP: the `FastMCP` server names become `hallmark-…`.
- Docker: image `hallmark:local`, service names and the container user `hallmark`, `ENV HALLMARK_STATE_DIR`, `CMD` with `hallmark.api.app:app`. Compose passes each var under both names (`HALLMARK_X: ${HALLMARK_X:-}` and `GOVERNOR_X: ${GOVERNOR_X:-}`). The data volumes keep their names: use `name: governor-data` under a `hallmark-data` key, or simply keep the key.
- `.env.example` lists the `HALLMARK_*` names. `fixture/` and `testbed/` env reads follow the helper rules. Role and schema SQL, the Postgres user, the password defaults and volume names stay as they are (manual).
- Tests use `HALLMARK_*` names, except the compat tests.

**Tests** (pytest; names must exist): `test_env_new_name_wins`, `test_env_old_name_works_with_one_warning`, `test_env_empty_value_keeps_meaning`, `test_child_env_sets_both_names`, `test_dbt_runner_env_has_both_names`, `test_slash_command_hallmark`, `test_slash_command_governor_still_works`.

## 56. H4: console, README and current docs

**Console (`apps/console/`).**
- `index.html` `<title>`, the header and the tab: "Hallmark Console" (`copy.ts` `appName` "Hallmark").
- `package.json` and `package-lock.json` name: `hallmark-console`.
- Components `GovernorNode`/`GovernorCard`/`GovernorData`/`GovernorFlowNode` → `Hallmark…`, and their files.
- The React Flow node type `governor` → `hallmark` (and `.react-flow__node-hallmark` in `screenshots.mjs`), and the `__governor…` window globals → `__hallmark…`. The `localStorage` key stays (§51.6).
- Comments that name env vars use `HALLMARK_*`.
- Lint, typecheck, Vitest and the production build pass, and every baseline Vitest title still passes under the substitution.
- Regenerate the five shots in `docs/showcase/` with `screenshots.mjs`. All its batch-5/6 checks still pass.

**README.**
- The first heading is `# Hallmark`, followed by the one-line description (§52) verbatim and then the line `Formerly called governor.`
- Update every run command (`python -m hallmark…`, `hallmark …`, `uvicorn hallmark.api.app:app`, `docker build -t hallmark .`) and env var name, with one sentence saying the old `GOVERNOR_*` names still work with a warning.
- Use "Hallmark Build", "Hallmark Ask" and "Hallmark Console" in prose.

**Current docs:** `CONTEXT.md` (drop "product name to be decided"), `AGENTS.md` (paths `src/hallmark/…`, package names; the batch sections stay as they are apart from paths), `docs/console.md`, `docs/slack.md` (`/hallmark`, with `/governor` still accepted), `docs/mcp.md`, `docs/deploy.md`, `docs/tenants.md`, `docs/airflow.md`, `docs/demo-script.md`, `testbed/README.md` (commands only; roles and schemas stay), and comment lines in `knowledge/*.yaml` and `knowledge/blueprint.md` (text outside the code block that code reads). History files stay untouched (§51.3).

## 57. H5: final check (human gate)

**`docs/rename/allowlist.txt`**, reviewed, lists every hit that is allowed to remain. Format, one entry per line (`#` starts a comment; give each group a one-line reason above it):
- `<glob>` covers every hit in the matching files. This form is allowed **only** for history paths and `docs/rename/*`.
- `<glob> :: <literal>` covers only the lines (or path names) of the matching files that contain `<literal>` (case-sensitive). Use it for compat fallbacks (`env.py`, compose, the `/governor` command, `docs/slack.md`), `legacy.py` defaults, persisted names, DB names in `testbed/`, the README "Formerly" line and the compat sentences.

Globs use `fnmatch` (`*` crosses `/`). **A fresh hit search (§53) must find zero hits outside the allowlist, and every allowlist entry must cover at least one hit** (no stale entries).

Fix any remaining misses (rename-class hits found now, including the §51.8 kinds). Then confirm all suites against the baseline, the console checks and build, and `python -m hallmark --help`.

**`docs/rename/manual-steps.md`** is for Amir, in plain English, as a numbered list in this order:
1. Rename the GitHub repo `aakhavan/governor` to `hallmark` (GitHub keeps a redirect), then `git remote set-url origin https://github.com/aakhavan/hallmark.git`.
2. Slack app: add the `/hallmark` slash command (same request URL / Socket Mode). Keep `/governor` until you remove it.
3. Windows user env vars: rename `GOVERNOR_*` to `HALLMARK_*` when convenient; the old names keep working with a warning. List the names the code reads.
4. Rename the local folder `C:\Users\amir0\portfolio\governor` only when the factory is idle (and update anything that points at the path).
5. Everything else from the inventory's `## Manual` section: DB schemas and roles (kept; optional later migration), target repos and their `profiles.yml`, Docker volumes, MCP client configs, external callers of `python -m governor…`, and the old acceptance scripts in `plan/accept/` that still import `governor` (history; they are not rerun).

**Human gate:** Amir reads `manual-steps.md`, skims `allowlist.txt`, and opens the five shots.

## 58. Review checklist (every step; H5 in full)

- Check the diff against `docs/rename/inventory.csv`: every `rename` hit in this step's scope is renamed, no history file is edited, and no `manual` item changes without a compat path.
- Hunt for misses grep cannot see (§51.8).
- Confirm no baseline test dropped: a renamed test file that is no longer collected counts as a failure, and the acceptance JSON shows the baseline comparison.
- Frozen files byte-identical (§51.4); persisted names kept (§51.6).
- Verdict: pass / fix (with the exact list) / stop.
