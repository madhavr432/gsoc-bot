# GSoC Space — Open-Source Community Chatbot

A conversational discovery assistant for **Google Summer of Code (GSoC)** contributors. Search organizations by domain or tech stack, rank them by multi-year consistency, and inspect accepted past projects and repository links—powered by **Bring Your Own Key (BYOK)** with zero server-side key storage.

---

## Features

- **Hybrid Organization Search (`core/search.py`):** Combines PostgreSQL array/year filtering (`technologies`, `org_years`) with semantic vector search (`pgvector` + `fastembed` `BAAI/bge-small-en-v1.5` ONNX embeddings).
- **Deterministic Consistency Ranking (`core/db.py`):** Ranks candidate organizations by years participated (`years_count`), tie-broken by total accepted GSoC projects (`total_projects`).
- **Multi-Turn Context (`core/tools.py`):** Tracks `candidate_org_ids` and `selected_org_id` across turns for natural follow-ups (*"ML orgs"* → *"Top 5 pls"* → *"Gimme details of #2"*).
- **BYOK Multi-Provider Support (`core/llm_router.py`):** Supports **Google Gemini**, **Groq**, **OpenRouter**, **Anthropic**, **OpenAI**, and **Grok (xAI)** via LangChain tool calling, with curated and custom model selection.
- **Client-Side Key Encryption (`frontend/src/lib/crypto.ts`):** API keys are encrypted in the browser with Web Crypto **AES-GCM** in `sessionStorage`, automatically wiped when the tab closes, and never saved or logged on the backend.
- **Retro-Editorial 3-Column Workspace (`frontend/`):** React + Vite + Tailwind CSS chat interface with quick queries, inline org cards, and a live **Details** inspector panel.

---

## Dataset Coverage

Built from open community GSoC archives (`api.gsocorganizations.dev` and `rohanmalhotracodes/GSoC-Organizations`, `2016–2026`):

- **519** unique organizations (all embedded with 384-dim vectors)
- **2,131** organization-year participation records
- **12,095** accepted GSoC projects
- **2,925** mapped repository entries (GitHub, GitLab, and external hosts)

---

## Repository Structure

```text
gsoc-chatbot/
├── pipeline/
│   └── build_db.py         # One-time loader: parses GSoC JSONs, computes embeddings, populates Postgres
├── core/
│   ├── db.py               # PostgreSQL queries, consistency ranking & org detail lookups
│   ├── search.py           # Hybrid SQL filter + fastembed/pgvector semantic search
│   ├── tools.py            # Tool schemas (search_orgs, rank_orgs, get_org_details) & execution
│   └── llm_router.py       # Unified LangChain BYOK router across 6 cloud providers
├── backend/
│   └── main.py             # FastAPI app (/health, /providers, /orgs/{org_id}, /chat) + CORS
├── frontend/
│   ├── src/
│   │   ├── App.tsx         # 3-column workspace & session state
│   │   ├── components/     # DetailsPanel, KeyModal, MessageBubble, OrgCard, WakeBanner
│   │   └── lib/            # crypto.ts (AES-GCM sessionStorage) & api.ts
│   └── package.json
└── requirements.txt
```

---

## Local Development

### Prerequisites
- **Python 3.12+** (recommended for `fastembed` / `onnxruntime` wheels)
- **Node.js 20+** and **npm**
- A **PostgreSQL** database with the `pgvector` extension enabled (e.g., Supabase Session pooler URI or Neon)

### 1. Backend Setup
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create a `.env` file in the repository root:
```env
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

*(First-time DB setup only)* Place `organizations.json` and `curated-repositories.json` inside `data/` and run:
```powershell
python pipeline/build_db.py
```

Start the FastAPI server from the repository root:
```powershell
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
```

Create `frontend/.env.local`:
```env
VITE_API_URL=http://127.0.0.1:8000
```

Start the Vite dev server:
```powershell
npm run dev
```

Open **`http://localhost:5173`**, click **Add API Key**, and start chatting.

---

## Deployment (Render + Vercel)

### Backend on Render (Free Tier)
- **Root Directory:** *(repo root)*
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables:**
  - `PYTHON_VERSION=3.12.8`
  - `DATABASE_URL=<your-postgres-session-pooler-uri>`
  - `ALLOWED_ORIGINS=https://<your-app>.vercel.app,http://localhost:5173`

### Frontend on Vercel
- **Root Directory:** `frontend`
- **Framework Preset:** `Vite` (`npm run build` → `dist`)
- **Environment Variable:**
  - `VITE_API_URL=https://<your-render-service>.onrender.com`
