"""FastAPI backend for FinSight — Tree-Based Financial Document Intelligence.

Serves:
  - /api/* REST endpoints (documents, heading trees, PDF upload, v2 query, augmentation, real v1 vs v2 benchmark)
  - Built React SPA from frontend/dist/ on all other routes
"""

from __future__ import annotations

import json
import os
import threading
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from openai import APIError, AuthenticationError, RateLimitError
from pydantic import BaseModel, Field

from app.benchmark import get_benchmark_data, query_benchmark_items
from app.engine import (
    PROVIDER_PRESETS,
    augment_document_headings,
    resolve_llm_config,
    run_query,
)
from app.parser import parse_document_to_tree
from app.seed_data import SAMPLE_DOC_IDS, SAMPLE_QUESTIONS, seed_if_empty, seed_sample_documents
from v2.store import TreeStore

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.environ.get("FINSIGHT_DB_PATH", os.path.join(ROOT_DIR, "v2", "tree.db"))
FRONTEND_DIST = os.path.join(ROOT_DIR, "frontend", "dist")
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB

_store_lock = threading.RLock()
_store: Optional[TreeStore] = None


def get_store() -> TreeStore:
    global _store
    if _store is None:
        _store = TreeStore(DB_PATH)
    return _store


@asynccontextmanager
async def lifespan(_app: FastAPI):
    with _store_lock:
        store = get_store()
        seeded = seed_if_empty(store)
        if seeded:
            print(f"[FinSight] Seeded {seeded} sample filing(s) into {DB_PATH}")
    yield
    with _store_lock:
        if _store is not None:
            _store.close()


app = FastAPI(
    title="FinSight API",
    description="Vectorless Tree-Based Section Routing for Financial Filings",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LLMOverride(BaseModel):
    api_key: Optional[str] = None
    provider: Optional[str] = None
    base_url: Optional[str] = None
    router_model: Optional[str] = None
    answer_model: Optional[str] = None


class QueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    company_hint: Optional[str] = None
    llm: Optional[LLMOverride] = None


class AugmentRequest(BaseModel):
    llm: Optional[LLMOverride] = None


@app.get("/api/health")
def health():
    with _store_lock:
        doc_count = len(get_store().get_completed_docs())
    return {"status": "ok", "documents": doc_count, "db_path": DB_PATH}


@app.get("/api/config")
def config():
    server_cfg = resolve_llm_config()
    with _store_lock:
        companies = get_store().get_all_companies()
    return {
        "server_llm_configured": bool(server_cfg),
        "server_provider": server_cfg["provider"] if server_cfg else None,
        "server_router_model": server_cfg["router_model"] if server_cfg else None,
        "server_answer_model": server_cfg["answer_model"] if server_cfg else None,
        "providers": PROVIDER_PRESETS,
        "companies": companies,
        "sample_questions": SAMPLE_QUESTIONS,
        "max_upload_mb": MAX_UPLOAD_BYTES // (1024 * 1024),
    }


@app.get("/api/documents")
def list_documents():
    with _store_lock:
        store = get_store()
        rows = store.conn.execute(
            """
            SELECT d.doc_id, d.company, d.year, d.source,
                   COUNT(s.section_id) AS section_count,
                   SUM(CASE WHEN s.heading_augmented IS NOT NULL AND s.heading_augmented != s.heading THEN 1 ELSE 0 END) AS augmented_count
            FROM documents d
            LEFT JOIN sections s ON s.doc_id = d.doc_id
            GROUP BY d.doc_id
            ORDER BY d.company ASC, d.year DESC, d.doc_id ASC
            """
        ).fetchall()
    docs = []
    for r in rows:
        item = dict(r)
        item["is_sample"] = item["doc_id"] in SAMPLE_DOC_IDS
        docs.append(item)
    return {"documents": docs}


@app.post("/api/documents/seed")
def restore_samples():
    with _store_lock:
        count = seed_sample_documents(get_store())
    return {"seeded": count}


@app.get("/api/documents/{doc_id}/tree")
def get_document_tree(doc_id: str):
    with _store_lock:
        store = get_store()
        doc = store.get_document(doc_id)
        if not doc:
            raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
        sections = store.get_sections_for_doc(doc_id)
        sections.sort(key=lambda s: int(s["section_id"].split("::s_")[-1]))

    nodes = [
        {
            "section_id": s["section_id"],
            "heading": s["heading"],
            "heading_augmented": s.get("heading_augmented"),
            "display_heading": s.get("heading_augmented") or s["heading"],
            "is_augmented": bool(s.get("heading_augmented") and s["heading_augmented"] != s["heading"]),
            "level": s["level"],
            "parent_id": s["parent_id"],
            "page_start": s.get("page_start"),
            "preview": s.get("preview", ""),
            "char_count": len(s.get("content") or ""),
            "children": json.loads(s["children"]) if s.get("children") else [],
        }
        for s in sections
    ]
    return {
        "document": {**doc, "is_sample": doc_id in SAMPLE_DOC_IDS},
        "sections": nodes,
    }


@app.get("/api/sections/{section_id:path}")
def get_section_detail(section_id: str):
    with _store_lock:
        sec = get_store().get_section(section_id)
    if not sec:
        raise HTTPException(status_code=404, detail=f"Section '{section_id}' not found.")
    return {
        "section_id": sec["section_id"],
        "doc_id": sec["doc_id"],
        "heading": sec["heading"],
        "heading_augmented": sec.get("heading_augmented"),
        "display_heading": sec.get("heading_augmented") or sec["heading"],
        "level": sec["level"],
        "parent_id": sec["parent_id"],
        "page_start": sec.get("page_start"),
        "content": sec["content"],
    }


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    company: str = Form(""),
    year: str = Form(""),
):
    filename = file.filename or "document.pdf"
    lower = filename.lower()
    if not lower.endswith((".pdf", ".md", ".txt", ".markdown")):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a PDF (.pdf), Markdown (.md), or Text (.txt) file.",
        )

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB free-tier upload limit.",
        )

    try:
        tree = parse_document_to_tree(data, filename, company=company, year=year)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse document: {exc}")

    with _store_lock:
        store = get_store()
        # Avoid clobbering existing doc IDs silently on re-upload of different files
        store.save_document(tree)

    return {
        "doc_id": tree["doc_id"],
        "company": tree["company"],
        "year": tree["year"],
        "source": tree["source"],
        "section_count": len(tree["sections"]),
    }


@app.post("/api/documents/{doc_id}/augment")
def augment_doc(doc_id: str, req: AugmentRequest):
    llm = req.llm or LLMOverride()
    cfg = resolve_llm_config(
        api_key=llm.api_key,
        base_url=llm.base_url,
        provider=llm.provider,
        router_model=llm.router_model,
        answer_model=llm.answer_model,
    )
    if not cfg:
        raise HTTPException(
            status_code=400,
            detail="Heading augmentation requires an LLM API key. Open Settings to add a free Gemini, Groq, or OpenAI key.",
        )
    try:
        with _store_lock:
            result = augment_document_headings(get_store(), doc_id, cfg)
        return result
    except AuthenticationError:
        raise HTTPException(status_code=401, detail="Invalid API key. Check your key in Settings.")
    except RateLimitError as exc:
        raise HTTPException(status_code=429, detail=f"LLM rate limit reached: {exc}")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except APIError as exc:
        raise HTTPException(status_code=502, detail=f"LLM provider error: {exc}")


@app.delete("/api/documents/{doc_id}")
def delete_doc(doc_id: str):
    with _store_lock:
        deleted = get_store().delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    return {"deleted": doc_id}


@app.post("/api/query")
def query_documents(req: QueryRequest):
    llm = req.llm or LLMOverride()
    cfg = resolve_llm_config(
        api_key=llm.api_key,
        base_url=llm.base_url,
        provider=llm.provider,
        router_model=llm.router_model,
        answer_model=llm.answer_model,
    )
    try:
        with _store_lock:
            return run_query(get_store(), req.question, company_hint=req.company_hint, llm_cfg=cfg)
    except AuthenticationError:
        raise HTTPException(status_code=401, detail="Invalid API key. Check your provider & key in Settings.")
    except RateLimitError as exc:
        raise HTTPException(status_code=429, detail=f"LLM rate limit reached: {exc}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except APIError as exc:
        raise HTTPException(status_code=502, detail=f"LLM provider error: {exc}")


@app.get("/api/benchmark")
def benchmark_summary():
    data = get_benchmark_data()
    return {
        "v1_summary": data["v1_summary"],
        "v2_summary": data["v2_summary"],
        "head_to_head": data["head_to_head"],
        "companies": data["companies"],
        "question_types": data["question_types"],
    }


@app.get("/api/benchmark/results")
def benchmark_results(
    search: str = Query(""),
    company: str = Query(""),
    question_type: str = Query(""),
    outcome: str = Query(""),
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    return query_benchmark_items(
        search=search,
        company=company,
        question_type=question_type,
        outcome=outcome,
        limit=limit,
        offset=offset,
    )


# Serve built frontend SPA in production
if os.path.isdir(FRONTEND_DIST):
    assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = os.path.join(FRONTEND_DIST, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))
else:
    @app.get("/")
    def root_info():
        return JSONResponse({
            "name": "FinSight API",
            "status": "running",
            "message": "Frontend bundle not built yet. Run `cd frontend && npm install && npm run build`.",
            "docs": "/docs",
        })
