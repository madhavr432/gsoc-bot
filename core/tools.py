import json
from typing import Any
from core.db import get_org_details, rank_orgs
from core.search import search_orgs
TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "search_orgs",
            "description": (
                "Search Google Summer of Code (GSoC) organizations (2016-2026) by topic/domain, "
                "programming technologies, or participation year. Call this whenever the user asks "
                "to find organizations or filter previous results."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Topic or domain query, e.g. 'machine learning', 'computer vision', 'web security'.",
                    },
                    "technologies": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Lowercase technology/language filters, e.g. ['python', 'pytorch'].",
                    },
                    "year": {
                        "type": "integer",
                        "description": "Filter organizations that participated in a specific GSoC year, e.g. 2026.",
                    },
                    "narrow_previous": {
                        "type": "boolean",
                        "description": "Set true when narrowing down the previous search results (e.g. 'only Python ones from that list').",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "rank_orgs",
            "description": (
                "Rank the candidate organizations from the previous search/filter results. "
                "Default ranks by GSoC consistency (most years participated, tie-broken by total accepted projects)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {
                        "type": "integer",
                        "description": "Number of top organizations to return (default 5).",
                    },
                    "by": {
                        "type": "string",
                        "enum": ["consistency", "total_projects"],
                        "description": "Ranking metric: 'consistency' (years participated) or 'total_projects'.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_org_details",
            "description": (
                "Fetch the complete profile for one GSoC organization: full description, "
                "year-by-year accepted GSoC project counts, recent accepted projects, and mapped repositories."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "org_identifier": {
                        "type": "string",
                        "description": "Organization numeric ID (as a string), slug, or exact/partial name.",
                    },
                },
                "required": ["org_identifier"],
            },
        },
    },
]
def _summarize_org(org: dict[str, Any]) -> dict[str, Any]:
    """Return compact org metadata for list/ranking responses and UI cards."""
    return {
        "id": org["id"],
        "slug": org["slug"],
        "name": org["name"],
        "category": org.get("category"),
        "description": org.get("description"),
        "technologies": org.get("technologies") or [],
        "topics": org.get("topics") or [],
        "years_count": org["years_count"],
        "total_projects": org["total_projects"],
        "first_year": org.get("first_year"),
        "last_year": org.get("last_year"),
        "hosting_type": org.get("hosting_type"),
        "github_org": org.get("github_org"),
        "website_url": org.get("website_url"),
        "snapshot_date": str(org.get("snapshot_date")) if org.get("snapshot_date") else None,
    }
def execute_tool(
    name: str,
    args: dict[str, Any] | None,
    session_state: dict[str, Any],
    cards_out: list[dict[str, Any]] | None = None,
) -> str:
    """Execute one deterministic GSoC tool and update session_state in place."""
    args = args or {}
    session_state.setdefault("candidate_org_ids", [])
    session_state.setdefault("selected_org_id", None)

    if name == "search_orgs":
        candidate_ids = None
        if args.get("narrow_previous"):
            prev_ids = session_state.get("candidate_org_ids") or []
            if not prev_ids:
                return json.dumps({"error": "No previous search results to narrow down."})
            candidate_ids = prev_ids

        res = search_orgs(
            query=args.get("query"),
            technologies=args.get("technologies"),
            year=args.get("year"),
            candidate_org_ids=candidate_ids,
            limit=15,
        )
        session_state["candidate_org_ids"] = res["all_org_ids"]
        summarized = [_summarize_org(o) for o in res["orgs"]]
        if cards_out is not None:
            cards_out[:] = summarized[:5]
        return json.dumps(
            {
                "total_matches": res["total_matches"],
                "shown_count": len(summarized),
                "orgs": summarized,
            },
            default=str,
        )




    if name == "rank_orgs":
        ids = session_state.get("candidate_org_ids") or []
        if not ids:
            return json.dumps(
                {"error": "No previous search results to rank. Run search_orgs first."}
            )
        limit = max(1, min(int(args.get("limit") or 5), 25))
        by = args.get("by") or "consistency"
        ranked = rank_orgs(ids, limit=limit, by=by)
        session_state["candidate_org_ids"] = [o["id"] for o in ranked]
        summarized = [_summarize_org(o) for o in ranked]
        if cards_out is not None:
            cards_out[:] = summarized
        return json.dumps(
            {"ranked_by": by, "count": len(summarized), "orgs": summarized},
            default=str,
        )
    if name == "get_org_details":
        identifier = args.get("org_identifier")
        if identifier is None or str(identifier).strip() == "":
            identifier = session_state.get("selected_org_id")
        if identifier is None:
            return json.dumps({"error": "Please specify which organization you want details for."})

        details = get_org_details(identifier)
        if not details:
            return json.dumps({"error": f"Organization '{identifier}' not found."})

        session_state["selected_org_id"] = details["id"]
        if cards_out is not None:
            cards_out[:] = [details]

        all_repos = details.get("repositories") or []
        llm_details = {
            **details,
            "total_repositories": len(all_repos),
            "repositories": all_repos[:15],
        }
        return json.dumps(llm_details, default=str)
    return json.dumps({"error": f"Unknown tool: {name}"})
if __name__ == "__main__":
    state: dict[str, Any] = {}
    cards: list[dict[str, Any]] = []
    r1 = json.loads(execute_tool("search_orgs", {"query": "machine learning"}, state, cards))
    print("Turn 1 (ML search):", r1["total_matches"], "candidates -> top:", [o["name"] for o in r1["orgs"][:3]])
    r2 = json.loads(execute_tool("rank_orgs", {"limit": 5, "by": "consistency"}, state, cards))
    print("Turn 2 (Top 5):", [(o["name"], o["years_count"], o["total_projects"]) for o in r2["orgs"]])
    first_id = state["candidate_org_ids"][0]
    r3 = json.loads(execute_tool("get_org_details", {"org_identifier": str(first_id)}, state, cards))
    print("Turn 3 (Details):", r3["name"], "| years:", len(r3["years"]), "| recent_projects:", len(r3["recent_projects"]), "| repos:", len(r3["repositories"]))
