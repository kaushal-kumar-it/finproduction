"""Seed sample SEC 10-K excerpt filings into SQLite on first launch.

These are clearly labeled *sample demo filings* for a fictional company
(NovaTech Industries) so visitors can immediately explore FinSight v2's
heading-tree routing, opaque heading augmentation, and financial reasoning
without needing to upload a PDF first.
"""

from __future__ import annotations

from v2.store import TreeStore


SAMPLE_DOC_IDS = {"NOVATECH_2024_10K", "NOVATECH_2023_10K"}

SAMPLE_QUESTIONS = [
    {
        "label": "Capital Expenditure (FY2024)",
        "question": "What was NovaTech's FY2024 capital expenditure (PP&E purchases), and what percentage of revenue was it?",
        "company": "NOVATECH",
    },
    {
        "label": "YoY Revenue Growth",
        "question": "How much did NovaTech's total revenue grow from FY2023 to FY2024, and which segment drove the increase?",
        "company": "NOVATECH",
    },
    {
        "label": "Goodwill & Impairment",
        "question": "Did NovaTech record any goodwill impairment in FY2024, and what was ending goodwill?",
        "company": "NOVATECH",
    },
    {
        "label": "Liquidity & Debt",
        "question": "What is NovaTech's FY2024 quick ratio and total long-term debt maturity in 2026?",
        "company": "NOVATECH",
    },
]


def _make_section(sid, heading, level, parent_id, page_start, content, children=None, augmented=None):
    preview = content.replace("\n", " ").strip()
    if len(preview) > 220:
        preview = preview[:220].rstrip() + "..."
    return {
        "id": sid,
        "heading": heading,
        "heading_augmented": augmented,
        "level": level,
        "parent_id": parent_id,
        "page_start": page_start,
        "preview": preview,
        "content": content,
        "children": children or [],
    }


def build_sample_documents() -> list[dict]:
    doc_2024 = {
        "doc_id": "NOVATECH_2024_10K",
        "company": "NOVATECH",
        "year": "2024",
        "source": "NOVATECH_2024_10K_SAMPLE.pdf",
        "sections": [
            _make_section(
                "s_0",
                "PART I",
                0,
                None,
                1,
                "SAMPLE DEMO FILING — NovaTech Industries, Inc. Form 10-K excerpt for the fiscal year ended December 31, 2024. Figures are fictional and provided solely to demonstrate FinSight v2 tree-based section routing.",
                children=["s_1", "s_2"],
            ),
            _make_section(
                "s_1",
                "Item 1. Business",
                1,
                "s_0",
                3,
                "NovaTech Industries designs and delivers industrial automation hardware, embedded vision software, and recurring cloud telemetry services. The company operates through three reportable segments: Cloud Analytics, Smart Robotics, and Legacy Sensors.\n\nAs of December 31, 2024, NovaTech served 14,200 enterprise customers across North America (58% of revenue), Europe (27%), and Asia-Pacific (15%). Headcount stood at 8,450 full-time employees.",
            ),
            _make_section(
                "s_2",
                "Item 1A. Risk Factors",
                1,
                "s_0",
                11,
                "Key operational and financial risks include: (1) semiconductor component lead-time volatility affecting Smart Robotics gross margins; (2) foreign currency translation headwinds from EUR and JPY exposure; (3) customer concentration where our top 5 enterprise accounts represent 19% of consolidated net sales; and (4) cybersecurity and AI governance compliance obligations in the EU and US.",
            ),
            _make_section(
                "s_3",
                "PART II",
                0,
                None,
                28,
                "Part II contains Management's Discussion and Analysis (Item 7), Audited Consolidated Financial Statements (Item 8), and Notes to Consolidated Financial Statements.",
                children=["s_4", "s_5"],
            ),
            _make_section(
                "s_4",
                "Item 7. Management's Discussion and Analysis of Financial Condition and Results of Operations",
                1,
                "s_3",
                29,
                "Overview (FY2024 vs FY2023):\nConsolidated net revenue increased to $4,820 million in FY2024 from $4,190 million in FY2023, representing year-over-year growth of +15.0% (+$630 million). Cloud Analytics was the primary growth driver, expanding +28.4% YoY from $1,620 million to $2,080 million as net dollar retention reached 118%.\n\nOperating margin expanded by 190 basis points to 19.6% (from 17.7% in FY2023), reflecting cloud gross margin leverage and disciplined R&D prioritization. Management expects FY2025 capital expenditures to remain in the 5.5% to 6.5% of revenue range to support next-generation edge compute testing labs.\n\nSee Note 7 for goodwill impairment testing and Note 12 for long-term debt maturity schedules.",
            ),
            _make_section(
                "s_5",
                "Item 8. Financial Statements and Supplementary Data",
                1,
                "s_3",
                46,
                "Consolidated Financial Statements for NovaTech Industries, Inc. (in USD millions, except per share data).",
                children=["s_6", "s_7", "s_8", "s_9", "s_10"],
            ),
            _make_section(
                "s_6",
                "CONSOLIDATED STATEMENTS OF INCOME (In millions, except per share data)",
                2,
                "s_5",
                47,
                "Columns: FY 2024 | FY 2023 | FY 2022\n\n"
                "Net revenue: FY 2024: $4,820 | FY 2023: $4,190 | FY 2022: $3,710\n"
                "Cost of goods sold (COGS): FY 2024: $1,928 | FY 2023: $1,760 | FY 2022: $1,632\n"
                "Gross profit: FY 2024: $2,892 | FY 2023: $2,430 | FY 2022: $2,078\n"
                "Research and development (R&D): FY 2024: $723 | FY 2023: $628 | FY 2022: $557\n"
                "Selling, general and administrative (SG&A): FY 2024: $1,224 | FY 2023: $1,060 | FY 2022: $985\n"
                "Operating income: FY 2024: $945 | FY 2023: $742 | FY 2022: $536\n"
                "Interest expense: FY 2024: $(68) | FY 2023: $(74) | FY 2022: $(62)\n"
                "Income before income taxes: FY 2024: $877 | FY 2023: $668 | FY 2022: $474\n"
                "Provision for income taxes: FY 2024: $(175) | FY 2023: $(140) | FY 2022: $(99)\n"
                "Net income: FY 2024: $702 | FY 2023: $528 | FY 2022: $375\n"
                "Diluted EPS: FY 2024: $3.86 | FY 2023: $2.92 | FY 2022: $2.08",
            ),
            _make_section(
                "s_7",
                "CONSOLIDATED BALANCE SHEETS (In millions)",
                2,
                "s_5",
                49,
                "Columns: Dec 31, 2024 | Dec 31, 2023\n\n"
                "Assets\n"
                "Cash and cash equivalents: Dec 31, 2024: $1,140 | Dec 31, 2023: $895\n"
                "Short-term marketable securities: Dec 31, 2024: $320 | Dec 31, 2023: $260\n"
                "Accounts receivable, net: Dec 31, 2024: $640 | Dec 31, 2023: $585\n"
                "Inventories: Dec 31, 2024: $410 | Dec 31, 2023: $445\n"
                "Total current assets: Dec 31, 2024: $2,510 | Dec 31, 2023: $2,185\n"
                "Property, plant and equipment, net (PP&E): Dec 31, 2024: $1,085 | Dec 31, 2023: $962\n"
                "Goodwill: Dec 31, 2024: $1,420 | Dec 31, 2023: $1,310\n"
                "Intangible assets, net: Dec 31, 2024: $512 | Dec 31, 2023: $488\n"
                "Total assets: Dec 31, 2024: $5,527 | Dec 31, 2023: $4,945\n\n"
                "Liabilities and Stockholders' Equity\n"
                "Accounts payable: Dec 31, 2024: $420 | Dec 31, 2023: $390\n"
                "Deferred revenue (current): Dec 31, 2024: $610 | Dec 31, 2023: $495\n"
                "Current portion of long-term debt: Dec 31, 2024: $150 | Dec 31, 2023: $125\n"
                "Total current liabilities: Dec 31, 2024: $1,180 | Dec 31, 2023: $1,010\n"
                "Long-term debt, net of current portion: Dec 31, 2024: $1,350 | Dec 31, 2023: $1,500\n"
                "Total liabilities: Dec 31, 2024: $2,530 | Dec 31, 2023: $2,510\n"
                "Total stockholders' equity: Dec 31, 2024: $2,997 | Dec 31, 2023: $2,435",
            ),
            _make_section(
                "s_8",
                "CONSOLIDATED STATEMENTS OF CASH FLOWS (In millions)",
                2,
                "s_5",
                51,
                "Columns: FY 2024 | FY 2023 | FY 2022\n\n"
                "Operating Activities\n"
                "Net income: FY 2024: $702 | FY 2023: $528 | FY 2022: $375\n"
                "Depreciation and amortization: FY 2024: $194 | FY 2023: $176 | FY 2022: $152\n"
                "Stock-based compensation: FY 2024: $118 | FY 2023: $102 | FY 2022: $89\n"
                "Net cash provided by operating activities: FY 2024: $1,088 | FY 2023: $842 | FY 2022: $645\n\n"
                "Investing Activities\n"
                "Purchases of property, plant and equipment (CapEx): FY 2024: $(276) | FY 2023: $(235) | FY 2022: $(204)\n"
                "Acquisitions, net of cash acquired: FY 2024: $(145) | FY 2023: $0 | FY 2022: $(92)\n"
                "Net cash used in investing activities: FY 2024: $(421) | FY 2023: $(235) | FY 2022: $(296)\n\n"
                "Financing Activities\n"
                "Repayments of long-term debt: FY 2024: $(150) | FY 2023: $(100) | FY 2022: $(75)\n"
                "Repurchases of common stock: FY 2024: $(272) | FY 2023: $(210) | FY 2022: $(150)\n"
                "Net cash used in financing activities: FY 2024: $(422) | FY 2023: $(310) | FY 2022: $(225)",
            ),
            _make_section(
                "s_9",
                "Note 7",
                2,
                "s_5",
                64,
                "Goodwill and Intangible Assets (in USD millions):\n"
                "Goodwill balance increased from $1,310 million at December 31, 2023 to $1,420 million at December 31, 2024, driven by $110 million of goodwill recognized from the acquisition of EdgeGrid Vision Corp. (closed May 2024).\n\n"
                "Columns: Dec 31, 2024 | Dec 31, 2023\n"
                "Cloud Analytics goodwill: Dec 31, 2024: $810 | Dec 31, 2023: $700\n"
                "Smart Robotics goodwill: Dec 31, 2024: $495 | Dec 31, 2023: $495\n"
                "Legacy Sensors goodwill: Dec 31, 2024: $115 | Dec 31, 2023: $115\n"
                "Total goodwill: Dec 31, 2024: $1,420 | Dec 31, 2023: $1,310\n\n"
                "Annual impairment testing performed in Q4 FY2024 confirmed that the fair value of each reporting unit substantially exceeded its carrying value. No goodwill impairment losses were recorded in FY2024, FY2023, or FY2022.",
                augmented="Note 7 -- Goodwill and Intangible Assets (Impairment Testing)",
            ),
            _make_section(
                "s_10",
                "Note 12",
                2,
                "s_5",
                73,
                "Long-Term Debt and Maturity Schedule (in USD millions):\n"
                "Total debt principal at December 31, 2024 was $1,500 million ($150 million current portion and $1,350 million non-current), carrying a weighted-average fixed interest rate of 4.42%.\n\n"
                "Scheduled Principal Maturities:\n"
                "2025: $150 million\n"
                "2026: $350 million\n"
                "2027: $400 million\n"
                "2028: $250 million\n"
                "2029 and thereafter: $350 million\n"
                "Total debt principal: $1,500 million\n\n"
                "NovaTech also maintains an undrawn $600 million senior revolving credit facility maturing in 2028.",
                augmented="Note 12 -- Long-Term Debt and Maturity Schedule",
            ),
            _make_section(
                "s_11",
                "Note 15",
                2,
                "s_5",
                81,
                "Segment Revenue and Operating Income (in USD millions):\n"
                "Columns: FY 2024 | FY 2023 | FY 2022\n\n"
                "Cloud Analytics revenue: FY 2024: $2,080 | FY 2023: $1,620 | FY 2022: $1,240\n"
                "Smart Robotics revenue: FY 2024: $1,910 | FY 2023: $1,720 | FY 2022: $1,590\n"
                "Legacy Sensors revenue: FY 2024: $830 | FY 2023: $850 | FY 2022: $880\n"
                "Total consolidated revenue: FY 2024: $4,820 | FY 2023: $4,190 | FY 2022: $3,710\n\n"
                "Segment Operating Income:\n"
                "Cloud Analytics operating income: FY 2024: $562 | FY 2023: $389\n"
                "Smart Robotics operating income: FY 2024: $305 | FY 2023: $272\n"
                "Legacy Sensors operating income: FY 2024: $78 | FY 2023: $81",
                augmented="Note 15 -- Segment Revenue and Operating Income Breakdown",
            ),
        ],
    }

    doc_2023 = {
        "doc_id": "NOVATECH_2023_10K",
        "company": "NOVATECH",
        "year": "2023",
        "source": "NOVATECH_2023_10K_SAMPLE.pdf",
        "sections": [
            _make_section(
                "s_0",
                "Item 7. MD&A (FY2023 Summary)",
                1,
                None,
                25,
                "SAMPLE DEMO FILING — NovaTech Industries, Inc. FY2023 Form 10-K excerpt.\nTotal FY2023 revenue was $4,190 million (+12.9% YoY vs $3,710 million in FY2022). Free cash flow was $607 million ($842M operating cash flow minus $235M CapEx). Operating income rose 38.4% YoY to $742 million.",
            ),
            _make_section(
                "s_1",
                "Note 7",
                1,
                None,
                58,
                "Goodwill totaled $1,310 million at December 31, 2023, unchanged from FY2022. No acquisitions closed during FY2023 and zero impairment charges were recorded.",
                augmented="Note 7 -- Goodwill Summary (FY2023)",
            ),
        ],
    }

    return [doc_2024, doc_2023]


def seed_if_empty(store: TreeStore) -> int:
    """Seed sample filings only when the database has zero documents."""
    existing = store.get_completed_docs()
    if existing:
        return 0
    return seed_sample_documents(store)


def seed_sample_documents(store: TreeStore) -> int:
    docs = build_sample_documents()
    for doc in docs:
        store.save_document(doc)
        # Apply pre-augmented headings directly so users see FinSight's opaque heading cleanup immediately
        for sec in doc["sections"]:
            aug = sec.get("heading_augmented")
            if aug:
                store.update_heading_augmented(f"{doc['doc_id']}::{sec['id']}", aug)
    return len(docs)
