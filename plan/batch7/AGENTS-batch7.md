
## Capstone batch 7 (H1 onwards): rename governor → Hallmark

- Contract: `docs/capstone/batch7.md` (sections 51-58). Rename only: no behaviour changes beyond the two named in §54-55.
- Never edit history files (§51.3) or frozen files (§51.4). DB schemas and roles, Docker data volumes, target repos, persisted names and Windows env vars keep working (§51.5-51.6).
- Every env var is read through `hallmark.core.env` (new `HALLMARK_*` name first, old `GOVERNOR_*` name with one warning).
