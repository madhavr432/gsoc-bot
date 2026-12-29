from dotenv import load_dotenv
from pathlib import Path
import os
import psycopg
from psycopg.rows import dict_row


root = Path(__file__).parent.parent
load_dotenv(root / ".env")
def get_connection():
    DB_URL = os.getenv("DATABASE_URL")
    if not DB_URL: raise RuntimeError("DATABASE_URL not set")
    return psycopg.connect(DB_URL, row_factory=dict_row)
ORG_COLS = """
    id, slug, name, description, category, website_url, image_url,
    technologies, topics, years_count, total_projects, first_year,
    last_year, hosting_type, github_org, snapshot_date
"""
def rank_orgs(org_ids: list[int], limit: int = 5, by: str = "consistency"):
    if not org_ids:
        return []
    if by == "total_projects":
        order_by = "total_projects DESC, years_count DESC"
    else:
        order_by = "years_count DESC, total_projects DESC"
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(f"""
        SELECT id, slug, name, description, category, website_url, image_url, technologies, topics, years_count, total_projects, first_year, last_year, hosting_type, github_org, snapshot_date FROM organizations
        WHERE ID = ANY(%s)
        ORDER BY {order_by} LIMIT %s;
        """, (org_ids, limit))
        return cur.fetchall()    
def get_org_details(org_identifier: int | str):
    with get_connection() as conn, conn.cursor() as cur:
        if isinstance(org_identifier, int) or str(org_identifier).isdigit():
            cur.execute(f"""SELECT {ORG_COLS} FROM organizations WHERE id = %s""", (int(org_identifier),)) 
            org = cur.fetchone()
        else:
            cur.execute(
                f"SELECT {ORG_COLS} FROM organizations WHERE slug = %s OR LOWER(name) = LOWER(%s);",
                (org_identifier, org_identifier),
            )
            org = cur.fetchone()
            if org is None:
                cur.execute(
                    f"SELECT {ORG_COLS} FROM organizations WHERE name ILIKE %s ORDER BY years_count DESC LIMIT 1;",
                    (f"%{org_identifier}%",),
                )
                org = cur.fetchone()

        if org is None:
            return None

        cur.execute(
            "SELECT year, projects_count FROM org_years WHERE org_id = %s ORDER BY year DESC;",
            (org["id"],),
        )
        org["years"] = cur.fetchall()

        cur.execute(
            "SELECT year, title, short_description, code_url FROM projects WHERE org_id = %s ORDER BY year DESC LIMIT 10;",
            (org["id"],),
        )
        org["recent_projects"] = cur.fetchall()

        cur.execute(
            """
            SELECT full_name, url, description, primary_language, stars,
                   merged_prs_12m, open_good_first_issues, last_pushed_at
            FROM repositories
            WHERE org_id = %s
            ORDER BY id;
            """,
            (org["id"],),
        )
        org["repositories"] = cur.fetchall()
        return org
if __name__ == "__main__":
    print("Top 3:", [o["name"] for o in rank_orgs([1, 2, 3, 4, 5], limit=3)])
    details = get_org_details(2)
    print("Details:", details["name"], "years:", len(details["years"]), "projects:", len(details["recent_projects"]), "repos:", len(details["repositories"]))