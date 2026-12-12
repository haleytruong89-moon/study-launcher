#!/usr/bin/env python3
"""ALE catalog importer, step 1 of 2: build an import PLAN from the private master pack (ALE-DEV-04).

Python 3.11+, standard library only. It never connects to a database. It reads the extracted
private pack, verifies every file against MANIFEST.sha256, maps the catalog onto the tables of
supabase/migrations/0036_ale_catalog.sql and writes two files OUTSIDE the repository:

  <out>/plan.jsonl   one JSON object per row: {"t": table, "r": row}
  <out>/plan.json    summary: batch key, row counts per table, pack identity (no content)

Step 2 is apply.sql (same folder), run with psql in ONE transaction against a database you name.
The repository is public: never write the plan, the pack or any of its content inside the repo.

Usage:
  python3 -I scripts/ale-import/ale_import.py --pack /private/ALE_Unified_Master_Developer_Handover_v0.2 \
      --family <families.id uuid> --out /private/ale-plan
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import sys
import uuid

PACKAGE_NAME = "ALE_Unified_Master_Developer_Handover_v0.2"

# Fields of a question record a learner may eventually see (served later by the server DAL, only for
# published + assigned items). Everything else (answer, steps, hints, source record...) stays private.
STUDENT_FIELDS = (
    "prompt", "display_prompt", "options", "diagram_svg", "figure_svg", "passage_group_id", "passage_text",
    "response_type", "exercise", "form", "ordinal", "unit_scope", "minutes", "max_score", "mode",
)


class PlanError(Exception):
    pass


def require(cond: bool, msg: str) -> None:
    if not cond:
        raise PlanError(msg)


def read_json(p: pathlib.Path):
    return json.loads(p.read_text(encoding="utf-8-sig"))


def records(p: pathlib.Path):
    x = read_json(p)
    return x["records"] if isinstance(x, dict) else x


def sha_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def digest(x) -> str:
    """Same canonical digest as the pack's validate_master.digest (compact, sorted, UTF-8)."""
    return sha_bytes(json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode())


def verify_manifest(root: pathlib.Path) -> int:
    lines = (root / "MANIFEST.sha256").read_text(encoding="utf-8").splitlines()
    n = 0
    for line in lines:
        if not line.strip():
            continue
        h, name = line.split(maxsplit=1)
        name = name.lstrip("*").strip()
        p = (root / name).resolve()
        require(root.resolve() in p.parents, f"unsafe manifest path {name}")
        require(p.is_file(), f"missing pack file {name}")
        require(sha_bytes(p.read_bytes()) == h, f"pack file changed: {name}")
        n += 1
    require(n > 0, "empty manifest")
    return n


def split_ids(s) -> list[str]:
    if not s:
        return []
    if isinstance(s, list):
        return [str(x) for x in s if x]
    return [x for x in re.split(r"[;,\s]+", str(s)) if x]


def build(root: pathlib.Path, family: str) -> tuple[list[dict], dict]:
    G = root / "generated_PRIVATE"
    reg = read_json(G / "unified_content_registry_PRIVATE.json")
    bank = records(G / "normalized_question_bank_PRIVATE.json")
    require(reg.get("student_access") is False, "registry must be student_access=false")
    rows: list[dict] = []

    def add(t: str, r: dict) -> None:
        rows.append({"t": t, "r": {"family_id": family, **r}})

    subjects = {}
    for r in reg["subjects"]:
        sp = r["subject_pack"]
        require(sp not in subjects, f"duplicate subject {sp}")
        subjects[sp] = r
        add("subject_packs", {"subject_pack": sp, "grade": r.get("grade"), "title": r["title"], "sha256": digest(r), "payload": r})

    programs = {}
    for r in reg["programs"]:
        pid = r["program_id"]
        require(pid not in programs, f"duplicate program {pid}")
        require(r["subject_pack"] in subjects, f"program {pid}: unknown subject")
        programs[pid] = r
        add("programs", {"program_id": pid, "subject_pack": r["subject_pack"], "status": r.get("status"), "sha256": digest(r), "payload": r})

    skills = {}
    for r in reg["skills"]:
        sid = r["skill_id"]
        require(sid not in skills, f"duplicate skill {sid}")
        require(r["subject_pack"] in subjects, f"skill {sid}: unknown subject")
        skills[sid] = r
        add("skills", {"skill_id": sid, "subject_pack": r["subject_pack"], "name": r.get("skill_name") or sid,
                       "kind": r.get("kind"), "approval_status": r.get("approval_status"), "sha256": digest(r), "payload": r})
    for sid, r in skills.items():
        for pre in dict.fromkeys(split_ids(r.get("prerequisite_ids"))):
            require(pre in skills, f"skill {sid}: unknown prerequisite {pre}")
            require(skills[pre]["subject_pack"] == r["subject_pack"], f"skill {sid}: prerequisite {pre} in another subject")
            add("skill_prerequisites", {"subject_pack": r["subject_pack"], "skill_id": sid, "prerequisite_id": pre})

    versions = {}
    for e in bank:
        q = e["record"]
        v = q["version_id"]
        require(v not in versions, f"duplicate question version {v}")
        sp, pid = e["subject_pack"], e["program_id"]
        require(pid in programs and programs[pid]["subject_pack"] == sp, f"{v}: program/subject mismatch")
        require(e.get("student_access") is False and q.get("status") == "Review", f"{v}: must arrive as Review, no student access")
        versions[v] = e
        gate = e.get("source_gate") or {}
        add("question_versions", {
            "version_id": v, "question_id": q["question_id"], "subject_pack": sp, "program_id": pid,
            "package": q["package"], "module_id": q.get("module_id"), "topic_id": q.get("topic_id"), "mode": q["mode"],
            "response_type": q.get("response_type"), "primary_skill": q.get("primary_skill"), "max_score": q["max_score"],
            "difficulty": q.get("difficulty"), "minutes": q.get("minutes"), "rubric_snapshot_id": q["rubric_snapshot_id"],
            "source_hash_profile": e["source_hash_profile"], "source_sha256": e["source_sha256"],
            "normalized_sha256": e["normalized_sha256"], "source_gate": gate.get("source_gate") or "REVIEW_REQUIRED",
            "hold_refs": list(gate.get("hold_refs") or []),
            "student_payload": {k: q[k] for k in STUDENT_FIELDS if k in q},
        })
        add("question_private", {"version_id": v, "envelope": e})
        for s in dict.fromkeys(q["skill_ids"]):
            require(s in skills and skills[s]["subject_pack"] == sp, f"{v}: skill {s} missing or in another subject")
            add("question_skills", {"version_id": v, "skill_id": s, "subject_pack": sp})
        policy = e.get("criterion_scoring_policy") or {}
        seen = set()
        for cr in q["criteria"]:
            require(cr["id"] not in seen, f"{v}: duplicate criterion {cr['id']}")
            seen.add(cr["id"])
            add("rubric_criteria", {"version_id": v, "criterion_id": cr["id"], "rubric_snapshot_id": q["rubric_snapshot_id"],
                                    "label": cr.get("label") or cr["id"], "max_score": cr["max_score"],
                                    "scoring_policy": policy.get(cr["id"]), "skill_ids": list(cr.get("skill_ids") or []),
                                    "sha256": digest(cr), "payload": cr})

    forms = set()
    for f in reg["forms"]:
        fv = f["form_version_id"]
        require(fv not in forms, f"duplicate form {fv}")
        forms.add(fv)
        require(f["program_id"] in programs, f"form {fv}: unknown program")
        ids = f["ordered_version_ids"]
        require(len(ids) == len(set(ids)), f"form {fv}: repeated question")
        add("assessment_forms", {"form_version_id": fv, "form_id": f["form_id"], "program_id": f["program_id"],
                                 "role": (f.get("record") or {}).get("role") if isinstance(f.get("record"), dict) else None,
                                 "item_count": len(ids), "payload_sha256": f["payload_sha256"], "payload": f})
        for i, v in enumerate(ids, 1):
            require(v in versions and versions[v]["program_id"] == f["program_id"], f"form {fv}: {v} not in its program")
            add("form_items", {"form_version_id": fv, "ordinal": i, "version_id": v, "program_id": f["program_id"]})

    # Other typed objects (same identities as the pack's dry_run.py, plus registry lists it leaves out).
    kinds = [
        ("passage", "passage_registry_PRIVATE.json", lambda x: x["passage_group_id"]),
        ("vocabulary", "vocabulary_registry_PRIVATE.json", lambda x: x["content_version"]),
        ("evidence", "evidence_registry_PRIVATE.json", lambda x: x["evidence_id"]),
        ("topic_card", "topic_bank.json", lambda x: x["topic_card_id"]),
        ("module", "module_manifest_PRIVATE.json", lambda x: "|".join((x["package"], x["module_id"], x["module_version"]))),
        ("asset", "asset_manifest_PRIVATE.json", lambda x: x["package"] + "|" + x["path"]),
        ("reserved_exam", "reserved_exam_registry_PRIVATE.json", lambda x: x["exam_id"]),
        ("dto_preview", "student_dto_preview_PRIVATE.json", lambda x: x["version_id"]),
    ]
    objs: dict[tuple[str, str], dict] = {}

    def obj(kind: str, oid: str, payload) -> None:
        key = (kind, oid)
        require(key not in objs, f"duplicate catalog object {kind}/{oid}")
        objs[key] = payload
        add("catalog_objects", {"kind": kind, "object_id": oid, "sha256": digest(payload), "payload": payload})

    for kind, fname, idf in kinds:
        for x in records(G / fname):
            obj(kind, idf(x), x)
    for x in reg["topics"]:
        obj("topic", x["subject_pack"] + "|" + x["topic_id"], x)
    for x in reg["curriculum"]:
        obj("curriculum", x["subject_pack"] + "|" + x["curriculum_id"], x)
    for kind, key in [("source_hold", "source_holds"), ("source_record", "source_records"), ("unit_skill_link", "unit_skill_map"),
                      ("proposed_prerequisite", "proposed_prerequisites"), ("proposed_curriculum_link", "proposed_curriculum_links")]:
        for x in reg[key]:
            obj(kind, digest(x), x)

    lock_sha = sha_bytes((root / "sources.lock.json").read_bytes())
    canonical = "\n".join(json.dumps(r, ensure_ascii=False, sort_keys=True, separators=(",", ":")) for r in rows)
    counts: dict[str, int] = {}
    for r in rows:
        counts[r["t"]] = counts.get(r["t"], 0) + 1
    summary = {"package_name": PACKAGE_NAME, "family_id": family, "batch_key": sha_bytes(canonical.encode()),
               "source_lock_sha256": lock_sha, "counts": counts}
    return rows, summary


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pack", required=True, type=pathlib.Path)
    ap.add_argument("--family", required=True)
    ap.add_argument("--out", required=True, type=pathlib.Path)
    ap.add_argument("--skip-manifest", action="store_true", help="tests only: synthetic packs have no manifest")
    a = ap.parse_args(argv)
    family = str(uuid.UUID(a.family))
    repo = pathlib.Path(__file__).resolve().parents[2]
    out = a.out.resolve()
    if out == repo or repo in out.parents:
        print("Refusing: the plan holds private content and must be written OUTSIDE the repository.", file=sys.stderr)
        return 2
    try:
        n = 0 if a.skip_manifest else verify_manifest(a.pack)
        rows, summary = build(a.pack, family)
    except PlanError as e:
        print(f"PLAN FAILED: {e}", file=sys.stderr)
        return 1
    summary["manifest_files_verified"] = n
    out.mkdir(parents=True, exist_ok=True)
    with (out / "plan.jsonl").open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")
    (out / "plan.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
