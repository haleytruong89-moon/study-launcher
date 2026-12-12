#!/usr/bin/env python3
"""Writes a tiny SYNTHETIC pack with the same file layout as the private ALE master pack, for
scripts/ale-import/test-import.sh. Invented placeholder content only; nothing from the real pack."""
import hashlib
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1])
g = root / "generated_PRIVATE"
g.mkdir(parents=True, exist_ok=True)


def dump(name, obj):
    (g / name).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")


def envelope(v, skills, criteria):
    record = {
        "package": "FX", "question_id": v.rsplit("-", 1)[0], "version_id": v, "module_id": "M01", "topic_id": "T01",
        "mode": "independent", "prompt": f"Synthetic prompt {v}", "primary_skill": skills[0], "skill_ids": skills,
        "max_score": sum(c["max_score"] for c in criteria), "difficulty": 1, "transfer_level": "T0", "minutes": 3,
        "source_rubric_id": "FX-R", "rubric_snapshot_id": f"{v}::rubric", "criteria": criteria, "status": "Review",
        "private": {"answer": "synthetic answer", "steps": ["s1"], "source_record": {"id": v}},
    }
    sha = hashlib.sha256(json.dumps(record, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    record["sha256"] = sha
    return {
        "subject_pack": "FX-G09", "program_id": "FX-PROG", "module_version": "0.1", "source_hash_profile": "sorted-utf8-compact-v1",
        "source_sha256": sha, "normalized_sha256": hashlib.sha256((sha + "n").encode()).hexdigest(),
        "source_gate": {"source_gate": "REVIEW_REQUIRED", "hold_refs": []},
        "criterion_scoring_policy": {c["id"]: "half_credit" for c in criteria},
        "record": record, "student_access": False, "approval_at": None,
    }


dump("unified_content_registry_PRIVATE.json", {
    "schema_version": "FX", "status": "Review", "student_access": False,
    "subjects": [{"subject_pack": "FX-G09", "grade": 9, "title": "Fixture subject"}],
    "programs": [{"program_id": "FX-PROG", "subject_pack": "FX-G09", "status": "Review"}],
    "skills": [
        {"skill_id": "FX-S1", "skill_name": "Skill one", "prerequisite_ids": "", "subject_pack": "FX-G09", "kind": "atomic"},
        {"skill_id": "FX-S2", "skill_name": "Skill two", "prerequisite_ids": "FX-S1", "subject_pack": "FX-G09", "kind": "atomic"},
    ],
    "forms": [{"form_id": "FX-F", "form_version_id": "FX-F::v0.1", "program_id": "FX-PROG", "subject_pack": "FX-G09",
               "ordered_version_ids": ["FX-Q1-v01", "FX-Q2-v01"], "payload_sha256": "a" * 64, "record": {"role": "practice"}}],
    "topics": [{"topic_id": "T01", "title": "Topic", "subject_pack": "FX-G09", "program_id": "FX-PROG"}],
    "curriculum": [{"curriculum_id": "C01", "name": "Unit", "subject_pack": "FX-G09", "program_id": "FX-PROG"}],
    "source_holds": [], "source_records": [], "unit_skill_map": [], "proposed_prerequisites": [], "proposed_curriculum_links": [],
})
dump("normalized_question_bank_PRIVATE.json", {"status": "Review", "student_access": False, "records": [
    envelope("FX-Q1-v01", ["FX-S1"], [{"id": "R1", "label": "A", "max_score": 50, "skill_ids": ["FX-S1"]},
                                      {"id": "R2", "label": "B", "max_score": 50, "skill_ids": ["FX-S1"]}]),
    envelope("FX-Q2-v01", ["FX-S2", "FX-S1"], [{"id": "R1", "label": "A", "max_score": 100, "skill_ids": ["FX-S2"]}]),
]})
for name in ["passage_registry_PRIVATE.json", "vocabulary_registry_PRIVATE.json", "evidence_registry_PRIVATE.json",
             "topic_bank.json", "module_manifest_PRIVATE.json", "asset_manifest_PRIVATE.json",
             "reserved_exam_registry_PRIVATE.json", "student_dto_preview_PRIVATE.json"]:
    dump(name, {"records": []})
dump("passage_registry_PRIVATE.json", {"records": [{"passage_group_id": "FX-P1", "text": "Synthetic passage"}]})
(root / "sources.lock.json").write_text('{"archives": {}}', encoding="utf-8")
