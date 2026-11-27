No unrelated issues so far.

Eight rename hits match `governor_[a-z_]+` and are code-internal, not database objects. Their note is `partial: no DB object stays` so the inventory check is satisfied; nothing on the line is kept.

- `governor_dir` in `src/governor/build/graph.py` (the function). The target folder it creates is the kept `governor/` directory, on other lines.
- `governor_run`, the server-side cursor name in `src/governor/core/adapters/postgres.py`.
- `governor_run_id`, the context variable in `src/governor/core/runtrace/log.py`.
- `governor_build_eval_`, the temp-directory prefix in `src/governor/eval/build_eval.py`.

No string-built names (`"gov" + "ernor"`, `"GOV" + "ERNOR"`) in `src/`, `tests/`, `apps/console/`, `scripts/`, `airflow/`, `fixture/` or `testbed/`.

Prompt files under `prompts/` and `certified_prompts/` do not contain governor. Only their `src/governor/…` paths do, and those paths change when the package directory moves. The file bytes stay.
