import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'rag_studio.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      embedding_model TEXT NOT NULL DEFAULT 'gemini-embedding-2',
      distance_metric TEXT NOT NULL DEFAULT 'cosine',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
      collection_name TEXT NOT NULL DEFAULT 'default_knowledge_base',
      mime_type TEXT NOT NULL,
      extension TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      storage_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error_message TEXT,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      token_count INTEGER NOT NULL DEFAULT 0,
      char_count INTEGER NOT NULL DEFAULT 0,
      is_starred INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      access_count INTEGER NOT NULL DEFAULT 0,
      content_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      collection_name TEXT NOT NULL DEFAULT 'default_knowledge_base',
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_count INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      embedding_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      collection_name TEXT NOT NULL DEFAULT 'all',
      provider TEXT NOT NULL DEFAULT 'gemini',
      model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      retrieved_chunks_json TEXT NOT NULL DEFAULT '[]',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      token_usage INTEGER NOT NULL DEFAULT 0,
      provider_used TEXT NOT NULL DEFAULT '',
      model_used TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pipeline_runs (
      id TEXT PRIMARY KEY,
      document_id TEXT,
      document_name TEXT NOT NULL,
      stage TEXT NOT NULL,
      status TEXT NOT NULL,
      chunks_generated INTEGER NOT NULL DEFAULT 0,
      embedding_model TEXT NOT NULL DEFAULT 'gemini-embedding-2',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      stages_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evaluations (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      expected_answer TEXT NOT NULL DEFAULT '',
      generated_answer TEXT NOT NULL DEFAULT '',
      collection_name TEXT NOT NULL DEFAULT 'all',
      provider TEXT NOT NULL DEFAULT 'gemini',
      model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      retrieval_accuracy REAL NOT NULL DEFAULT 0,
      faithfulness REAL NOT NULL DEFAULT 0,
      context_relevance REAL NOT NULL DEFAULT 0,
      answer_relevance REAL NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      retrieved_chunks_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT 'info',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const defaultSettings: Record<string, string> = {
    llm_provider: process.env.GROQ_API_KEY ? 'groq' : 'gemini',
    llm_model: process.env.GROQ_API_KEY ? 'llama-3.3-70b-versatile' : 'gemini-4-hydrogen',
    embedding_model: 'gemini-embedding-2',
    chunk_size: '800',
    chunk_overlap: '120',
    top_k: '5',
    similarity_threshold: '0.25',
    chroma_collection: 'default_knowledge_base',
    chroma_mode: process.env.CHROMA_SERVER_URL ? 'http' : 'embedded',
    user_name: 'Aarav Sharma',
    user_email: 'aarav.sharma@ragstudio.ai',
    user_role: 'AI/ML Engineering Intern',
    notifications_enabled: 'true',
    auto_index: 'true',
  };

  const insertSetting = db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`);
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }
}

export function getSettings(): Record<string, string> {
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as Array<{ key: string; value: string }>;
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(
    key,
    value,
  );
}

export function logActivity(
  category: string,
  action: string,
  details: string,
  level: 'info' | 'success' | 'warning' | 'error' = 'info',
  createdAt?: string,
): void {
  const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(`INSERT INTO activity_logs (id, category, action, details, level, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    id,
    category,
    action,
    details,
    level,
    createdAt || new Date().toISOString(),
  );
}

export function addNotification(
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'error' = 'info',
  createdAt?: string,
): void {
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(`INSERT INTO notifications (id, title, message, type, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)`).run(
    id,
    title,
    message,
    type,
    createdAt || new Date().toISOString(),
  );
}
