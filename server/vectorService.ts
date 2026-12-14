import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';

let geminiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'but', 'in', 'with',
  'to', 'for', 'of', 'by', 'from', 'as', 'that', 'this', 'it', 'are', 'was',
  'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'can', 'could', 'will', 'would', 'should', 'what', 'how', 'when', 'where', 'why',
]);

// Deterministic 256-dim normalized local feature hashing vector (used as fallback when Gemini embed API is unavailable or for instant seed indexing)
export function computeLocalEmbedding(text: string, dims = 256): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    let h1 = 2166136261;
    for (let j = 0; j < token.length; j++) {
      h1 ^= token.charCodeAt(j);
      h1 = Math.imul(h1, 16777619);
    }
    const idx = Math.abs(h1) % dims;
    vec[idx] += 1;

    // Bigram boost for phrase matching
    if (i + 1 < tokens.length) {
      const bigram = `${token}_${tokens[i + 1]}`;
      let h2 = 2166136261;
      for (let j = 0; j < bigram.length; j++) {
        h2 ^= bigram.charCodeAt(j);
        h2 = Math.imul(h2, 16777619);
      }
      vec[Math.abs(h2) % dims] += 0.75;
    }
  }

  return normalizeVector(vec);
}

export function normalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function keywordOverlapScore(query: string, content: string): number {
  const qTerms = new Set(
    query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOPWORDS.has(t)),
  );
  if (qTerms.size === 0) return 0;
  const cLower = content.toLowerCase();
  let matches = 0;
  for (const term of qTerms) {
    if (cLower.includes(term)) matches++;
  }
  return matches / qTerms.size;
}

export async function generateEmbedding(
  text: string,
  preferredModel = 'gemini-embedding-2',
): Promise<{ vector: number[]; modelUsed: string }> {
  const ai = getGeminiClient();
  if (ai && preferredModel.startsWith('gemini')) {
    try {
      const res = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: text.slice(0, 8000),
      });
      const values = res.embeddings?.[0]?.values;
      if (values && values.length > 0) {
        return { vector: normalizeVector(values), modelUsed: 'gemini-embedding-2' };
      }
    } catch {
      // Fallback to local feature hashing if embed API fails or rate-limits
    }
  }
  return {
    vector: computeLocalEmbedding(text),
    modelUsed: preferredModel === 'gemini-embedding-2' ? 'local-hash-256d' : preferredModel,
  };
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentName: string;
  collectionName: string;
  chunkIndex: number;
  content: string;
  score: number;
  tokenCount: number;
  metadata: Record<string, unknown>;
}

export async function searchVectors(
  query: string,
  options: {
    collectionName?: string;
    topK?: number;
    minScore?: number;
    documentIds?: string[];
  } = {},
): Promise<RetrievedChunk[]> {
  const topK = options.topK ?? 5;
  const minScore = options.minScore ?? 0.12;
  const collectionFilter = options.collectionName && options.collectionName !== 'all' ? options.collectionName : null;

  let sql = `
    SELECT c.id, c.document_id, c.collection_name, c.chunk_index, c.content, c.token_count, c.metadata_json, c.embedding_json, d.name as document_name
    FROM chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE d.is_deleted = 0 AND d.status = 'indexed'
  `;
  const params: Array<string> = [];

  if (collectionFilter) {
    sql += ` AND c.collection_name = ?`;
    params.push(collectionFilter);
  }

  const rows = db.prepare(sql).all(...params) as Array<{
    id: string;
    document_id: string;
    collection_name: string;
    chunk_index: number;
    content: string;
    token_count: number;
    metadata_json: string;
    embedding_json: string;
    document_name: string;
  }>;

  if (rows.length === 0) return [];

  // Determine query embedding matching stored dimensions
  const firstVec = safeParseVec(rows[0].embedding_json);
  let queryVec: number[];
  if (firstVec.length === 256) {
    queryVec = computeLocalEmbedding(query, 256);
  } else {
    const emb = await generateEmbedding(query, 'gemini-embedding-2');
    queryVec = emb.vector;
  }

  const localQueryVec = computeLocalEmbedding(query, 256);

  const scored: RetrievedChunk[] = [];
  for (const row of rows) {
    if (options.documentIds && options.documentIds.length > 0 && !options.documentIds.includes(row.document_id)) {
      continue;
    }
    const storedVec = safeParseVec(row.embedding_json);
    let vecScore = 0;
    if (storedVec.length === queryVec.length) {
      vecScore = cosineSimilarity(queryVec, storedVec);
    } else if (storedVec.length === 256) {
      vecScore = cosineSimilarity(localQueryVec, storedVec);
    }
    const kwScore = keywordOverlapScore(query, row.content);
    const hybridScore = Number((vecScore * 0.55 + kwScore * 0.45).toFixed(4));

    if (hybridScore >= minScore || kwScore >= 0.25) {
      let metadata: Record<string, unknown> = {};
      try {
        metadata = JSON.parse(row.metadata_json);
      } catch {
        metadata = {};
      }
      scored.push({
        chunkId: row.id,
        documentId: row.document_id,
        documentName: row.document_name,
        collectionName: row.collection_name,
        chunkIndex: row.chunk_index,
        content: row.content,
        score: Math.min(0.99, Math.max(0.05, hybridScore)),
        tokenCount: row.token_count,
        metadata,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

function safeParseVec(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function checkExternalChromaStatus(): Promise<{
  configured: boolean;
  reachable: boolean;
  url: string | null;
}> {
  const url = process.env.CHROMA_SERVER_URL?.trim() || null;
  if (!url) {
    return { configured: false, reachable: false, url: null };
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const resp = await fetch(`${url.replace(/\/$/, '')}/api/v1/heartbeat`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return { configured: true, reachable: resp.ok, url };
  } catch {
    return { configured: true, reachable: false, url };
  }
}
