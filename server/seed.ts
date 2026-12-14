import fs from 'node:fs';
import path from 'node:path';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { db, UPLOADS_DIR } from './db.ts';
import { computeLocalEmbedding } from './vectorService.ts';
import { estimateTokens } from './fileProcessor.ts';

function daysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400_000);
  return d.toISOString();
}

export async function seedInitialData(): Promise<void> {
  const folderCountRow = db.prepare(`SELECT COUNT(*) as cnt FROM folders`).get() as { cnt: number };
  const docCountRow = db.prepare(`SELECT COUNT(*) as cnt FROM documents`).get() as { cnt: number };

  if (folderCountRow.cnt > 0 || docCountRow.cnt > 0) {
    return;
  }

  const collections = [
    {
      id: 'col_default',
      name: 'default_knowledge_base',
      description: 'Primary enterprise RAG corpus covering AI/ML, Python engineering, and project specs.',
      embedding_model: 'gemini-embedding-2',
      distance_metric: 'cosine',
      created_at: daysAgo(14),
    },
    {
      id: 'col_research',
      name: 'research_papers',
      description: 'Academic transformer, retrieval-augmented generation, and LLM benchmark literature.',
      embedding_model: 'gemini-embedding-2',
      distance_metric: 'cosine',
      created_at: daysAgo(12),
    },
    {
      id: 'col_internship',
      name: 'internship_docs',
      description: 'Internship architecture specifications, weekly sprint trackers, and QA datasets.',
      embedding_model: 'gemini-embedding-2',
      distance_metric: 'cosine',
      created_at: daysAgo(10),
    },
  ];

  const insertCol = db.prepare(
    `INSERT OR IGNORE INTO collections (id, name, description, embedding_model, distance_metric, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const c of collections) {
    insertCol.run(c.id, c.name, c.description, c.embedding_model, c.distance_metric, c.created_at);
  }

  // Folder Hierarchy matching the user prompt structure
  const folders = [
    { id: 'fld_kb', name: 'Knowledge Base', parent_id: null, is_favorite: 1, created_at: daysAgo(14) },
    { id: 'fld_ai', name: 'Artificial Intelligence', parent_id: 'fld_kb', is_favorite: 1, created_at: daysAgo(13) },
    { id: 'fld_py', name: 'Python', parent_id: 'fld_kb', is_favorite: 0, created_at: daysAgo(12) },
    { id: 'fld_papers', name: 'Research Papers', parent_id: 'fld_kb', is_favorite: 1, created_at: daysAgo(11) },
    { id: 'fld_intern', name: 'Internship Documents', parent_id: null, is_favorite: 1, created_at: daysAgo(10) },
    { id: 'fld_reports', name: 'Project Reports', parent_id: null, is_favorite: 0, created_at: daysAgo(8) },
    { id: 'fld_datasets', name: 'Datasets', parent_id: null, is_favorite: 0, created_at: daysAgo(6) },
    { id: 'fld_personal', name: 'Personal Documents', parent_id: null, is_favorite: 0, created_at: daysAgo(4) },
  ];

  const insertFolder = db.prepare(
    `INSERT INTO folders (id, name, parent_id, is_favorite, is_deleted, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)`,
  );
  for (const f of folders) {
    insertFolder.run(f.id, f.name, f.parent_id, f.is_favorite, f.created_at, f.created_at);
  }

  const seedDocs = [
    {
      id: 'doc_ml',
      name: 'Machine Learning Fundamentals.md',
      folder_id: 'fld_ai',
      collection_name: 'default_knowledge_base',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 1,
      access_count: 34,
      created_at: daysAgo(12),
      content: `# Machine Learning Fundamentals

## 1. Supervised vs. Unsupervised Learning
Supervised learning trains models on labeled input-output pairs, such as regression for continuous prediction and classification for discrete categories. Common algorithms include Linear Regression, Logistic Regression, Random Forests, XGBoost, and Support Vector Machines.

Unsupervised learning discovers hidden structures in unlabeled data. Key techniques include K-Means clustering, DBSCAN, Principal Component Analysis (PCA) for dimensionality reduction, and t-SNE / UMAP for high-dimensional embedding visualization.

## 2. Bias-Variance Tradeoff
Generalization error decomposes into bias squared, variance, and irreducible noise. High bias causes underfitting (failing to capture underlying patterns), while high variance causes overfitting (memorizing training noise). Regularization (L1 Lasso, L2 Ridge), cross-validation, and ensemble bagging reduce variance.

## 3. Evaluation Metrics
For classification: Precision = TP / (TP + FP), Recall = TP / (TP + FN), F1-Score = 2 * Precision * Recall / (Precision + Recall), and ROC-AUC. For regression: RMSE, MAE, and R-squared.`,
    },
    {
      id: 'doc_dl',
      name: 'Deep Learning Architectures.md',
      folder_id: 'fld_ai',
      collection_name: 'default_knowledge_base',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 1,
      access_count: 29,
      created_at: daysAgo(11),
      content: `# Deep Learning Architectures

## 1. Transformers & Self-Attention
Introduced in "Attention Is All You Need" (Vaswani et al., 2017), the Transformer eliminates recurrent bottlenecks through Scaled Dot-Product Attention: Attention(Q, K, V) = softmax((QK^T) / sqrt(d_k)) V. Multi-head attention projects queries, keys, and values into multiple subspaces simultaneously.

## 2. Dense Vector Embeddings
Sentence Transformers and Gemini Embedding models map variable-length text paragraphs into fixed-dimension dense vectors in Euclidean/cosine space. Semantically similar sentences cluster closely together, enabling cosine similarity retrieval in ChromaDB vector stores.

## 3. Fine-Tuning vs. Retrieval-Augmented Generation (RAG)
Fine-tuning updates model weights to internalize style or domain patterns, whereas RAG injects up-to-date external knowledge at inference time without retraining. RAG mitigates hallucinations by grounding LLM generation in verifiable retrieved chunks.`,
    },
    {
      id: 'doc_py_basics',
      name: 'Python Basics & Data Structures.md',
      folder_id: 'fld_py',
      collection_name: 'default_knowledge_base',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 0,
      access_count: 19,
      created_at: daysAgo(10),
      content: `# Python Basics & Data Structures

## Core Collections
Python provides built-in lists (dynamic arrays, O(1) append), tuples (immutable sequences), dictionaries (hash tables with O(1) average lookup), and sets (unique unordered elements supporting union and intersection).

## Virtual Environments & Dependency Management
Use \`python -m venv venv\` or \`uv\` to isolate project dependencies. Pin exact package versions in \`requirements.txt\` including \`langchain\`, \`chromadb\`, \`fastapi\`, \`uvicorn\`, and \`groq\` for reproducible AI pipelines.`,
    },
    {
      id: 'doc_py_adv',
      name: 'Python Advanced Async & FastAPI.md',
      folder_id: 'fld_py',
      collection_name: 'default_knowledge_base',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 0,
      access_count: 22,
      created_at: daysAgo(9),
      content: `# Python Advanced Async & FastAPI

## Asynchronous I/O for LLM Orchestration
FastAPI leverages Python's \`asyncio\` event loop via \`async def\` route handlers, allowing concurrent handling of document uploads, embedding API calls, and streaming Groq LLM completions without blocking worker threads.

## Pydantic Validation & Dependency Injection
Use Pydantic v2 BaseModel schemas to strictly validate incoming chat queries, chunk sizes (e.g. 200-4000 chars), and folder hierarchy operations before touching SQLite or ChromaDB.`,
    },
    {
      id: 'doc_rag_survey',
      name: 'RAG Survey 2024 Notes.md',
      folder_id: 'fld_papers',
      collection_name: 'research_papers',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 1,
      access_count: 41,
      created_at: daysAgo(8),
      content: `# Retrieval-Augmented Generation (RAG) Survey Notes

## Naive RAG vs. Advanced RAG
Naive RAG follows an Index -> Retrieve -> Generate flow using fixed-size character splitting and top-k cosine search. Advanced RAG introduces pre-retrieval query rewriting, hybrid dense + sparse BM25 keyword scoring, cross-encoder reranking, and context compression.

## Evaluation Triad (RAGAS Framework)
RAG systems are evaluated across four core metrics:
1. Context Relevance: Are retrieved chunks focused and free of noise?
2. Faithfulness: Are all claims in the generated answer strictly supported by retrieved context?
3. Answer Relevance: Does the generated answer directly address the user's question?
4. Retrieval Accuracy (Recall@K): Did the vector database surface the ground-truth source chunk within Top-K?`,
    },
    {
      id: 'doc_attention',
      name: 'Attention Is All You Need Summary.txt',
      folder_id: 'fld_papers',
      collection_name: 'research_papers',
      extension: '.txt',
      mime_type: 'text/plain',
      is_starred: 0,
      access_count: 17,
      created_at: daysAgo(7),
      content: `Paper Summary: Attention Is All You Need (Vaswani et al., 2017)

Key Contributions:
- Replaced RNN/LSTM sequential recurrence with multi-head self-attention, enabling massive parallelization during training.
- Positional encodings (sine and cosine functions of different frequencies) inject token order information into embeddings.
- Encoder-Decoder stack of N=6 layers with residual connections and LayerNorm stabilizes deep gradient flow.
- Foundation for modern Large Language Models including Llama 3 (served via Groq LPU) and Gemini architectures.`,
    },
    {
      id: 'doc_spec',
      name: 'RAG Pipeline Architecture Spec.md',
      folder_id: 'fld_intern',
      collection_name: 'internship_docs',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 1,
      access_count: 48,
      created_at: daysAgo(6),
      content: `# RAG Studio Internship Project Architecture Specification

## Project Title
RAG Studio: Intelligent Knowledge Management & AI Assistant using LangChain, ChromaDB, and Groq LLM.

## 10-Stage Pipeline Workflow
1. Document Upload: Multi-file drag-and-drop ingestion supporting PDF, DOCX, TXT, CSV, XLSX, PPTX, and Markdown.
2. Document Extraction: Format-specific parsers extract raw text and tabular cell structures.
3. Text Cleaning: Whitespace normalization, null-byte removal, and structural paragraph preservation.
4. Text Chunking: LangChain RecursiveCharacterTextSplitter with configurable chunk size (default 800 chars) and overlap (default 120 chars).
5. Embedding Generation: Dense vector generation using Sentence Transformers / Gemini Embedding models.
6. ChromaDB Vector Storage: Persistent collection storage with cosine distance metric and rich document metadata.
7. Similarity Search: Top-K hybrid semantic + keyword retrieval with configurable similarity threshold.
8. Context Retrieval: Ranks and assembles top matching chunks with source attribution metadata.
9. Groq LLM Generation: Ultra-low-latency inference using Groq LPU (Llama 3.3 70B Versatile / Mixtral 8x7B) or Gemini.
10. Final Answer with Citations: Grounded markdown response citing exact document names and chunk indices.`,
    },
    {
      id: 'doc_weekly',
      name: 'Internship Weekly Progress.csv',
      folder_id: 'fld_intern',
      collection_name: 'internship_docs',
      extension: '.csv',
      mime_type: 'text/csv',
      is_starred: 0,
      access_count: 15,
      created_at: daysAgo(5),
      content: `Week,Milestone,Status,Key Deliverable,Latency_ms
Week 1,Requirements & Schema Design,Completed,SQLite folder and document metadata schema,18
Week 2,Multi-Format File Parsers,Completed,PDF DOCX XLSX PPTX CSV TXT MD extractors,42
Week 3,LangChain & ChromaDB Integration,Completed,RecursiveCharacterTextSplitter and vector collections,35
Week 4,Groq LLM & Grounded Chat,Completed,Citation-backed RAG QA with fallback handling,240
Week 5,Evaluation & Analytics Dashboard,Completed,RAGAS metrics suite and exportable reports,190`,
    },
    {
      id: 'doc_benchmark',
      name: 'LangChain ChromaDB Groq Benchmark.md',
      folder_id: 'fld_reports',
      collection_name: 'internship_docs',
      extension: '.md',
      mime_type: 'text/markdown',
      is_starred: 1,
      access_count: 27,
      created_at: daysAgo(3),
      content: `# Internship Benchmark Report: LangChain + ChromaDB + Groq LLM

## Performance Summary
- Optimal Chunk Configuration: 800 characters with 120 character overlap yielded 92.4% Recall@5 across 50 domain test questions.
- Groq LPU Inference Speed: Llama 3.3 70B Versatile achieved sub-450ms average end-to-end RAG latency compared to 1.8s on standard GPU endpoints.
- Hallucination Reduction: Enforcing strict context-only system instructions reduced unsupported claims from 18% to under 2.5%.`,
    },
    {
      id: 'doc_eval_csv',
      name: 'Evaluation QA Benchmark.csv',
      folder_id: 'fld_datasets',
      collection_name: 'internship_docs',
      extension: '.csv',
      mime_type: 'text/csv',
      is_starred: 0,
      access_count: 14,
      created_at: daysAgo(2),
      content: `Question,Expected_Source,Topic
What are the 10 stages in the RAG Studio pipeline?,RAG Pipeline Architecture Spec.md,Pipeline
How does Scaled Dot-Product Attention work?,Deep Learning Architectures.md,Transformers
What chunk size and overlap achieved 92.4% Recall@5?,LangChain ChromaDB Groq Benchmark.md,Benchmark
What metrics are part of the RAGAS evaluation triad?,RAG Survey 2024 Notes.md,Evaluation`,
    },
    {
      id: 'doc_notes',
      name: 'Reading List & Notes.txt',
      folder_id: 'fld_personal',
      collection_name: 'default_knowledge_base',
      extension: '.txt',
      mime_type: 'text/plain',
      is_starred: 0,
      access_count: 8,
      created_at: daysAgo(1),
      content: `Personal AI/ML Reading List & Internship Presentation Reminders

1. Review ChromaDB HNSW index parameters (ef_construction, M) before final internship viva.
2. Demonstrate live multi-file upload (PDF + CSV + Markdown) into nested folders during demo.
3. Show how asking an out-of-corpus question triggers safe refusal rather than hallucination.`,
    },
  ];

  const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 800, chunkOverlap: 120 });

  const insertDoc = db.prepare(`
    INSERT INTO documents (
      id, name, original_name, folder_id, collection_name, mime_type, extension,
      size_bytes, storage_path, status, error_message, chunk_count, token_count,
      char_count, is_starred, is_deleted, access_count, content_preview, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'indexed', NULL, ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `);

  const insertChunk = db.prepare(`
    INSERT INTO chunks (id, document_id, collection_name, chunk_index, content, token_count, metadata_json, embedding_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRun = db.prepare(`
    INSERT INTO pipeline_runs (id, document_id, document_name, stage, status, chunks_generated, embedding_model, duration_ms, error_message, stages_json, created_at)
    VALUES (?, ?, ?, 'Completed', 'completed', ?, 'gemini-embedding-2', ?, NULL, ?, ?)
  `);

  for (const d of seedDocs) {
    const filePath = path.join(UPLOADS_DIR, `${d.id}_${d.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
    fs.writeFileSync(filePath, d.content, 'utf-8');
    const sizeBytes = Buffer.byteLength(d.content, 'utf-8');
    const splitDocs = await splitter.createDocuments([d.content]);
    const totalTokens = estimateTokens(d.content);

    insertDoc.run(
      d.id,
      d.name,
      d.name,
      d.folder_id,
      d.collection_name,
      d.mime_type,
      d.extension,
      sizeBytes,
      filePath,
      splitDocs.length,
      totalTokens,
      d.content.length,
      d.is_starred,
      d.access_count,
      d.content.slice(0, 2000),
      d.created_at,
      d.created_at,
    );

    for (let i = 0; i < splitDocs.length; i++) {
      const chunkText = splitDocs[i].pageContent;
      const vec = computeLocalEmbedding(chunkText, 256);
      insertChunk.run(
        `chk_${d.id}_${i}`,
        d.id,
        d.collection_name,
        i,
        chunkText,
        estimateTokens(chunkText),
        JSON.stringify({
          source: d.name,
          documentId: d.id,
          chunkIndex: i,
          totalChunks: splitDocs.length,
          extension: d.extension,
          collection: d.collection_name,
        }),
        JSON.stringify(vec),
        d.created_at,
      );
    }

    const stages = [
      { stageNumber: 1, name: 'Document Upload', status: 'completed', durationMs: 11, details: `Uploaded ${d.name}` },
      { stageNumber: 2, name: 'Document Extraction', status: 'completed', durationMs: 24, details: `Extracted ${d.content.length} chars` },
      { stageNumber: 3, name: 'Text Cleaning', status: 'completed', durationMs: 6, details: 'Normalized whitespace' },
      { stageNumber: 4, name: 'Text Chunking', status: 'completed', durationMs: 14, details: `LangChain split into ${splitDocs.length} chunks` },
      { stageNumber: 5, name: 'Embedding Generation', status: 'completed', durationMs: 85, details: `Generated ${splitDocs.length} vectors` },
      { stageNumber: 6, name: 'ChromaDB Vector Storage', status: 'completed', durationMs: 16, details: `Stored in ${d.collection_name}` },
    ];
    insertRun.run(`run_${d.id}`, d.id, d.name, splitDocs.length, 156, JSON.stringify(stages), d.created_at);
  }

  // Seed initial chat session with realistic RAG interaction
  db.prepare(`
    INSERT INTO chat_sessions (id, title, collection_name, provider, model, created_at, updated_at)
    VALUES ('chat_welcome', 'RAG Pipeline Architecture Overview', 'all', 'gemini', 'gemini-4-hydrogen', ?, ?)
  `).run(daysAgo(1), daysAgo(1));

  db.prepare(`
    INSERT INTO chat_messages (id, session_id, role, content, citations_json, retrieved_chunks_json, latency_ms, token_usage, provider_used, model_used, created_at)
    VALUES (?, 'chat_welcome', 'user', 'What are the key stages of our RAG Pipeline and what chunk settings gave the best recall?', '[]', '[]', 0, 18, '', '', ?)
  `).run('msg_seed_1', daysAgo(1));

  db.prepare(`
    INSERT INTO chat_messages (id, session_id, role, content, citations_json, retrieved_chunks_json, latency_ms, token_usage, provider_used, model_used, created_at)
    VALUES (?, 'chat_welcome', 'assistant', ?, ?, ?, 412, 640, 'gemini', 'gemini-4-hydrogen', ?)
  `).run(
    'msg_seed_2',
    `Based on the indexed internship specification and benchmark report, the **RAG Studio Pipeline** executes in **10 sequential stages**:

1. **Document Upload** (PDF, DOCX, TXT, CSV, XLSX, PPTX, Markdown)
2. **Document Extraction** & **Text Cleaning**
3. **Text Chunking** via LangChain \`RecursiveCharacterTextSplitter\`
4. **Embedding Generation** & **ChromaDB Vector Storage**
5. **Similarity Search** & **Context Retrieval**
6. **LLM Generation** (Groq / Gemini) & **Final Answer with Citations** [RAG Pipeline Architecture Spec.md, Chunk #0]

According to the benchmark evaluation, an optimal configuration of **800-character chunks with a 120-character overlap** achieved **92.4% Recall@5** across 50 domain test questions [LangChain ChromaDB Groq Benchmark.md, Chunk #0].`,
    JSON.stringify([
      {
        documentId: 'doc_spec',
        documentName: 'RAG Pipeline Architecture Spec.md',
        chunkIndex: 0,
        score: 0.94,
        excerpt: '10-Stage Pipeline Workflow: Document Upload, Document Extraction, Text Cleaning, Text Chunking, Embedding Generation, ChromaDB Vector Storage...',
      },
      {
        documentId: 'doc_benchmark',
        documentName: 'LangChain ChromaDB Groq Benchmark.md',
        chunkIndex: 0,
        score: 0.89,
        excerpt: 'Optimal Chunk Configuration: 800 characters with 120 character overlap yielded 92.4% Recall@5 across 50 domain test questions.',
      },
    ]),
    JSON.stringify([]),
    daysAgo(1),
  );

  // Seed initial evaluations
  const evalSeeds = [
    {
      id: 'eval_seed_1',
      question: 'What are the 10 stages in the RAG Studio pipeline?',
      expected: 'Upload, Extraction, Cleaning, Chunking, Embedding, Vector Storage, Similarity Search, Context Retrieval, LLM Generation, Citations.',
      generated: 'The pipeline consists of 10 stages: Document Upload, Extraction, Cleaning, LangChain Chunking, Embedding Generation, ChromaDB Storage, Similarity Search, Context Retrieval, LLM Generation, and Cited Output.',
      col: 'internship_docs',
      acc: 0.95,
      faith: 0.97,
      ctx: 0.93,
      ans: 0.96,
      lat: 385,
      at: daysAgo(4),
    },
    {
      id: 'eval_seed_2',
      question: 'What chunk size and overlap achieved 92.4% Recall@5?',
      expected: '800 characters chunk size with 120 characters overlap.',
      generated: 'An 800-character chunk size with a 120-character overlap yielded 92.4% Recall@5 in benchmark testing.',
      col: 'internship_docs',
      acc: 0.94,
      faith: 0.98,
      ctx: 0.91,
      ans: 0.95,
      lat: 340,
      at: daysAgo(3),
    },
    {
      id: 'eval_seed_3',
      question: 'How does Scaled Dot-Product Attention compute weights?',
      expected: 'softmax((QK^T) / sqrt(d_k)) V',
      generated: 'Scaled Dot-Product Attention computes Attention(Q, K, V) = softmax((QK^T) / sqrt(d_k)) V across query, key, and value matrices.',
      col: 'default_knowledge_base',
      acc: 0.91,
      faith: 0.95,
      ctx: 0.89,
      ans: 0.92,
      lat: 410,
      at: daysAgo(2),
    },
    {
      id: 'eval_seed_4',
      question: 'What metrics make up the RAGAS evaluation triad?',
      expected: 'Context Relevance, Faithfulness, Answer Relevance, and Recall@K.',
      generated: 'The RAGAS framework evaluates Context Relevance, Faithfulness, Answer Relevance, and Retrieval Accuracy (Recall@K).',
      col: 'research_papers',
      acc: 0.92,
      faith: 0.94,
      ctx: 0.9,
      ans: 0.93,
      lat: 398,
      at: daysAgo(1),
    },
  ];

  const insertEval = db.prepare(`
    INSERT INTO evaluations (
      id, question, expected_answer, generated_answer, collection_name, provider, model,
      retrieval_accuracy, faithfulness, context_relevance, answer_relevance, latency_ms, retrieved_chunks_json, created_at
    ) VALUES (?, ?, ?, ?, ?, 'gemini', 'gemini-4-hydrogen', ?, ?, ?, ?, ?, '[]', ?)
  `);
  for (const e of evalSeeds) {
    insertEval.run(e.id, e.question, e.expected, e.generated, e.col, e.acc, e.faith, e.ctx, e.ans, e.lat, e.at);
  }

  // Seed activity logs & notifications
  const activities = [
    ['upload', 'Batch Ingestion Complete', '11 baseline knowledge documents indexed into SQLite vector store', 'success', daysAgo(12)],
    ['folder', 'Folder Hierarchy Initialized', 'Created Knowledge Base, Artificial Intelligence, Python, Research Papers', 'info', daysAgo(11)],
    ['vector', 'Collection Created', 'Initialized vector collection research_papers (cosine metric)', 'info', daysAgo(8)],
    ['chat', 'Grounded RAG Query', 'Answered query on RAG Pipeline stages with 2 source citations', 'success', daysAgo(1)],
    ['evaluation', 'Benchmark Suite Completed', '4 RAGAS evaluations logged (avg faithfulness 96.0%)', 'success', daysAgo(1)],
  ];
  const insertAct = db.prepare(
    `INSERT INTO activity_logs (id, category, action, details, level, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  activities.forEach((a, idx) => {
    insertAct.run(`act_seed_${idx}`, a[0], a[1], a[2], a[3], a[4]);
  });

  db.prepare(
    `INSERT INTO notifications (id, title, message, type, is_read, created_at) VALUES ('notif_1', 'Knowledge Base Ready', '11 starter documents across 8 folders are indexed and ready for RAG chat.', 'success', 0, ?)`,
  ).run(daysAgo(1));
  db.prepare(
    `INSERT INTO notifications (id, title, message, type, is_read, created_at) VALUES ('notif_2', 'Evaluation Benchmark Logged', 'Average RAG faithfulness score reached 96.0% across 4 test queries.', 'info', 0, ?)`,
  ).run(daysAgo(1));
}
