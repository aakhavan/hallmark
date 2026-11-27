# Rename inventory

rename: 1425 · history: 1144 · manual: 280 · total: 2849

One row per hit of `governor` (any case). History files are one `*` row in the CSV; the counts above include every hit that row covers. Files under `docs/rename/` are not in the universe.

| folder | rename | history | manual | total |
|---|---:|---:|---:|---:|
| `src` | 660 | 0 | 80 | 740 |
| `plan` | 0 | 645 | 0 | 645 |
| `tests` | 448 | 0 | 140 | 588 |
| `NOTES-archive.md` | 0 | 256 | 0 | 256 |
| `docs` | 110 | 96 | 3 | 209 |
| `testbed` | 25 | 0 | 41 | 66 |
| `apps` | 61 | 0 | 4 | 65 |
| `plan.yaml` | 0 | 51 | 0 | 51 |
| `README.md` | 32 | 0 | 7 | 39 |
| `scripts` | 28 | 0 | 0 | 28 |
| `PROVENANCE.md` | 0 | 18 | 0 | 18 |
| `evaluation` | 0 | 17 | 0 | 17 |
| `airflow` | 11 | 0 | 3 | 14 |
| `AGENTS.md` | 12 | 0 | 0 | 12 |
| `PLAN.md` | 0 | 11 | 0 | 11 |
| `Dockerfile` | 10 | 0 | 0 | 10 |
| `NOTES.md` | 0 | 9 | 0 | 9 |
| `plan-batch3.yaml` | 0 | 9 | 0 | 9 |
| `plan-batch4.yaml` | 0 | 9 | 0 | 9 |
| `docker-compose.yml` | 6 | 0 | 2 | 8 |
| `fixture` | 6 | 0 | 0 | 6 |
| `plan-airflow.yaml` | 0 | 5 | 0 | 5 |
| `plan-batch5.yaml` | 0 | 5 | 0 | 5 |
| `plan-batch7.yaml` | 0 | 5 | 0 | 5 |
| `CONTEXT.md` | 4 | 0 | 0 | 4 |
| `plan-batch6.yaml` | 0 | 4 | 0 | 4 |
| `.env.example` | 3 | 0 | 0 | 3 |
| `_launch_batch7.ps1` | 0 | 3 | 0 | 3 |
| `knowledge` | 3 | 0 | 0 | 3 |
| `pyproject.toml` | 3 | 0 | 0 | 3 |
| `langgraph.json` | 2 | 0 | 0 | 2 |
| `_launch_batch6.ps1` | 0 | 1 | 0 | 1 |
| `uv.lock` | 1 | 0 | 0 | 1 |

## Manual

These names live outside the repo, or they are already stored, so this batch does not change them. A line that also contains a name which does change is class `rename` with a `partial:` note; the kept part is listed here too.

**Postgres schemas, roles and passwords.** Schema `dev_governor`. Login and reader roles `governor_admin`, `governor_analyst`, `governor_finance_admin`, `governor_ask`, `governor_build`, `governor_deploy`. Password defaults `governor_local`, `governor_ask_local`, `governor_build_local`, `governor_deploy_local`. Tables `governor_certified` and `governor_gaps` (analytics and the `serve_<role>` views). SQL in `testbed/sql/roles.sql` and the defaults in `testbed/` stay. The compose line `${GOVERNOR_PG_PASSWORD:-governor_local}` changes the env-var name and keeps `governor_local`.

**Docker volumes.** `governor-data` (the API state volume in `docker-compose.yml`) and `governor_pgdata` (the test-bed Postgres volume). The Airflow default mount `governor_governor-data` is the same volume with the compose project prefix. Do not rename or recreate them.

**Target repos.** `olist-dbt` and the other `*-dbt` folders next to this repo. Inside each target, the state folder is `governor/` (`approved.yaml`, `design.md`, `design.json`, `build.json`, `gaps.md`, `pr.md`, `profile_fingerprint.json`, `drift.md`) and publish branches are `governor/build-<id8>`. `profiles/profiles.yml` uses the dbt profile name `governor`. New targets will write `env_var('HALLMARK_…')`; existing files keep `env_var('GOVERNOR_…')` and keep working because the process exports both names. The marker file `.git/governor_published.json` stays. Git author text that says governor is shown to people and is a rename, not this list.

**Windows env vars.** Amir's user variables `GOVERNOR_*` stay valid. Code will read `HALLMARK_*` first and fall back to `GOVERNOR_*` with one warning. `.env.example`, docs and tests move to the new names. Compose will pass each variable under both names. Nothing here deletes a Windows variable.

**Slack.** The app keeps answering `/governor` (`@app.command("/governor")`); help text will show `/hallmark`. The default channel name is `governor` (`GOVERNOR_SLACK_CHANNEL`). Button `action_id`s `governor_approve`, `governor_reject`, `governor_publish` and the modal `governor_reject_modal` stay, because Slack already stored them on posted messages. The Slack app's own dashboard config is outside this repo.

**MCP client config.** Server names in code become `hallmark-ask` and `hallmark-certified`. Claude Desktop / Cursor configs that still say `governor-ask` or `governor-certified` are outside this repo and have to be edited by hand.

**External callers of `python -m governor…`.** The Airflow DAG `airflow/dags/governor_profile_raw.py` (dag id `governor_profile_raw`) is loaded by airflow-platform. Its Airflow Variables stay: `governor_data_volume`, `governor_pg_host`, `governor_pg_port`, `governor_pg_db`, `governor_build_user`, `governor_build_password`. The image and the `python -m` command inside the DAG do change. Acceptance compose project `governor_accept` (see `testbed/README.md`) is named by the history scripts in `plan/accept/` and stays. The GitHub repo `aakhavan/governor` stays until it is renamed by hand. Anything else outside this repo that runs `python -m governor…` is unchanged by the diff.

**Persisted names.** SQLite table `governor_finished_threads`. Browser `localStorage` key `governor-console-theme`. The target-folder files and `.git/governor_published.json` above. Event field names do not contain governor.

**Frozen prompt bytes.** No prompt file under `prompts/` or `certified_prompts/` contains governor. The path hits are the `src/governor/…` directory, which moves with the package; the file bytes stay.

