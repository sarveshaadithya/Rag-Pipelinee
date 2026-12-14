from typing import List, Dict, Any
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_groq import ChatGroq
from langchain.prompts import ChatPromptTemplate
from app.config import settings

class RagPipelineService:
    def __init__(self) -> None:
        self.embeddings = HuggingFaceEmbeddings(model_name=settings.EMBEDDING_MODEL)
        self.splitter = RecursiveCharacterTextSplitter(
            chunk_size=settings.CHUNK_SIZE,
            chunk_overlap=settings.CHUNK_OVERLAP,
        )

    def get_vector_store(self, collection_name: str = "default_knowledge_base") -> Chroma:
        return Chroma(
            collection_name=collection_name,
            embedding_function=self.embeddings,
            persist_directory=settings.CHROMA_PERSIST_DIR,
        )

    def index_text(self, text: str, metadata: Dict[str, Any], collection_name: str = "default_knowledge_base") -> int:
        chunks = self.splitter.split_text(text)
        metadatas = [{**metadata, "chunk_index": i} for i in range(len(chunks))]
        store = self.get_vector_store(collection_name)
        store.add_texts(texts=chunks, metadatas=metadatas)
        return len(chunks)

    def query(self, question: str, collection_name: str = "default_knowledge_base", top_k: int = 5) -> Dict[str, Any]:
        if not settings.GROQ_API_KEY:
            return {
                "requires_setup": True,
                "answer": "GROQ_API_KEY is not configured in backend/.env.",
                "citations": [],
            }
        store = self.get_vector_store(collection_name)
        docs_and_scores = store.similarity_search_with_relevance_scores(question, k=top_k)
        if not docs_and_scores:
            return {
                "answer": "No relevant context was found in the uploaded documents.",
                "citations": [],
            }

        context_str = "\n\n---\n\n".join(
            f"[{d.metadata.get('source', 'Document')} | Chunk #{d.metadata.get('chunk_index', 0)}]\n{d.page_content}"
            for d, _ in docs_and_scores
        )
        prompt = ChatPromptTemplate.from_messages([
            (
                "system",
                "Answer ONLY from the provided context with inline citations [Document, Chunk #N]. "
                "If the answer is not in the context, state that clearly without guessing.",
            ),
            ("human", "Context:\n{context}\n\nQuestion: {question}"),
        ])
        llm = ChatGroq(api_key=settings.GROQ_API_KEY, model_name=settings.GROQ_MODEL, temperature=0.2)
        chain = prompt | llm
        response = chain.invoke({"context": context_str, "question": question})
        return {
            "answer": response.content,
            "citations": [
                {
                    "document_name": d.metadata.get("source", "Document"),
                    "chunk_index": d.metadata.get("chunk_index", 0),
                    "score": float(score),
                    "excerpt": d.page_content[:220],
                }
                for d, score in docs_and_scores
            ],
        }
