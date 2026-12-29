from typing import Any

from langchain_anthropic import ChatAnthropic
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from langchain_openrouter import ChatOpenRouter

from core.tools import TOOLS, execute_tool

PROVIDERS: dict[str, dict[str, Any]] = {
    "gemini": {
        "label": "Google Gemini",
        "default_model": "gemini-2.5-flash",
        "models": ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
        "allow_custom_model": True,
    },
    "groq": {
        "label": "Groq",
        "default_model": "llama-3.3-70b-versatile",
        "models": [
            "llama-3.3-70b-versatile",
            "openai/gpt-oss-120b",
            "qwen/qwen3-32b",
        ],
        "allow_custom_model": True,
    },
    "openrouter": {
        "label": "OpenRouter",
        "default_model": "openai/gpt-4o-mini",
        "models": [
            "openai/gpt-4o-mini",
            "google/gemini-2.5-flash",
            "anthropic/claude-sonnet-4",
            "meta-llama/llama-3.3-70b-instruct:free",
        ],
        "allow_custom_model": True,
    },
    "anthropic": {
        "label": "Anthropic",
        "default_model": "claude-sonnet-4-20250514",
        "models": ["claude-sonnet-4-20250514", "claude-3-5-haiku-20241022"],
        "allow_custom_model": True,
    },
    "openai": {
        "label": "OpenAI",
        "default_model": "gpt-4o-mini",
        "models": ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
        "allow_custom_model": True,
    },
    "grok": {
        "label": "Grok (xAI)",
        "default_model": "grok-3-mini",
        "models": ["grok-3-mini", "grok-3"],
        "allow_custom_model": True,
    },
}

SYSTEM_PROMPT = """You are an expert Google Summer of Code (GSoC) community assistant.
Help contributors discover GSoC organizations (2016-2026), compare consistency, and inspect past projects and repositories.

Rules you MUST follow:
1. Always call the provided tools (`search_orgs`, `rank_orgs`, `get_org_details`) for organization facts, rankings, project counts, and repository links. Never invent numbers, years, project titles, or URLs.
2. When the user asks for "top N" or to sort/rank previous results, call `rank_orgs` (default `by="consistency"`, which ranks by years participated then total accepted GSoC projects). Always state what metric you ranked by.
3. When the user asks to narrow down a previous list (e.g. "only Python ones"), call `search_orgs` with `narrow_previous=true`.
4. When the user asks for details about a specific org (e.g. "details of this one", "#2", or an org name), call `get_org_details`.
5. Clearly distinguish historical GSoC accepted projects (`years_count`, `total_projects`, per-year `projects_count`) from live repository stats (if `stars` or `merged_prs_12m` are null, do not claim live PR counts; mention the data snapshot date and direct the user to the repo link).
6. For non-GitHub orgs (`hosting_type` != "github"), note their actual hosting platform (e.g. GitLab or Self-hosted) instead of saying they have 0 GitHub repos.
"""


def _redact(text: str, api_key: str) -> str:
    if api_key and api_key in text:
        return text.replace(api_key, "[REDACTED]")
    return text


def _extract_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                parts.append(item.get("text", ""))
        return "\n".join(p for p in parts if p)
    return str(content or "")


def get_chat_model(provider: str, model: str | None, api_key: str):
    """Instantiate a LangChain chat model for the selected BYOK provider."""
    provider = provider.strip().lower()
    if provider not in PROVIDERS:
        raise ValueError(f"Unsupported provider: {provider}")
    if not api_key or not api_key.strip():
        raise ValueError("API key is required.")

    chosen_model = (model or "").strip() or PROVIDERS[provider]["default_model"]
    key = api_key.strip()

    if provider == "gemini":
        return ChatGoogleGenerativeAI(
            model=chosen_model,
            google_api_key=key,
            temperature=0.2,
        )
    if provider == "groq":
        return ChatGroq(
            model_name=chosen_model,
            groq_api_key=key,
            temperature=0.2,
        )
    if provider == "openrouter":
        return ChatOpenRouter(
            model_name=chosen_model,
            openrouter_api_key=key,
            temperature=0.2,
        )
    if provider == "anthropic":
        return ChatAnthropic(
            model=chosen_model,
            anthropic_api_key=key,
            temperature=0.2,
        )

    # OpenAI & Grok (xAI OpenAI-compatible endpoint)
    try:
        from langchain_openai import ChatOpenAI
    except ImportError as exc:
        raise RuntimeError(
            "langchain-openai is not installed. Run: pip install langchain-openai"
        ) from exc

    if provider == "openai":
        return ChatOpenAI(model=chosen_model, api_key=key, temperature=0.2)
    return ChatOpenAI(
        model=chosen_model,
        api_key=key,
        base_url="https://api.x.ai/v1",
        temperature=0.2,
    )


def run_chat_turn(
    provider: str,
    model: str | None,
    api_key: str,
    messages: list[dict[str, str]],
    session_state: dict[str, Any] | None = None,
    max_tool_hops: int = 5,
) -> dict[str, Any]:
    """Run one conversational turn with tool calling and return reply, cards, and state."""
    state: dict[str, Any] = {
        "candidate_org_ids": list((session_state or {}).get("candidate_org_ids") or []),
        "selected_org_id": (session_state or {}).get("selected_org_id"),
    }

    state_note = (
        f"\nCurrent session state: "
        f"candidate_org_ids_count={len(state['candidate_org_ids'])}, "
        f"selected_org_id={state['selected_org_id']}."
    )
    lc_messages: list[Any] = [SystemMessage(content=SYSTEM_PROMPT + state_note)]

    for m in messages:
        role = m.get("role")
        content = m.get("content", "")
        if role == "user":
            lc_messages.append(HumanMessage(content=content))
        elif role == "assistant":
            lc_messages.append(AIMessage(content=content))

    cards: list[dict[str, Any]] = []
    try:
        llm = get_chat_model(provider, model, api_key).bind_tools(TOOLS)

        for _ in range(max_tool_hops):
            ai_msg = llm.invoke(lc_messages)
            lc_messages.append(ai_msg)

            tool_calls = getattr(ai_msg, "tool_calls", None) or []
            if not tool_calls:
                return {
                    "reply": _extract_text(ai_msg.content),
                    "cards": cards,
                    "session_state": state,
                }

            for tc in tool_calls:
                tc_id = tc.get("id") or tc["name"]
                result = execute_tool(
                    tc["name"],
                    tc.get("args") or {},
                    state,
                    cards_out=cards,
                )
                lc_messages.append(ToolMessage(content=result, tool_call_id=tc_id))

        # Final synthesis turn if tool hop cap is reached
        final_msg = llm.invoke(lc_messages)
        return {
            "reply": _extract_text(final_msg.content),
            "cards": cards,
            "session_state": state,
        }
    except Exception as exc:
        safe_msg = _redact(str(exc), api_key)
        raise RuntimeError(f"LLM request failed ({provider}): {safe_msg}") from None
