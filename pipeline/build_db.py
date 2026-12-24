from dotenv import load_dotenv
load_dotenv()
import psycopg
import os
import json
from urllib.parse import urlparse
from pathlib import Path
import re
DB_URL = os.getenv("DATABASE_URL")
if not DB_URL:
    raise RuntimeError("DATABASE_URL not set")
def init_schema(conn):
    with conn.cursor() as cur:
        cur.execute("""CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS organizations (
    id SERIAL PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT,
    website_url TEXT,
    image_url TEXT,
    technologies TEXT[] NOT NULL DEFAULT '{}',
    topics TEXT[] NOT NULL DEFAULT '{}',
    years_count INTEGER NOT NULL,
    total_projects INTEGER NOT NULL,
    first_year INTEGER,
    last_year INTEGER,
    hosting_type TEXT NOT NULL DEFAULT 'other',
    github_org TEXT,
    embedding VECTOR(384),
    snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS org_years (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    projects_count INTEGER NOT NULL,
    UNIQUE(org_id, year)
);

CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    title TEXT NOT NULL,
    short_description TEXT,
    code_url TEXT
);

CREATE TABLE IF NOT EXISTS repositories (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    url TEXT NOT NULL,
    description TEXT,
    primary_language TEXT,
    stars INTEGER,
    merged_prs_12m INTEGER,
    open_good_first_issues INTEGER,
    last_pushed_at TIMESTAMPTZ,
    UNIQUE(org_id, full_name)
);

CREATE INDEX IF NOT EXISTS idx_orgs_tech ON organizations USING GIN (technologies);
CREATE INDEX IF NOT EXISTS idx_orgs_topics ON organizations USING GIN (topics);
CREATE INDEX IF NOT EXISTS idx_orgs_consistency ON organizations (years_count DESC, total_projects DESC);
CREATE INDEX IF NOT EXISTS idx_org_years_org_year ON org_years (org_id, year);
CREATE INDEX IF NOT EXISTS idx_projects_org_year ON projects (org_id, year DESC);
CREATE INDEX IF NOT EXISTS idx_repos_org ON repositories (org_id);""")
    conn.commit()

root = Path(__file__).resolve().parent.parent
def make_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")

def clean_tags(items):
    arr = []
    for t in (items or []):
        if not t :
            continue
        t=t.lower().strip()
        

        arr.append(t)
    return list(dict.fromkeys(arr))

    

def extract_repos(org, curated_entry):
    urls = []
    hosting_type = "other"
    github_org = None
    repos = {}
    for r in (curated_entry or {}).get("repositories",[]):
        url = r.get("url")
        if url:
            urls.append(url)
    if (curated_entry or {}).get("organizationProfile"):
        urls.append(curated_entry["organizationProfile"])
    if org.get("url"):
        urls.append(org["url"])
    for y in org.get("years",{}).values():
        for p in y.get("projects",[]):
            if p.get("code_url"):
                urls.append(p["code_url"])

with psycopg.connect(DB_URL) as conn:
    cursor =conn.execute("SELECT 1")
    init_schema(conn)