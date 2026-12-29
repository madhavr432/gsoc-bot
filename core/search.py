from functools import lru_cache
from fastembed import TextEmbedding
from core.db import ORG_COLS, get_connection 
@lru_cache(maxsize=1)
def get_embed_model() -> TextEmbedding:
    return TextEmbedding("BAAI/bge-small-en-v1.5")


def search_orgs(
    query: str | None = None,
    technologies: list[str] | None = None,
    year: int | None = None,
    candidate_org_ids: list[int] | None = None,
    limit: int = 20,
) -> dict:
    clauses = ["1=1"]
    params = []

    if year is not None:
        clauses.append("EXISTS (SELECT 1 FROM org_years oy WHERE oy.org_id = o.id AND oy.year = %s)")
        params.append(year)

    if technologies:
        clean_techs = [t.strip().lower() for t in technologies if t and t.strip()]
        if clean_techs:
            clauses.append("o.technologies && %s::text[]")
            params.append(clean_techs)

    if candidate_org_ids is not None:
        if not candidate_org_ids:
            return {"total_matches": 0, "all_org_ids": [], "orgs": []}
        clauses.append("o.id = ANY(%s)")
        params.append(candidate_org_ids)

    if query and query.strip():
        q = query.strip()
        vec = next(get_embed_model().embed([q]))
        vec_str = "[" + ",".join(f"{float(x):.6f}" for x in vec) + "]"

        clauses.append(
            "((o.embedding <=> %s::vector) < 0.45 "
            "OR o.name ILIKE %s OR o.description ILIKE %s "
            "OR %s = ANY(o.technologies) OR %s = ANY(o.topics))"
        )
        params.extend([vec_str, f"%{q}%", f"%{q}%", q.lower(), q.lower()])

        order_by = "o.embedding <=> %s::vector ASC"
        params.append(vec_str)
        sql_limit = 100
    else:
        order_by = "o.years_count DESC, o.total_projects DESC"
        sql_limit = 200

    params.append(sql_limit)
    where_sql = " AND ".join(clauses)

    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT {ORG_COLS}
            FROM organizations o
            WHERE {where_sql}
            ORDER BY {order_by}
            LIMIT %s;
            """,
            params,
        )
        rows = cur.fetchall()

    return {
        "total_matches": len(rows),
        "all_org_ids": [r["id"] for r in rows],
        "orgs": rows[:limit],
    }
if __name__ == "__main__":
    r1 = search_orgs(query="machine learning")
    print("ML matches:", r1["total_matches"], "sample:", [o["name"] for o in r1["orgs"][:5]])

    r2 = search_orgs(year=2026)
    print("2026 matches:", r2["total_matches"], "sample:", [o["name"] for o in r2["orgs"][:5]])

    r3 = search_orgs(query="machine learning", technologies=["python"])
    print("ML + Python:", r3["total_matches"], "sample:", [o["name"] for o in r3["orgs"][:5]])