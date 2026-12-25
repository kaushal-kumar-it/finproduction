"""FinSight v2 query & heading augmentation engine.

Reuses the exact prompt templates and section-matching helpers from
`v2/retrieval.py` and `v2/augment_headings.py`, while adding:
  - Support for any OpenAI-compatible provider (OpenAI, Gemini, Groq, OpenRouter, custom)
  - Per-request BYOK API keys (never stored to disk)
  - Detailed step-by-step execution trace for the web UI
  - Transparent offline keyword-tree routing mode when no LLM key is configured
"""

from __future__ import annotations

import json
import os
import re
import time
from typing import Optional

from openai import OpenAI

from v2.augment_headings import AUGMENT_PROMPT, FLAG_PROMPT
from v2.retrieval import (
    ANSWER_SYSTEM,
    FILTER_PROMPT,
    MAX_CONTEXT_TOKENS,
    MAX_ITERATIONS,
    ROUTER_PROMPT,
    _estimate_tokens,
    _parse_json_response,
    find_sections_by_name,
    parse_section_request,
)
from v2.store import TreeStore

PROVIDER_PRESETS = {
    "openai": {
        "label": "OpenAI",
        "base_url": "https://api.openai.com/v1",
        "router_model": "gpt-4.1-mini",
        "answer_model": "gpt-4.1",
        "note": "Matches the original FinSight v2 benchmark setup.",
        "free_tier": False,
    },
    "gemini": {
        "label": "Google Gemini",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "router_model": "gemini-2.5-flash",
        "answer_model": "gemini-2.5-flash",
        "note": "Free API key available from Google AI Studio.",
        "free_tier": True,
    },
    "groq": {
        "label": "Groq",
        "base_url": "https://api.groq.com/openai/v1",
        "router_model": "llama-3.3-70b-versatile",
        "answer_model": "llama-3.3-70b-versatile",
        "note": "Fast free-tier inference via GroqCloud.",
        "free_tier": True,
    },
    "openrouter": {
        "label": "OpenRouter",
        "base_url": "https://openrouter.ai/api/v1",
        "router_model": "openai/gpt-4.1-mini",
        "answer_model": "openai/gpt-4.1-mini",
        "note": "Access many commercial and free models with one key.",
        "free_tier": True,
    },
    "custom": {
        "label": "Custom OpenAI-Compatible",
        "base_url": "",
        "router_model": "gpt-4o-mini",
        "answer_model": "gpt-4o-mini",
        "note": "Point to Ollama, vLLM, Together, DeepSeek, or any OpenAI-compatible URL.",
        "free_tier": False,
    },
}


def resolve_llm_config(
    api_key: Optional[str] = None,
    base_url: Optional[str] = None,
    provider: Optional[str] = None,
    router_model: Optional[str] = None,
    answer_model: Optional[str] = None,
) -> Optional[dict]:
    """Resolve effective LLM configuration from request overrides or server env vars."""
    key = (api_key or "").strip() or os.environ.get("LLM_API_KEY") or os.environ.get("OPENAI_API_KEY") or os.environ.get("GEMINI_API_KEY") or os.environ.get("GROQ_API_KEY")
    if not key:
        return None

    prov = (provider or os.environ.get("LLM_PROVIDER") or "").strip().lower()
    if not prov:
        if os.environ.get("OPENAI_API_KEY") and key == os.environ.get("OPENAI_API_KEY"):
            prov = "openai"
        elif os.environ.get("GEMINI_API_KEY") and key == os.environ.get("GEMINI_API_KEY"):
            prov = "gemini"
        elif os.environ.get("GROQ_API_KEY") and key == os.environ.get("GROQ_API_KEY"):
            prov = "groq"
        else:
            prov = "openai"

    preset = PROVIDER_PRESETS.get(prov, PROVIDER_PRESETS["openai"])
    resolved_base = (base_url or os.environ.get("LLM_BASE_URL") or preset["base_url"] or "").strip() or None
    resolved_router = (router_model or os.environ.get("LLM_ROUTER_MODEL") or preset["router_model"]).strip()
    resolved_answer = (answer_model or os.environ.get("LLM_ANSWER_MODEL") or preset["answer_model"]).strip()

    return {
        "api_key": key,
        "provider": prov,
        "base_url": resolved_base,
        "router_model": resolved_router,
        "answer_model": resolved_answer,
        "source": "byok" if (api_key or "").strip() else "server",
    }


def _make_client(cfg: dict) -> OpenAI:
    kwargs = {"api_key": cfg["api_key"]}
    if cfg.get("base_url"):
        kwargs["base_url"] = cfg["base_url"]
    return OpenAI(**kwargs)


def _call_chat(client: OpenAI, model: str, messages: list[dict], max_tokens: Optional[int] = None) -> str:
    kwargs = {"model": model, "temperature": 0, "messages": messages}
    if max_tokens:
        kwargs["max_tokens"] = max_tokens
    resp = client.chat.completions.create(**kwargs)
    return (resp.choices[0].message.content or "").strip()


def _extract_final_line(text: str) -> str:
    m = re.search(r"FINAL ANSWER:\s*(.+?)(?:\n|$)", text, re.IGNORECASE)
    if m:
        return m.group(1).strip()
    m = re.search(r"\*\*Final [Aa]nswer:?\*\*:?\s*(.+?)(?:\n|$)", text)
    if m:
        return m.group(1).strip()
    return ""


def _tokenize_query(text: str) -> list[str]:
    stop = {
        "what", "when", "where", "which", "with", "from", "that", "this", "have",
        "does", "were", "about", "into", "over", "under", "much", "many", "give",
        "show", "tell", "based", "using", "company", "fiscal", "year", "years",
        "million", "millions", "billion", "billions", "total", "amount", "percent",
        "percentage", "ratio", "grow", "growth", "change", "between", "and", "the",
        "for", "are", "was", "did", "how", "has", "been", "any", "its", "their",
    }
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) >= 3 and t not in stop]


def _run_offline_preview(store: TreeStore, question: str, company_hint: Optional[str] = None) -> dict:
    """Transparent local keyword-based tree routing fallback when no LLM API key is set."""
    t0 = time.time()
    companies = store.get_all_companies()
    q_upper = question.upper()

    # Step 1: Identify company + years heuristically
    company = company_hint.strip() if company_hint else None
    if company:
        matched = next((c for c in companies if c.upper() == company.upper()), None)
        company = matched or company
    if not company:
        for c in companies:
            if c.upper() in q_upper:
                company = c
                break
    if not company and companies:
        company = companies[0]

    years = sorted(set(re.findall(r"\b(?:19|20)\d{2}\b", question)))

    docs = store.get_documents_for_company_year(company, years) if company else []
    if not docs and company:
        docs = store.get_documents_for_company_year(company, [])
    doc_ids = [d["doc_id"] for d in docs]

    # Step 2: Score sections by heading + content keyword overlap (heading weighted higher!)
    raw_tokens = _tokenize_query(question)
    # Expand common financial synonyms to make the offline preview genuinely helpful
    synonyms = {
        "capex": ["capital", "expenditure", "purchases", "property", "plant", "equipment"],
        "revenue": ["sales", "net revenue", "income"],
        "debt": ["maturity", "maturities", "borrowings", "long-term"],
        "liquidity": ["quick", "current", "cash", "receivable", "liabilities"],
        "quick": ["cash", "receivable", "current liabilities", "marketable"],
        "goodwill": ["impairment", "intangible"],
        "margin": ["operating income", "gross profit", "revenue"],
        "segment": ["analytics", "robotics", "sensors", "segment"],
    }
    terms = list(raw_tokens)
    for tok in raw_tokens:
        terms.extend(synonyms.get(tok, []))

    scored = []
    for doc_id in doc_ids:
        for sec in store.get_sections_for_doc(doc_id):
            heading = (sec.get("heading_augmented") or sec["heading"]).lower()
            content = (sec.get("content") or "").lower()
            if not content.strip():
                continue
            score = 0
            matched_terms = set()
            for term in terms:
                if term in heading:
                    score += 5
                    matched_terms.add(term)
                if term in content:
                    score += min(content.count(term), 4)
                    matched_terms.add(term)
            if score > 0:
                scored.append((score, sorted(matched_terms), sec))

    scored.sort(key=lambda x: x[0], reverse=True)
    top = scored[:4]
    if not top and doc_ids:
        fallback_secs = [s for s in store.get_sections_for_doc(doc_ids[0]) if s.get("content", "").strip()][:3]
        top = [(0, [], s) for s in fallback_secs]

    selected_sections = [item[2] for item in top]
    highlights = []
    for score, mterms, sec in top:
        heading = sec.get("heading_augmented") or sec["heading"]
        lines = [ln.strip() for ln in sec["content"].splitlines() if ln.strip()]
        best_lines = []
        for ln in lines:
            ll = ln.lower()
            if any(t in ll for t in mterms):
                best_lines.append(ln)
            if len(best_lines) >= 4:
                break
        if not best_lines:
            best_lines = lines[:3]
        highlights.append(f"**[{sec['section_id']}] {heading}** (match score: {score})\n" + "\n".join(f"> {ln}" for ln in best_lines))

    elapsed_ms = int((time.time() - t0) * 1000)

    if not selected_sections:
        answer_md = "No matching sections were found in the indexed documents."
    else:
        answer_md = (
            "*(Offline Preview Mode — add a free Gemini, Groq, or OpenAI API key in **Settings** to enable full LLM section routing and numerical reasoning.)*\n\n"
            "I navigated the heading tree using structural keyword scoring and extracted the most relevant lines from the top sections:\n\n"
            + "\n\n".join(highlights)
        )

    return {
        "mode": "offline_preview",
        "model": "Local Keyword Tree Router",
        "answer": answer_md,
        "final_answer": f"Retrieved {len(selected_sections)} relevant section(s) from {', '.join(doc_ids) or 'index'} (add an API key for LLM synthesis).",
        "filters": {"company": company, "years": years},
        "documents": [{"doc_id": d["doc_id"], "company": d["company"], "year": d["year"], "source": d["source"]} for d in docs],
        "sections": [
            {
                "section_id": s["section_id"],
                "doc_id": s["doc_id"],
                "heading": s["heading"],
                "heading_augmented": s.get("heading_augmented"),
                "page_start": s.get("page_start"),
                "level": s["level"],
                "preview": s.get("preview", ""),
                "content": s["content"],
            }
            for s in selected_sections
        ],
        "iterations": 1,
        "elapsed_ms": elapsed_ms,
        "trace": [
            {
                "step": "filter_extraction",
                "title": "1. Company & Year Detection",
                "status": "done",
                "detail": f"Company: {company or 'None'} • Years: {', '.join(years) if years else 'All available'}",
                "meta": {"company": company, "years": years, "docs_matched": doc_ids},
            },
            {
                "step": "tree_routing",
                "title": "2. Heading Tree Routing (Keyword Preview)",
                "status": "done",
                "detail": f"Ranked heading tree nodes and selected {len(selected_sections)} section(s).",
                "meta": {"selected_ids": [s["section_id"] for s in selected_sections]},
            },
            {
                "step": "answer_generation",
                "title": "3. Evidence Extraction",
                "status": "done",
                "detail": "Extracted top matching lines. Connect an LLM API key in Settings for full multi-step financial calculation and FINAL ANSWER synthesis.",
                "meta": {"iterations": 1},
            },
        ],
    }


def run_query(
    store: TreeStore,
    question: str,
    company_hint: Optional[str] = None,
    llm_cfg: Optional[dict] = None,
) -> dict:
    """Execute FinSight v2 tree-based retrieval with full UI trace."""
    if not llm_cfg:
        return _run_offline_preview(store, question, company_hint)

    t0 = time.time()
    client = _make_client(llm_cfg)
    router_model = llm_cfg["router_model"]
    answer_model = llm_cfg["answer_model"]
    trace = []

    companies = store.get_all_companies()
    if not companies:
        raise ValueError("No documents are indexed yet. Upload a PDF or load the sample filings first.")

    # Step 1: Extract company + years (using v2.retrieval.FILTER_PROMPT)
    filter_prompt = FILTER_PROMPT.format(companies=", ".join(companies), question=question)
    filter_raw = _call_chat(client, router_model, [{"role": "user", "content": filter_prompt}])
    try:
        filters = _parse_json_response(filter_raw)
    except Exception:
        filters = {"company": None, "years": []}

    company = filters.get("company")
    years = [str(y) for y in (filters.get("years") or [])]

    if company_hint and company_hint.strip():
        hint = company_hint.strip()
        for c in companies:
            if c.upper().replace(" ", "").replace("_", "") == hint.upper().replace(" ", "").replace("_", ""):
                company = c
                break
        if not company:
            company = hint
    elif not company and len(companies) == 1:
        company = companies[0]

    docs = store.get_documents_for_company_year(company, years) if company else []
    if not docs and company:
        docs = store.get_documents_for_company_year(company, [])
    if not docs:
        return {
            "mode": "llm",
            "model": answer_model,
            "answer": f"INSUFFICIENT DATA — no filings found for {company or 'the detected company'}. Available companies: {', '.join(companies)}.",
            "final_answer": "INSUFFICIENT DATA",
            "filters": {"company": company, "years": years},
            "documents": [],
            "sections": [],
            "iterations": 0,
            "elapsed_ms": int((time.time() - t0) * 1000),
            "trace": [
                {
                    "step": "filter_extraction",
                    "title": "1. Filter Extraction",
                    "status": "warning",
                    "detail": f"Could not match filings for company={company!r}, years={years}.",
                    "meta": {"company": company, "years": years},
                }
            ],
        }

    doc_ids = [d["doc_id"] for d in docs]
    trace.append({
        "step": "filter_extraction",
        "title": "1. Filter Extraction",
        "status": "done",
        "detail": f"Matched {company} • Years: {', '.join(years) if years else 'All'} • {len(doc_ids)} filing(s)",
        "meta": {"company": company, "years": years, "docs_matched": doc_ids, "model": router_model},
    })

    # Build heading trees
    trees_for_router = []
    trees_for_answer = []
    for doc_id in doc_ids:
        doc = store.get_document(doc_id)
        tree_text = store.format_tree_for_llm(doc_id)
        trees_for_router.append(f"=== {doc['source']} ({doc['company']} {doc['year']}) ===\n{tree_text}")
        trees_for_answer.append(f"=== {doc['source']} ===\n{tree_text}")

    heading_tree_text = "\n\n".join(trees_for_answer)

    # Step 2: Route query to sections (using v2.retrieval.ROUTER_PROMPT)
    router_prompt = ROUTER_PROMPT.format(question=question, trees="\n\n".join(trees_for_router))
    section_ids = []
    for _attempt in range(2):
        text = _call_chat(client, router_model, [{"role": "user", "content": router_prompt}], max_tokens=4096)
        try:
            result = _parse_json_response(text)
            section_ids = (
                result.get("section_ids")
                or result.get("sections")
                or result.get("relevant_sections")
                or result.get("ids")
                or []
            )
            if section_ids:
                break
        except Exception:
            fallback_ids = re.findall(r"[A-Za-z0-9_]+::s_\d+", text)
            if fallback_ids:
                section_ids = fallback_ids
                break

    if not section_ids:
        return {
            "mode": "llm",
            "model": answer_model,
            "answer": "INSUFFICIENT DATA — the router could not identify relevant sections in the heading tree.",
            "final_answer": "INSUFFICIENT DATA",
            "filters": {"company": company, "years": years},
            "documents": [{"doc_id": d["doc_id"], "company": d["company"], "year": d["year"], "source": d["source"]} for d in docs],
            "sections": [],
            "iterations": 0,
            "elapsed_ms": int((time.time() - t0) * 1000),
            "trace": trace + [
                {
                    "step": "tree_routing",
                    "title": "2. Heading Tree Routing",
                    "status": "warning",
                    "detail": "Router returned no matching section IDs.",
                    "meta": {},
                }
            ],
        }

    all_section_ids = set(section_ids)
    sections = store.get_sections_by_ids(list(all_section_ids))

    trace.append({
        "step": "tree_routing",
        "title": "2. Heading Tree Routing",
        "status": "done",
        "detail": f"Selected {len(sections)} section(s) from {len(doc_ids)} heading tree(s)",
        "meta": {"selected_ids": [s["section_id"] for s in sections], "model": router_model},
    })

    # Step 3: Iterative answer generation (using v2.retrieval.ANSWER_SYSTEM)
    answer = ""
    final_iter = 1
    for iteration in range(1, MAX_ITERATIONS + 1):
        final_iter = iteration
        system = ANSWER_SYSTEM.format(heading_tree=heading_tree_text)
        token_count = _estimate_tokens(system) + _estimate_tokens(question) + 200
        parts = []
        for s in sections:
            heading = s.get("heading_augmented") or s["heading"]
            part = f"=== [{s['section_id']}] {heading} (Source: {s.get('doc_id', 'unknown')}) ===\n{s['content']}"
            ptoks = _estimate_tokens(part)
            if token_count + ptoks > MAX_CONTEXT_TOKENS:
                break
            parts.append(part)
            token_count += ptoks

        user_msg = f"Document Sections:\n" + "\n\n".join(parts) + f"\n\nQuestion: {question}"
        if iteration > 1:
            user_msg += "\n\n(Additional sections have been appended above based on your previous request.)"

        answer = _call_chat(client, answer_model, [
            {"role": "system", "content": system},
            {"role": "user", "content": user_msg},
        ])

        requested = parse_section_request(answer)
        if not requested:
            trace.append({
                "step": "answer_generation",
                "title": f"3. Synthesis (Iteration {iteration})",
                "status": "done",
                "detail": f"Answered using {len(sections)} section(s) in context.",
                "meta": {"iterations": iteration, "model": answer_model},
            })
            break

        new_ids = find_sections_by_name(store, doc_ids, requested)
        for req in requested:
            if "parent" in req.lower():
                for s in sections:
                    parent = store.get_parent_section(s["section_id"])
                    if parent and parent["section_id"] not in all_section_ids:
                        new_ids.append(parent["section_id"])

        truly_new = [sid for sid in new_ids if sid not in all_section_ids]
        trace.append({
            "step": f"expand_{iteration}",
            "title": f"3.{iteration} Cross-Ref Expansion",
            "status": "done",
            "detail": f"Requested {requested} → loaded {len(truly_new)} additional section(s).",
            "meta": {"requested": requested, "added_ids": truly_new},
        })
        if not truly_new:
            answer = re.sub(r'```json\s*\{[^{}]*"need_sections".*?\}\s*```', "", answer, flags=re.DOTALL).strip()
            break
        sections.extend(store.get_sections_by_ids(truly_new))
        all_section_ids.update(truly_new)

    answer = re.sub(r'```json\s*\{[^{}]*"need_sections".*?\}\s*```', "", answer, flags=re.DOTALL).strip()
    final_line = _extract_final_line(answer)

    return {
        "mode": "llm",
        "model": answer_model,
        "answer": answer,
        "final_answer": final_line,
        "filters": {"company": company, "years": years},
        "documents": [{"doc_id": d["doc_id"], "company": d["company"], "year": d["year"], "source": d["source"]} for d in docs],
        "sections": [
            {
                "section_id": s["section_id"],
                "doc_id": s["doc_id"],
                "heading": s["heading"],
                "heading_augmented": s.get("heading_augmented"),
                "page_start": s.get("page_start"),
                "level": s["level"],
                "preview": s.get("preview", ""),
                "content": s["content"],
            }
            for s in sections
        ],
        "iterations": final_iter,
        "elapsed_ms": int((time.time() - t0) * 1000),
        "trace": trace,
    }


def augment_document_headings(store: TreeStore, doc_id: str, llm_cfg: dict) -> dict:
    """Run v2's 2-pass heading augmentation on a single document."""
    sections = store.get_sections_for_doc(doc_id)
    if not sections:
        raise ValueError(f"Document '{doc_id}' not found.")

    client = _make_client(llm_cfg)
    model = llm_cfg["router_model"]

    headings_payload = [{"id": s["section_id"], "heading": s["heading"]} for s in sections]
    flag_text = _call_chat(
        client,
        model,
        [{"role": "user", "content": FLAG_PROMPT.format(headings_json=json.dumps(headings_payload, indent=2))}],
    )
    flagged = _parse_json_response(flag_text)
    opaque_ids = {r["id"] for r in flagged if r.get("flag") == "opaque"}

    for s in sections:
        if s["section_id"] not in opaque_ids and not s.get("heading_augmented"):
            store.update_heading_augmented(s["section_id"], s["heading"])

    opaque_sections = [s for s in sections if s["section_id"] in opaque_ids]
    augmented_changes = []
    if opaque_sections:
        items = [
            {
                "id": s["section_id"],
                "heading": s["heading"],
                "content_start": (s.get("preview") or s["content"][:300])[:500],
            }
            for s in opaque_sections
        ]
        aug_text = _call_chat(
            client,
            model,
            [{"role": "user", "content": AUGMENT_PROMPT.format(items_json=json.dumps(items, indent=2))}],
        )
        aug_results = _parse_json_response(aug_text)
        aug_map = {r["id"]: r["augmented"] for r in aug_results if "id" in r and "augmented" in r}
        for s in opaque_sections:
            new_h = aug_map.get(s["section_id"], s["heading"])
            store.update_heading_augmented(s["section_id"], new_h)
            if new_h != s["heading"]:
                augmented_changes.append({"section_id": s["section_id"], "from": s["heading"], "to": new_h})

    return {
        "doc_id": doc_id,
        "total_sections": len(sections),
        "opaque_flagged": len(opaque_sections),
        "augmented_count": len(augmented_changes),
        "changes": augmented_changes,
    }
