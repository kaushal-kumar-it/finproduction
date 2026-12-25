"""Load and align real FinanceBench evaluation results for v1 and v2."""

from __future__ import annotations

import json
import os
from functools import lru_cache

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V1_PATH = os.path.join(ROOT_DIR, "v1", "eval_results.json")
V2_PATH = os.path.join(ROOT_DIR, "v2", "eval_results.json")


def _load_json(path: str) -> dict:
    if not os.path.exists(path):
        return {"results": [], "summary": {}}
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def get_benchmark_data() -> dict:
    v1_raw = _load_json(V1_PATH)
    v2_raw = _load_json(V2_PATH)

    v1_map = {r["id"]: r for r in v1_raw.get("results", []) if "id" in r}
    v2_map = {r["id"]: r for r in v2_raw.get("results", []) if "id" in r}

    all_ids = sorted(set(v1_map.keys()) | set(v2_map.keys()))
    paired = []
    v2_wins = 0
    v1_wins = 0
    both_correct = 0
    both_wrong = 0

    companies = set()
    question_types = set()

    for qid in all_ids:
        r1 = v1_map.get(qid)
        r2 = v2_map.get(qid)
        base = r2 or r1

        c1 = bool(r1["correct"]) if r1 else None
        c2 = bool(r2["correct"]) if r2 else None

        if c1 is True and c2 is True:
            outcome = "both_correct"
            both_correct += 1
        elif c1 is False and c2 is True:
            outcome = "v2_win"
            v2_wins += 1
        elif c1 is True and c2 is False:
            outcome = "v1_win"
            v1_wins += 1
        elif c1 is False and c2 is False:
            outcome = "both_wrong"
            both_wrong += 1
        else:
            outcome = "single"

        company = base.get("company") or "Unknown"
        qtype = base.get("question_type") or "unknown"
        companies.add(company)
        question_types.add(qtype)

        paired.append({
            "id": qid,
            "company": company,
            "question": base.get("question", ""),
            "question_type": qtype,
            "question_reasoning": base.get("question_reasoning") or "unknown",
            "gold_answer": base.get("gold_answer", ""),
            "outcome": outcome,
            "v1": {
                "correct": c1,
                "predicted_answer": r1.get("predicted_answer", "") if r1 else "",
                "judge_reason": r1.get("judge_reason", "") if r1 else "",
                "num_chunks": r1.get("num_chunks") if r1 else None,
            } if r1 else None,
            "v2": {
                "correct": c2,
                "predicted_answer": r2.get("predicted_answer", "") if r2 else "",
                "judge_reason": r2.get("judge_reason", "") if r2 else "",
                "num_sections": r2.get("num_sections") if r2 else None,
                "iterations": r2.get("iterations") if r2 else None,
                "filters": r2.get("filters") if r2 else None,
            } if r2 else None,
        })

    # Average sections / iterations in v2
    iters = [r.get("iterations") for r in v2_raw.get("results", []) if isinstance(r.get("iterations"), (int, float))]
    secs = [r.get("num_sections") for r in v2_raw.get("results", []) if isinstance(r.get("num_sections"), (int, float))]

    # Clean reasoning breakdown (group long composite labels neatly while keeping raw data)
    return {
        "v1_summary": v1_raw.get("summary", {}),
        "v2_summary": v2_raw.get("summary", {}),
        "head_to_head": {
            "v2_wins": v2_wins,
            "v1_wins": v1_wins,
            "both_correct": both_correct,
            "both_wrong": both_wrong,
            "avg_v2_iterations": round(sum(iters) / len(iters), 2) if iters else 0,
            "avg_v2_sections": round(sum(secs) / len(secs), 2) if secs else 0,
        },
        "companies": sorted(companies),
        "question_types": sorted(question_types),
        "items": paired,
    }


def query_benchmark_items(
    search: str = "",
    company: str = "",
    question_type: str = "",
    outcome: str = "",
    limit: int = 30,
    offset: int = 0,
) -> dict:
    data = get_benchmark_data()
    items = data["items"]

    s = search.strip().lower()
    if s:
        items = [
            it for it in items
            if s in it["question"].lower()
            or s in it["company"].lower()
            or s in it["gold_answer"].lower()
            or s in it["id"].lower()
        ]
    if company:
        items = [it for it in items if it["company"].lower() == company.lower()]
    if question_type:
        items = [it for it in items if it["question_type"] == question_type]
    if outcome:
        items = [it for it in items if it["outcome"] == outcome]

    total = len(items)
    sliced = items[offset : offset + limit]
    return {"total": total, "items": sliced}
