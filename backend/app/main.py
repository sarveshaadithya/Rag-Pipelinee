from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from app.config import settings
from app.services.rag_service import RagPipelineService

app = FastAPI(title=settings.APP_NAME, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

rag_service = RagPipelineService()

class QueryRequest(BaseModel):
    question: str
    collection_name: str = "default_knowledge_base"
    top_k: int = 5

@app.get("/api/health")
def health() -> dict:
    return {
        "ok": True,
        "groq_configured": bool(settings.GROQ_API_KEY),
        "chroma_persist_dir": settings.CHROMA_PERSIST_DIR,
    }

@app.post("/api/chat/query")
def query_rag(payload: QueryRequest) -> dict:
    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question is required.")
    return rag_service.query(payload.question, payload.collection_name, payload.top_k)
