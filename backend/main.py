import os
from typing import Any, Literal
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from core.db import get_org_details
from core.llm_router import PROVIDERS, run_chat_turn

app = FastAPI()
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
class SessionState(BaseModel):
    candidate_org_ids: list[int] = Field(default_factory=list)
    selected_org_id: int | None = None
class ChatRequest(BaseModel):
    provider: str
    model: str | None = None
    api_key: str
    messages: list[ChatMessage]
    session_state: SessionState = Field(default_factory=SessionState)
class ChatResponse(BaseModel):
    reply:str
    cards:list[dict[str, Any]]
    session_state:SessionState
    

allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/providers")
def providers():
    return PROVIDERS


@app.get("/orgs/{org_id}")
def org_details(org_id: int):
    details = get_org_details(org_id)
    if not details:
        raise HTTPException(status_code=404, detail="Organization not found")
    return details


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    if req.provider.strip().lower() not in PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported provider: {req.provider}")
    if not req.messages:
        raise HTTPException(status_code=400, detail="messages cannot be empty")

    try:
        result = run_chat_turn(
            provider=req.provider,
            model=req.model,
            api_key=req.api_key,
            messages=[m.model_dump() for m in req.messages],
            session_state=req.session_state.model_dump(),
        )
        return ChatResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None