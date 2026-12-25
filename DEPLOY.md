# Deploy FinSight on the Internet for Free

FinSight is packaged as a single lightweight Docker container (**FastAPI + SQLite + TypeScript React SPA**, no vector database, no GPU, no OpenSearch).

> **Note:** Hugging Face Spaces now requires a paid PRO plan for new Docker/Gradio Spaces (only Static Spaces remain free). Use **Render (Free Docker Web Service, no credit card)** or **Koyeb (Free tier)** instead.

---

## Option 1: Render (Recommended — Free Docker, No Credit Card)

Includes **512 MB RAM**, **750 free hours/month**, HTTPS URL (`https://finsight-web.onrender.com`), and zero credit card required. Free services sleep after 15 min idle and take ~50–60s to wake.

### Step 1: Push this folder to GitHub
Create an empty repository on [github.com/new](https://github.com/new) named `finsight`, then run:

```bash
cd /home/kaushal/Documents/finsight-main
git init
git branch -M main
git add .
git commit -m "Deploy FinSight v2 web app"
git remote add origin https://github.com/<YOUR_USERNAME>/finsight.git
git push -u origin main
```

### Step 2: Deploy on Render
1. Sign up / log in at [render.com](https://render.com) with GitHub.
2. Click **New + → Web Service** (or **Blueprint** to auto-read `render.yaml`).
3. Select your `finsight` repo.
4. Set:
   - **Language / Runtime**: **Docker**
   - **Instance Type**: **Free**
5. *(Optional)* Under **Environment Variables**, add one free key so visitors get full LLM answers automatically:
   - `GEMINI_API_KEY` (free from [aistudio.google.com/apikey](https://aistudio.google.com/apikey))
   - or `GROQ_API_KEY` (free from [console.groq.com/keys](https://console.groq.com/keys))
   - or `OPENAI_API_KEY`
6. Click **Create Web Service**. Wait ~2–3 min for Docker build → open your live `https://...onrender.com` URL!

---

## Option 2: Koyeb (Free Tier Docker Host)

1. Sign up at [koyeb.com](https://www.koyeb.com) with GitHub.
2. **Create Service → GitHub** → select your `finsight` repo.
3. Choose **Dockerfile** build, port `7860`, and the **Free** instance (512 MB RAM, sleeps after 1h idle).
4. Click **Deploy**.

---

## Run Locally

```bash
# 1. Build TypeScript frontend
cd frontend && npm install && npm run build && cd ..

# 2. Install Python backend deps & launch
uv venv .venv
uv pip install -p .venv/bin/python -r requirements-web.txt
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000
