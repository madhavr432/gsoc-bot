from dotenv import load_dotenv
load_dotenv()
import psycopg
import os
import json
from urllib.parse import urlparse
from pathlib import Path
import re
from fastembed import TextEmbedding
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
    hosting = "other"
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
    for u in urls:
        parsed = urlparse(u)
        host = parsed.netloc.lower()
        if "gist.github.com" in host:
            continue
        if host in ("github.com", "www.github.com"):
            hosting = "github"
            parts = [p for p in parsed.path.strip("/").split("/") if p]
            if not parts or parts[0].lower() in ("topics", "explore", "search", "orgs"):
                continue
            if len(parts) >= 1 and github_org is None:
                github_org = parts[0]
            if len(parts)>=2:
                owner = parts[0]
                repo = parts[1].removesuffix(".git")
                fname =f"{owner}/{repo}"
                canonical_url = f"https://github.com/{owner}/{repo}"
                repos.setdefault(fname.lower(), (fname, canonical_url))
    if hosting != "github":
        for i in (curated_entry or {}).get("repositories", []):
            if (i.get("host") or "").lower() == "gitlab" or "gitlab" in (i.get("url") or "").lower():
                hosting = "gitlab"
            if i.get("url"):
                label = i.get("label") or i["url"]
                repos.setdefault(i["url"].lower(), (label, i["url"]))
    return hosting, github_org, list(repos.values())

def build_org_text(org):
    titles = []
    name = org.get("name", "")
    category = org.get("category", "")
    desc = org.get("description", "")
    techs = ", ".join(clean_tags(org.get("technologies")))
    topics = ", ".join(clean_tags(org.get("topics")))
    for y in sorted(org.get("years",{}).keys(), reverse=True):
        for p in org["years"][y].get("projects", []):
            titles.append(p["title"])
            if len(titles)==6:
                break
        if len(titles) >= 6: 
            break
    return (
    f"{name}. Category: {category}. "
    f"Technologies: {techs}. Topics: {topics}. "
    f"Description: {desc}. "
    f"Recent projects: {'; '.join(titles)}"
    )          
orgs = json.loads((root / "data" / "organizations.json").read_text(encoding="utf-8"))
curated = json.loads((root / "data" / "curated-repositories.json").read_text(encoding="utf-8"))

texts = [build_org_text(o) for o in orgs]
embed_model = TextEmbedding("BAAI/bge-small-en-v1.5")
embeddings = list(embed_model.embed(texts))

with psycopg.connect(DB_URL) as conn:
    conn.execute("SET statement_timeout = 0;")
    init_schema(conn)
    with conn.cursor() as cur:
        cur.execute("TRUNCATE organizations RESTART IDENTITY CASCADE;")
        seen_slugs = set()

        for org, vec in zip(orgs, embeddings):
            base_slug = make_slug(org["name"])
            slug = base_slug
            n = 2
            while slug in seen_slugs:
                slug = f"{base_slug}-{n}"
                n+=1
            seen_slugs.add(slug)
            techs = clean_tags(org.get("technologies"))
            topics = clean_tags(org.get("topics"))
            years_dict = org.get("years", {})
            year_ints = [int(y) for y in years_dict.keys()]
            years_count = len(year_ints)
            total_projects = sum(yd.get("num_projects", len(yd.get("projects", []))) for yd in years_dict.values()) 
            first_year = min(year_ints) if year_ints else None
            last_year = max(year_ints) if year_ints else None
            hosting_type, github_org, repos = extract_repos(org, curated.get(org["name"]))
            vec_str = "[" + ",".join(f"{float(x):.6f}" for x in vec) + "]"
            cur.execute(
                """
                INSERT INTO organizations (
                    slug, name, description, category, website_url, image_url,
                    technologies, topics, years_count, total_projects,
                    first_year, last_year, hosting_type, github_org, embedding
                )
                VALUES (
                    %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s, %s, %s, %s::vector
                )
                RETURNING id;
                """,
                (
                    slug,
                    org["name"],
                    org.get("description"),
                    org.get("category"),
                    org.get("url"),
                    org.get("image_url"),
                    techs,
                    topics,
                    years_count,
                    total_projects,
                    first_year,
                    last_year,
                    hosting_type,
                    github_org,
                    vec_str,
                ),
            )
            org_id = cur.fetchone()[0]

            year_rows = []
            project_rows = []
            for y_str, yd in years_dict.items():
                y_int = int(y_str)
                y_count = yd.get("num_projects", len(yd.get("projects", [])))
                year_rows.append((org_id, y_int, y_count))
                for p in yd.get("projects", []):
                    project_rows.append(
                        (
                            org_id,
                            y_int,
                            p["title"],
                            p.get("short_description"),
                            p.get("code_url"),
                        )
                    )

            if year_rows:
                cur.executemany(
                    "INSERT INTO org_years (org_id, year, projects_count) VALUES (%s, %s, %s);",
                    year_rows,
                )
            if project_rows:
                cur.executemany(
                    """
                    INSERT INTO projects (org_id, year, title, short_description, code_url)
                    VALUES (%s, %s, %s, %s, %s);
                    """,
                    project_rows,
                )
            if repos:
                cur.executemany(
                    """
                    INSERT INTO repositories (org_id, full_name, url)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (org_id, full_name) DO NOTHING;
                    """,
                    [(org_id, full_name, url) for full_name, url in repos],
                )
    conn.commit()
print(f"Loaded {len(orgs)} organizations!")