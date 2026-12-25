"""Lightweight document parser producing FinSight v2 heading trees.

Supports PDF (via pypdf), Markdown (.md), and plain text (.txt) without
requiring heavy ML/torch/docling dependencies on free-tier hosting.
"""

from __future__ import annotations

import io
import re
from typing import Optional

from pypdf import PdfReader


# Heading patterns ordered from highest to lowest structural level
_PART_RE = re.compile(r"^PART\s+(?:I{1,3}|IV|V|\d+)\b.*$", re.IGNORECASE)
_ITEM_RE = re.compile(r"^ITEM\s+\d+[A-Z]?(?:[.\-:\s]+.+)?$", re.IGNORECASE)
_NOTE_RE = re.compile(r"^NOTE\s+\d+[A-Z]?(?:\s*[.\-:\u2013\u2014]+\s*.+)?$", re.IGNORECASE)
_MD_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
_NUM_SECTION_RE = re.compile(r"^(\d+(?:\.\d+){0,2})[.)]\s+([A-Z][^\n]{3,90})$")
_FS_HEADER_RE = re.compile(
    r"^(?:CONDENSED\s+)?CONSOLIDATED\s+(?:STATEMENTS?\s+OF\s+|BALANCE\s+SHEETS?)[A-Z\s,&()'-]{0,80}$"
)


def _slugify(text: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9]+", "_", text.strip()).strip("_")
    return clean.upper()[:48] or "DOC"


def _make_preview(content: str, limit: int = 280) -> str:
    flat = re.sub(r"\s+", " ", content).strip()
    if len(flat) <= limit:
        return flat
    cut = flat[:limit]
    last_period = cut.rfind(".")
    if last_period > 100:
        return cut[: last_period + 1]
    return cut.rstrip() + "..."


def _classify_heading(line: str) -> Optional[tuple[int, str]]:
    """Return (level, clean_heading) if line looks like a document heading."""
    s = line.strip()
    if not s or len(s) > 120:
        return None

    # Markdown headings
    m = _MD_RE.match(s)
    if m:
        return (len(m.group(1)) - 1, m.group(2).strip())

    # Filter out obvious sentence fragments / numeric rows
    if s.endswith((".", ",", ";")) and not _ITEM_RE.match(s):
        return None
    if re.search(r"\$?\d[\d,]*\.\d{2}", s) and not _ITEM_RE.match(s) and not _NOTE_RE.match(s):
        return None

    if _PART_RE.match(s) and len(s) <= 80:
        return (0, s)
    if _ITEM_RE.match(s) and len(s) <= 110:
        return (1, s)
    if _FS_HEADER_RE.match(s) and len(s) <= 100:
        return (1, s)
    if _NOTE_RE.match(s) and len(s) <= 100:
        return (2, s)

    # ALL-CAPS short standalone heading (must contain at least 3 letters, not mostly digits)
    letters = sum(1 for ch in s if ch.isalpha())
    digits = sum(1 for ch in s if ch.isdigit())
    if (
        3 <= len(s) <= 72
        and letters >= 4
        and digits <= 4
        and s == s.upper()
        and any(c.isalpha() for c in s)
        and not s.startswith(("(", "TOTAL ", "NET ", "CASH ", "LESS:", "SEE ", "$"))
        and len(s.split()) <= 10
    ):
        return (2, s)

    m = _NUM_SECTION_RE.match(s)
    if m:
        depth = m.group(1).count(".")
        return (min(depth + 1, 3), s)

    return None


def _guess_company_year(filename: str, override_company: str = "", override_year: str = "") -> tuple[str, str]:
    base = re.sub(r"\.(pdf|md|txt|markdown)$", "", filename, flags=re.IGNORECASE)
    year = override_year.strip()
    if not year:
        ym = re.search(r"(19|20)\d{2}", base)
        year = ym.group(0) if ym else "2024"

    company = override_company.strip()
    if not company:
        cm = re.match(r"^([A-Za-z][A-Za-z0-9&\-. ]*?)[\s_\-](?:19|20)\d{2}", base)
        company = cm.group(1).strip(" _-").upper() if cm else _slugify(base.split("_")[0])

    return company, year


def extract_pages_from_bytes(data: bytes, filename: str) -> list[tuple[int, str]]:
    """Return list of (page_number, text)."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(data))
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            pages.append((idx, text))
        return pages

    # Plain text / Markdown
    decoded = data.decode("utf-8", errors="replace")
    return [(1, decoded)]


def parse_document_to_tree(
    data: bytes,
    filename: str,
    company: str = "",
    year: str = "",
) -> dict:
    """Parse uploaded PDF/MD/TXT bytes into a TreeStore-compatible document dict."""
    pages = extract_pages_from_bytes(data, filename)
    resolved_company, resolved_year = _guess_company_year(filename, company, year)
    base_name = re.sub(r"\.(pdf|md|txt|markdown)$", "", filename, flags=re.IGNORECASE)
    doc_id = _slugify(base_name)
    if resolved_year and resolved_year not in doc_id:
        doc_id = f"{_slugify(resolved_company)}_{resolved_year}_{doc_id[:20]}"

    sections: list[dict] = []
    heading_stack: list[tuple[int, int]] = []  # (section_idx, level)
    current_idx: Optional[int] = None
    counter = 0

    def push_section(heading: str, level: int, page_no: int) -> int:
        nonlocal counter, current_idx
        sid = f"s_{counter}"
        counter += 1
        parent_id = None
        while heading_stack and heading_stack[-1][1] >= level:
            heading_stack.pop()
        if heading_stack:
            parent_idx = heading_stack[-1][0]
            parent_id = sections[parent_idx]["id"]
            sections[parent_idx]["children"].append(sid)

        sections.append({
            "id": sid,
            "heading": heading,
            "level": level,
            "parent_id": parent_id,
            "page_start": page_no,
            "content_parts": [],
            "children": [],
        })
        idx = len(sections) - 1
        heading_stack.append((idx, level))
        current_idx = idx
        return idx

    seen_headings_per_page: set[str] = set()
    for page_no, text in pages:
        seen_headings_per_page.clear()
        lines = text.splitlines()
        for raw_line in lines:
            line = raw_line.strip()
            if not line:
                continue

            classified = _classify_heading(line)
            if classified:
                level, clean_h = classified
                norm = clean_h.lower()
                # Avoid duplicate running headers on the same page
                if norm not in seen_headings_per_page:
                    seen_headings_per_page.add(norm)
                    push_section(clean_h, level, page_no)
                    continue

            if current_idx is None:
                push_section("(Preamble)", 0, page_no)
            sections[current_idx]["content_parts"].append(line)

    # Fallback: if a PDF had no detectable headings (or only 1 giant section),
    # split by page groups so tree routing still works cleanly.
    meaningful_nonempty = [s for s in sections if "".join(s["content_parts"]).strip()]
    if len(meaningful_nonempty) <= 1 and len(pages) > 1:
        sections = []
        counter = 0
        for page_no, text in pages:
            cleaned = text.strip()
            if not cleaned:
                continue
            first_line = next((ln.strip() for ln in cleaned.splitlines() if ln.strip()), f"Page {page_no}")
            label = first_line[:65] if len(first_line) > 8 else f"Page {page_no}"
            sid = f"s_{counter}"
            counter += 1
            sections.append({
                "id": sid,
                "heading": f"Page {page_no} — {label}",
                "level": 1,
                "parent_id": None,
                "page_start": page_no,
                "content_parts": [cleaned],
                "children": [],
            })

    # Finalize content + previews
    final_sections = []
    for s in sections:
        content = "\n".join(s.pop("content_parts")).strip()
        s["content"] = content
        s["preview"] = _make_preview(content)
        final_sections.append(s)

    if not final_sections:
        raise ValueError("No readable text could be extracted from this file.")

    return {
        "doc_id": doc_id,
        "company": resolved_company,
        "year": resolved_year,
        "source": filename,
        "sections": final_sections,
    }
