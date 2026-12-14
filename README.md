# RAG Studio — Intelligent Knowledge Management & AI Assistant

RAG Studio is an enterprise-style full-stack knowledge management and Retrieval-Augmented Generation (RAG) platform built for the internship project **RAG Pipeline using LangChain, ChromaDB, and Groq LLM**.

## Key Capabilities

- **10 Functional Dashboards**: Overview, Analytics, AI Chat Assistant, Knowledge Base, Documents, My Folders (Google Drive-style nested hierarchy), Collections, RAG Pipeline Monitor, Embeddings & Vector Database, Evaluation & Testing, Activity Logs & Reports, Recycle Bin, and Settings.
- **Multi-Format Document Ingestion**: Supports `.pdf`, `.docx`, `.txt`, `.csv`, `.xlsx`, `.pptx`, and `.md` with text cleaning and `@langchain/textsplitters` recursive character chunking.
- **Vector Storage & Retrieval**: Persistent SQLite database (`data/rag_studio.db`) storing document metadata, folder hierarchy, chat history, evaluation scores, and vector embeddings (`gemini-embedding-2` + 256d hybrid cosine similarity), with optional external ChromaDB HTTP server support (`CHROMA_SERVER_URL`).
- **Grounded AI Chat**: Supports **Groq LLM** (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `mixtral-8x7b-32768` via `GROQ_API_KEY`) and **Gemini** (`gemini-4-hydrogen` via `GEMINI_API_KEY`) with inline source citations, chunk inspection, and safe out-of-corpus refusal.
- **Companion Python FastAPI Service**: Includes a modular Python FastAPI + LangChain + ChromaDB + Groq backend under `backend/`.

## Quick Start (Full-Stack TypeScript Runtime)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env` or AI Studio Secrets:
   - `GEMINI_API_KEY`: Gemini API key for grounded generation and embeddings.
   - `GROQ_API_KEY` *(optional)*: Groq Cloud API key for Llama 3 / Mixtral inference.
   - `CHROMA_SERVER_URL` *(optional)*: External ChromaDB server URL if running standalone Chroma.
3. Run development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Standalone Python FastAPI Backend (`backend/`)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
