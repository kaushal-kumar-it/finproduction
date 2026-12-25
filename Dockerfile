# ---- Stage 1: Build React + Vite Frontend ----
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: Lightweight Python FastAPI + SQLite Runtime ----
FROM python:3.12-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860 \
    FINSIGHT_DB_PATH=/app/data/tree.db

# Install lightweight web dependencies only (no torch/docling/opensearch needed!)
COPY requirements-web.txt ./
RUN pip install --no-cache-dir -r requirements-web.txt

# Copy FinSight core code, real FinanceBench results, web app, and built frontend
COPY common/ ./common/
COPY v2/ ./v2/
COPY v1/eval_results.json ./v1/eval_results.json
COPY app/ ./app/
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

# Ensure writable data directory (compatible with HF Spaces non-root uid 1000 too)
RUN mkdir -p /app/data && chmod -R 777 /app/data

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
