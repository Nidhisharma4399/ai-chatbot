import os
import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="AI Chatbot API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant").strip()
SYSTEM_PROMPT = os.getenv(
    "SYSTEM_PROMPT",
    "You are a helpful, friendly AI assistant. Keep answers clear and concise unless asked for detail.",
)


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []


@app.get("/health")
async def health():
    return {"status": "ok", "groq_configured": bool(GROQ_API_KEY)}


async def call_groq(message: str, history: list[dict]) -> str:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for h in history[-12:]:
        role = h.get("role")
        content = h.get("content")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": message})

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": GROQ_MODEL,
                "messages": messages,
                "temperature": 0.7,
                "max_tokens": 1024,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


async def call_pollinations(message: str, history: list[dict]) -> str:
    """Free, keyless fallback used only if no Groq key is set."""
    convo_lines = []
    for h in history[-6:]:
        role = "User" if h.get("role") == "user" else "Assistant"
        convo_lines.append(f"{role}: {h.get('content', '')}")
    convo_lines.append(f"User: {message}")
    convo_lines.append("Assistant:")
    prompt = "\n".join(convo_lines)

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            "https://text.pollinations.ai/",
            json={
                "messages": [{"role": "user", "content": prompt}],
                "model": "openai",
            },
        )
        resp.raise_for_status()
        return resp.text.strip()


@app.post("/api/chat")
async def chat(req: ChatRequest):
    message = req.message.strip()
    if not message:
        return {"reply": "Please type something."}

    try:
        if GROQ_API_KEY:
            reply = await call_groq(message, req.history)
        else:
            reply = await call_pollinations(message, req.history)
        return {"reply": reply}
    except httpx.HTTPStatusError as e:
        return {"reply": f"AI service error ({e.response.status_code}). Please try again shortly."}
    except Exception as e:
        return {"reply": f"Sorry, something went wrong: {str(e)}"}
