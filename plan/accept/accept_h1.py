"""H1 acceptance: inventory and test baseline, no code changes (docs/capstone/batch7.md sections 51, 53)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _rename import (COUNTS, DB_NAMES, RENAME, SUITES, changed_vs_base, env_clean_all, hits, is_history,  # noqa: E402
                     is_spec, load_baseline, make_baseline, read_inventory)

env_clean_all()
from _common import check, finish, guarded  # noqa: E402

CLASSES = {"rename", "history", "manual"}


def no_code_changes():
    bad = [p for p in changed_vs_base() if not p.startswith("docs/rename/") and not is_spec(p)
           and p not in ("NOTES.md", "AGENTS.md", "STATUS.md")]
    check("no changes outside docs/rename/", not bad, f"changed: {bad[:6]}" if bad else "ok")


def inventory():
    for f in ("inventory.csv", "inventory.md", "baseline.json", "notes.md"):
        check(f"docs/rename/{f} exists", (RENAME / f).is_file(), "missing")
    rows = read_inventory()
    cols = set(rows[0].keys()) if rows else set()
    if not check("inventory.csv columns", {"path", "line", "class", "note"} <= cols, f"got {sorted(cols)}"):
        return
    fresh = hits(skip_rename_dir=True)
    exact, star, bad_rows = {}, {}, []
    for r in rows:
        p, ln, cl = (r.get("path") or "").strip(), (r.get("line") or "").strip(), (r.get("class") or "").strip()
        if cl not in CLASSES:
            bad_rows.append(f"{p}:{ln} class {cl!r}")
        elif ln == "*":
            if cl != "history" or not is_history(p):
                bad_rows.append(f"{p}:* only for history paths")
            star[p] = cl
        elif ln.isdigit():
            exact[(p, int(ln))] = (cl, (r.get("note") or "").strip())
        else:
            bad_rows.append(f"{p}:{ln} bad line")
    check("inventory rows well formed", not bad_rows, f"{bad_rows[:5]}" if bad_rows else f"{len(rows)} rows")
    check("NOTES.md is one * row", star.get("NOTES.md") == "history" and not any(k[0] == "NOTES.md" for k in exact),
          "NOTES.md must be listed as NOTES.md,*,history,…")
    missing = [f"{p}:{ln}" for (p, ln) in fresh if (p, ln) not in exact and p not in star]
    phantom = [f"{p}:{ln}" for (p, ln) in exact if (p, ln) not in fresh]
    check("every fresh hit is listed", not missing, f"{len(missing)} unlisted, e.g. {missing[:5]}" if missing
          else f"{len(fresh)} hits")
    check("no rows for non-hits", not phantom, f"{len(phantom)}, e.g. {phantom[:5]}" if phantom else "ok")
    # class rules (section 53)
    counts = {c: 0 for c in CLASSES}
    wrong = []
    for (p, ln), text in fresh.items():
        cl, note = star.get(p, "history"), ""
        if (p, ln) in exact:
            cl, note = exact[(p, ln)]
        elif p not in star:
            continue
        counts[cl] += 1
        if (cl == "history") != is_history(p):
            wrong.append(f"{p}:{ln} {cl} (history iff history path)")
        elif cl == "rename" and ln and DB_NAMES.search(text) and not note.lower().startswith("partial"):
            wrong.append(f"{p}:{ln} names a DB role/schema: manual, or rename with 'partial:'")
    check("classes follow section 53", not wrong, f"{len(wrong)}: {wrong[:4]}" if wrong else "ok")
    md = (RENAME / "inventory.md").read_text(encoding="utf-8") if (RENAME / "inventory.md").is_file() else ""
    head = "\n".join(md.splitlines()[:15])
    m = COUNTS.search(head)
    want = (counts["rename"], counts["history"], counts["manual"], sum(counts.values()))
    got = tuple(int(x) for x in m.groups()) if m else None
    check("counts line matches the CSV", got == want, f"line {got}, CSV {want}" if m else
          "no 'rename: N · history: N · manual: N · total: N' line in the first 15 lines")
    low = md.lower()
    sect = low.split("## manual", 1)[1] if "## manual" in low else ""
    need = ["dev_governor", "/governor", "governor_", "profiles.yml", "volume"]
    miss = [n for n in need if n not in sect]
    check("## Manual section covers the external items", bool(sect) and not miss,
          f"missing mentions: {miss}" if sect else "no '## Manual' section")


def baseline():
    base = load_baseline()
    if not check("baseline.json readable", base is not None, "missing or invalid"):
        return
    fails = {s: base.get("suites", {}).get(s, {}).get("failed") for s in SUITES}
    check("baseline has no failures", not any(fails.values()) and not base.get("vitest", {}).get("failed"),
          f"{ {k: v[:2] for k, v in fails.items() if v} }")
    check("baseline has vitest titles", bool(base.get("vitest", {}).get("passed")), base.get("vitest", {}).get("error", "empty"))
    now = make_baseline()
    for s in SUITES:
        a = set(base.get("suites", {}).get(s, {}).get("passed", []))
        b = set(now["suites"][s]["passed"])
        check(f"baseline {s} matches a fresh run", a == b and bool(a),
              f"{len(a)} ids" if a == b else f"recorded {len(a)}, fresh {len(b)}; diff {sorted(a ^ b)[:3]}")
    va, vb = set(base.get("vitest", {}).get("passed", [])), set(now["vitest"].get("passed", []))
    check("baseline vitest matches a fresh run", va == vb, f"{len(va)} titles" if va == vb else f"diff {sorted(va ^ vb)[:3]}")


guarded("no code changes", no_code_changes)
guarded("inventory", inventory)
guarded("baseline", baseline)
finish("H1")
