import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  UPLOADS_DIR,
  getSettings,
  setSetting,
  logActivity,
  addNotification,
} from './server/db.ts';
import { SUPPORTED_EXTENSIONS } from './server/fileProcessor.ts';
import { seedInitialData } from './server/seed.ts';
import {
  ingestDocumentPipeline,
  runRagQuery,
  runRagEvaluation,
} from './server/ragService.ts';
import {
  checkExternalChromaStatus,
  getGeminiClient,
  searchVectors,
} from './server/vectorService.ts';

const PORT = Number(process.env.PORT || 3000);

initDatabase();
await seedInitialData();

const app = express();
app.use(express.json({ limit: '15mb' }));

// Configure Multer disk storage
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file type "${ext}". Allowed: PDF, DOCX, TXT, CSV, XLSX, PPTX, MD.`));
      return;
    }
    cb(null, true);
  },
});

// Helper to compute recursive folder stats
function computeFolderStats() {
  const folders = db
    .prepare(`SELECT * FROM folders WHERE is_deleted = 0 ORDER BY name ASC`)
    .all() as Array<{
    id: string;
    name: string;
    parent_id: string | null;
    is_favorite: number;
    created_at: string;
    updated_at: string;
  }>;

  const docs = db
    .prepare(`SELECT id, folder_id, size_bytes FROM documents WHERE is_deleted = 0`)
    .all() as Array<{ id: string; folder_id: string | null; size_bytes: number }>;

  const directCounts = new Map<string, { count: number; size: number }>();
  for (const d of docs) {
    const key = d.folder_id || '__root__';
    const curr = directCounts.get(key) || { count: 0, size: 0 };
    curr.count += 1;
    curr.size += d.size_bytes;
    directCounts.set(key, curr);
  }

  const childrenMap = new Map<string, string[]>();
  for (const f of folders) {
    if (f.parent_id) {
      const arr = childrenMap.get(f.parent_id) || [];
      arr.push(f.id);
      childrenMap.set(f.parent_id, arr);
    }
  }

  function getRecursiveTotals(folderId: string): { fileCount: number; totalSize: number } {
    const direct = directCounts.get(folderId) || { count: 0, size: 0 };
    let fileCount = direct.count;
    let totalSize = direct.size;
    for (const childId of childrenMap.get(folderId) || []) {
      const sub = getRecursiveTotals(childId);
      fileCount += sub.fileCount;
      totalSize += sub.totalSize;
    }
    return { fileCount, totalSize };
  }

  return folders.map((f) => {
    const totals = getRecursiveTotals(f.id);
    return {
      ...f,
      is_favorite: Boolean(f.is_favorite),
      file_count: totals.fileCount,
      size_bytes: totals.totalSize,
    };
  });
}

// ==================== HEALTH & ENV ====================
app.get('/api/health', async (_req: Request, res: Response) => {
  const chroma = await checkExternalChromaStatus();
  res.json({
    ok: true,
    providers: {
      geminiConfigured: Boolean(getGeminiClient()),
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
    },
    chroma,
  });
});

// ==================== OVERVIEW DASHBOARD ====================
app.get('/api/overview', (_req: Request, res: Response) => {
  const docTotals = db
    .prepare(
      `SELECT
        COUNT(*) as total_docs,
        SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) as indexed_docs,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_docs,
        SUM(CASE WHEN status IN ('pending','extracting','chunking','embedding') THEN 1 ELSE 0 END) as processing_docs,
        COALESCE(SUM(size_bytes), 0) as total_size_bytes,
        COALESCE(SUM(chunk_count), 0) as total_chunks
      FROM documents WHERE is_deleted = 0`,
    )
    .get() as Record<string, number>;

  const folderTotals = db
    .prepare(`SELECT COUNT(*) as total_folders FROM folders WHERE is_deleted = 0`)
    .get() as { total_folders: number };

  const chunkTotals = db
    .prepare(`SELECT COUNT(*) as total_embeddings FROM chunks`)
    .get() as { total_embeddings: number };

  const queryTotals = db
    .prepare(`SELECT COUNT(*) as total_queries FROM chat_messages WHERE role = 'assistant'`)
    .get() as { total_queries: number };

  const evalAvg = db
    .prepare(
      `SELECT
        COALESCE(AVG(faithfulness), 0) as avg_faithfulness,
        COALESCE(AVG(retrieval_accuracy), 0) as avg_retrieval,
        COALESCE(AVG(latency_ms), 0) as avg_latency
      FROM evaluations`,
    )
    .get() as { avg_faithfulness: number; avg_retrieval: number; avg_latency: number };

  const collectionsCount = db
    .prepare(`SELECT COUNT(*) as cnt FROM collections`)
    .get() as { cnt: number };

  const recentDocs = db
    .prepare(
      `SELECT d.*, f.name as folder_name
       FROM documents d
       LEFT JOIN folders f ON f.id = d.folder_id
       WHERE d.is_deleted = 0
       ORDER BY d.created_at DESC
       LIMIT 6`,
    )
    .all();

  const recentActivities = db
    .prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 8`)
    .all();

  // Group uploads by day over last 14 days
  const docsByDay = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as date, COUNT(*) as uploads, COALESCE(SUM(chunk_count), 0) as chunks
       FROM documents WHERE is_deleted = 0
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`,
    )
    .all() as Array<{ date: string; uploads: number; chunks: number }>;

  const statusBreakdown = db
    .prepare(
      `SELECT status as name, COUNT(*) as value FROM documents WHERE is_deleted = 0 GROUP BY status`,
    )
    .all();

  const queriesByDay = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as date, COUNT(*) as queries, COALESCE(AVG(latency_ms), 0) as avg_latency
       FROM chat_messages WHERE role = 'assistant'
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`,
    )
    .all();

  const storageByExt = db
    .prepare(
      `SELECT extension as ext, COUNT(*) as count, COALESCE(SUM(size_bytes), 0) as bytes
       FROM documents WHERE is_deleted = 0
       GROUP BY extension`,
    )
    .all();

  res.json({
    metrics: {
      totalDocuments: docTotals.total_docs || 0,
      indexedDocuments: docTotals.indexed_docs || 0,
      failedDocuments: docTotals.failed_docs || 0,
      processingDocuments: docTotals.processing_docs || 0,
      totalFolders: folderTotals.total_folders || 0,
      totalEmbeddings: chunkTotals.total_embeddings || 0,
      totalQueries: queryTotals.total_queries || 0,
      aiAccuracyPct: Number(((evalAvg.avg_faithfulness || 0.94) * 100).toFixed(1)),
      activePipelines: collectionsCount.cnt || 1,
      storageUsedBytes: docTotals.total_size_bytes || 0,
      storageQuotaBytes: 100 * 1024 * 1024,
      avgLatencyMs: Math.round(evalAvg.avg_latency || 380),
    },
    recentDocs,
    recentActivities,
    charts: {
      docsByDay,
      statusBreakdown,
      queriesByDay,
      storageByExt,
    },
  });
});

// ==================== GLOBAL SEARCH ====================
app.get('/api/search', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ documents: [], folders: [], collections: [] });
    return;
  }
  const like = `%${q}%`;
  const documents = db
    .prepare(
      `SELECT id, name, extension, size_bytes, status, folder_id, created_at
       FROM documents WHERE is_deleted = 0 AND (name LIKE ? OR content_preview LIKE ?)
       ORDER BY updated_at DESC LIMIT 8`,
    )
    .all(like, like);
  const folders = db
    .prepare(
      `SELECT id, name, parent_id, created_at FROM folders WHERE is_deleted = 0 AND name LIKE ? ORDER BY name ASC LIMIT 6`,
    )
    .all(like);
  const collections = db
    .prepare(`SELECT id, name, description FROM collections WHERE name LIKE ? OR description LIKE ? LIMIT 4`)
    .all(like, like);

  res.json({ documents, folders, collections });
});

// ==================== FOLDERS ====================
app.get('/api/folders', (_req: Request, res: Response) => {
  res.json({ folders: computeFolderStats() });
});

app.post('/api/folders', (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const parentId = req.body?.parent_id ? String(req.body.parent_id) : null;
  if (!name) {
    res.status(400).json({ error: 'Folder name is required.' });
    return;
  }
  if (parentId) {
    const parent = db.prepare(`SELECT id FROM folders WHERE id = ? AND is_deleted = 0`).get(parentId);
    if (!parent) {
      res.status(404).json({ error: 'Parent folder not found.' });
      return;
    }
  }
  const id = `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, is_favorite, is_deleted, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?)`,
  ).run(id, name, parentId, nowIso, nowIso);

  logActivity('folder', 'Folder Created', `Created folder "${name}"`, 'info');
  res.status(201).json({ folder: computeFolderStats().find((f) => f.id === id) });
});

app.patch('/api/folders/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const existing = db.prepare(`SELECT * FROM folders WHERE id = ?`).get(id) as
    | { id: string; name: string; parent_id: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Folder not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  if (req.body?.name !== undefined) {
    const newName = String(req.body.name).trim();
    if (!newName) {
      res.status(400).json({ error: 'Folder name cannot be empty.' });
      return;
    }
    db.prepare(`UPDATE folders SET name = ?, updated_at = ? WHERE id = ?`).run(newName, nowIso, id);
    logActivity('folder', 'Folder Renamed', `Renamed "${existing.name}" to "${newName}"`, 'info');
  }

  if (req.body?.parent_id !== undefined) {
    const newParent = req.body.parent_id ? String(req.body.parent_id) : null;
    if (newParent === id) {
      res.status(400).json({ error: 'Cannot move a folder inside itself.' });
      return;
    }
    db.prepare(`UPDATE folders SET parent_id = ?, updated_at = ? WHERE id = ?`).run(newParent, nowIso, id);
    logActivity('folder', 'Folder Moved', `Moved folder "${existing.name}"`, 'info');
  }

  if (req.body?.is_favorite !== undefined) {
    db.prepare(`UPDATE folders SET is_favorite = ?, updated_at = ? WHERE id = ?`).run(
      req.body.is_favorite ? 1 : 0,
      nowIso,
      id,
    );
  }

  res.json({ folder: computeFolderStats().find((f) => f.id === id) });
});

app.delete('/api/folders/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const permanent = req.query.permanent === 'true';
  const existing = db.prepare(`SELECT * FROM folders WHERE id = ?`).get(id) as { id: string; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Folder not found.' });
    return;
  }

  if (permanent) {
    db.prepare(`DELETE FROM folders WHERE id = ?`).run(id);
    logActivity('folder', 'Folder Permanently Deleted', `Deleted folder "${existing.name}"`, 'warning');
  } else {
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE folders SET is_deleted = 1, updated_at = ? WHERE id = ?`).run(nowIso, id);
    db.prepare(`UPDATE documents SET is_deleted = 1, updated_at = ? WHERE folder_id = ?`).run(nowIso, id);
    logActivity('folder', 'Folder Moved to Recycle Bin', `Trashed folder "${existing.name}"`, 'info');
  }

  res.json({ ok: true });
});

// ==================== DOCUMENTS ====================
app.get('/api/documents', (req: Request, res: Response) => {
  const includeDeleted = req.query.deleted === 'true';
  const rows = db
    .prepare(
      `SELECT d.*, f.name as folder_name
       FROM documents d
       LEFT JOIN folders f ON f.id = d.folder_id
       WHERE d.is_deleted = ?
       ORDER BY d.updated_at DESC`,
    )
    .all(includeDeleted ? 1 : 0) as Array<Record<string, unknown>>;

  const formatted = rows.map((r) => ({
    ...r,
    is_starred: Boolean(r.is_starred),
    is_deleted: Boolean(r.is_deleted),
  }));
  res.json({ documents: formatted });
});

app.post('/api/documents/upload', (req: Request, res: Response) => {
  upload.array('files', 20)(req, res, async (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No files provided.' });
      return;
    }

    const folderId = req.body?.folder_id ? String(req.body.folder_id) : null;
    const collectionName = String(req.body?.collection_name || getSettings().chroma_collection || 'default_knowledge_base');
    const createdDocs: Array<Record<string, unknown>> = [];

    for (const file of files) {
      const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ext = path.extname(file.originalname).toLowerCase();
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO documents (
          id, name, original_name, folder_id, collection_name, mime_type, extension,
          size_bytes, storage_path, status, chunk_count, token_count, char_count,
          is_starred, is_deleted, access_count, content_preview, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, 0, 0, 0, 0, '', ?, ?)
      `).run(
        id,
        file.originalname,
        file.originalname,
        folderId,
        collectionName,
        file.mimetype || 'application/octet-stream',
        ext,
        file.size,
        file.path,
        nowIso,
        nowIso,
      );

      logActivity('upload', 'File Uploaded', `Uploaded ${file.originalname} (${file.size} bytes)`, 'info');
      await ingestDocumentPipeline(id);
      const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as Record<string, unknown>;
      createdDocs.push({
        ...updated,
        is_starred: Boolean(updated.is_starred),
        is_deleted: Boolean(updated.is_deleted),
      });
    }

    res.status(201).json({ documents: createdDocs });
  });
});

app.get('/api/documents/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const doc = db
    .prepare(
      `SELECT d.*, f.name as folder_name
       FROM documents d
       LEFT JOIN folders f ON f.id = d.folder_id
       WHERE d.id = ?`,
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  db.prepare(`UPDATE documents SET access_count = access_count + 1 WHERE id = ?`).run(id);
  const chunks = db
    .prepare(`SELECT id, chunk_index, content, token_count, metadata_json, created_at FROM chunks WHERE document_id = ? ORDER BY chunk_index ASC`)
    .all(id);

  res.json({
    document: { ...doc, is_starred: Boolean(doc.is_starred), is_deleted: Boolean(doc.is_deleted) },
    chunks,
  });
});

app.get('/api/documents/:id/download', (req: Request, res: Response) => {
  const { id } = req.params;
  const doc = db.prepare(`SELECT name, storage_path FROM documents WHERE id = ?`).get(id) as
    | { name: string; storage_path: string }
    | undefined;

  if (!doc || !fs.existsSync(doc.storage_path)) {
    res.status(404).json({ error: 'File not found on disk.' });
    return;
  }
  res.download(doc.storage_path, doc.name);
});

app.patch('/api/documents/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as { id: string; name: string } | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const nowIso = new Date().toISOString();

  if (req.body?.name !== undefined) {
    const newName = String(req.body.name).trim();
    if (!newName) {
      res.status(400).json({ error: 'Document name cannot be empty.' });
      return;
    }
    db.prepare(`UPDATE documents SET name = ?, updated_at = ? WHERE id = ?`).run(newName, nowIso, id);
    logActivity('upload', 'Document Renamed', `Renamed "${doc.name}" to "${newName}"`, 'info');
  }
  if (req.body?.folder_id !== undefined) {
    db.prepare(`UPDATE documents SET folder_id = ?, updated_at = ? WHERE id = ?`).run(
      req.body.folder_id ? String(req.body.folder_id) : null,
      nowIso,
      id,
    );
    logActivity('folder', 'Document Moved', `Moved "${doc.name}"`, 'info');
  }
  if (req.body?.is_starred !== undefined) {
    db.prepare(`UPDATE documents SET is_starred = ?, updated_at = ? WHERE id = ?`).run(
      req.body.is_starred ? 1 : 0,
      nowIso,
      id,
    );
  }
  if (req.body?.is_deleted !== undefined) {
    db.prepare(`UPDATE documents SET is_deleted = ?, updated_at = ? WHERE id = ?`).run(
      req.body.is_deleted ? 1 : 0,
      nowIso,
      id,
    );
  }

  const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as Record<string, unknown>;
  res.json({
    document: { ...updated, is_starred: Boolean(updated.is_starred), is_deleted: Boolean(updated.is_deleted) },
  });
});

app.post('/api/documents/:id/copy', async (req: Request, res: Response) => {
  const { id } = req.params;
  const targetFolderId = req.body?.folder_id ? String(req.body.folder_id) : null;
  const orig = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!orig) {
    res.status(404).json({ error: 'Source document not found.' });
    return;
  }
  const newId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copyName = `Copy of ${orig.name}`;
  const origPath = String(orig.storage_path);
  const newPath = path.join(UPLOADS_DIR, `${newId}_${copyName.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
  if (fs.existsSync(origPath)) {
    fs.copyFileSync(origPath, newPath);
  }
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO documents (
      id, name, original_name, folder_id, collection_name, mime_type, extension,
      size_bytes, storage_path, status, chunk_count, token_count, char_count,
      is_starred, is_deleted, access_count, content_preview, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, 0, 0, 0, 0, '', ?, ?)
  `).run(
    newId,
    copyName,
    copyName,
    targetFolderId ?? (orig.folder_id ? String(orig.folder_id) : null),
    String(orig.collection_name || 'default_knowledge_base'),
    String(orig.mime_type || 'application/octet-stream'),
    String(orig.extension || '.txt'),
    Number(orig.size_bytes || 0),
    newPath,
    nowIso,
    nowIso,
  );
  await ingestDocumentPipeline(newId);
  const copied = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(newId);
  res.status(201).json({ document: copied });
});

app.post('/api/documents/:id/reindex', async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ingestDocumentPipeline(id);
  const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id);
  res.json({ result, document: doc });
});

app.post('/api/documents/bulk', (req: Request, res: Response) => {
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
  const action = String(req.body?.action || '');
  const nowIso = new Date().toISOString();

  if (ids.length === 0) {
    res.status(400).json({ error: 'No document IDs provided.' });
    return;
  }

  if (action === 'delete') {
    const stmt = db.prepare(`UPDATE documents SET is_deleted = 1, updated_at = ? WHERE id = ?`);
    for (const id of ids) stmt.run(nowIso, id);
    logActivity('upload', 'Bulk Trash', `Moved ${ids.length} documents to Recycle Bin`, 'warning');
  } else if (action === 'restore') {
    const stmt = db.prepare(`UPDATE documents SET is_deleted = 0, updated_at = ? WHERE id = ?`);
    for (const id of ids) stmt.run(nowIso, id);
    logActivity('upload', 'Bulk Restore', `Restored ${ids.length} documents from Recycle Bin`, 'info');
  } else if (action === 'permanent_delete') {
    const getStmt = db.prepare(`SELECT storage_path FROM documents WHERE id = ?`);
    const delStmt = db.prepare(`DELETE FROM documents WHERE id = ?`);
    for (const id of ids) {
      const row = getStmt.get(id) as { storage_path: string } | undefined;
      if (row?.storage_path && fs.existsSync(row.storage_path)) {
        fs.unlinkSync(row.storage_path);
      }
      delStmt.run(id);
    }
    logActivity('upload', 'Bulk Permanent Delete', `Permanently deleted ${ids.length} documents`, 'warning');
  } else if (action === 'move') {
    const folderId = req.body?.folder_id ? String(req.body.folder_id) : null;
    const stmt = db.prepare(`UPDATE documents SET folder_id = ?, updated_at = ? WHERE id = ?`);
    for (const id of ids) stmt.run(folderId, nowIso, id);
    logActivity('folder', 'Bulk Move', `Moved ${ids.length} documents`, 'info');
  }

  res.json({ ok: true, count: ids.length });
});

app.delete('/api/documents/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const permanent = req.query.permanent === 'true';
  const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as
    | { id: string; name: string; storage_path: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  if (permanent) {
    if (doc.storage_path && fs.existsSync(doc.storage_path)) {
      fs.unlinkSync(doc.storage_path);
    }
    db.prepare(`DELETE FROM documents WHERE id = ?`).run(id);
    logActivity('upload', 'Document Permanently Deleted', `Deleted "${doc.name}" permanently`, 'warning');
  } else {
    db.prepare(`UPDATE documents SET is_deleted = 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), id);
    logActivity('upload', 'Document Moved to Recycle Bin', `Trashed "${doc.name}"`, 'info');
  }
  res.json({ ok: true });
});

// ==================== COLLECTIONS & VECTOR DB ====================
app.get('/api/collections', async (_req: Request, res: Response) => {
  const cols = db
    .prepare(
      `SELECT c.*,
         (SELECT COUNT(*) FROM chunks ch JOIN documents d ON d.id = ch.document_id WHERE ch.collection_name = c.name AND d.is_deleted = 0) as vector_count,
         (SELECT COUNT(*) FROM documents d WHERE d.collection_name = c.name AND d.is_deleted = 0) as doc_count
       FROM collections c
       ORDER BY c.created_at DESC`,
    )
    .all();

  const chroma = await checkExternalChromaStatus();
  res.json({ collections: cols, chromaStatus: chroma });
});

app.post('/api/collections', (req: Request, res: Response) => {
  const name = String(req.body?.name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  const description = String(req.body?.description || '').trim();
  const embeddingModel = String(req.body?.embedding_model || 'gemini-embedding-2');
  const distanceMetric = String(req.body?.distance_metric || 'cosine');

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Collection name must be at least 2 characters.' });
    return;
  }

  const existing = db.prepare(`SELECT id FROM collections WHERE name = ?`).get(name);
  if (existing) {
    res.status(409).json({ error: 'Collection already exists.' });
    return;
  }

  const id = `col_${Date.now()}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO collections (id, name, description, embedding_model, distance_metric, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, name, description, embeddingModel, distanceMetric, nowIso);

  logActivity('vector', 'Collection Created', `Created ChromaDB collection "${name}" (${distanceMetric})`, 'success');
  res.status(201).json({ collection: db.prepare(`SELECT * FROM collections WHERE id = ?`).get(id) });
});

app.delete('/api/collections/:name', (req: Request, res: Response) => {
  const { name } = req.params;
  if (name === 'default_knowledge_base') {
    res.status(400).json({ error: 'Cannot delete the default collection.' });
    return;
  }
  db.prepare(`DELETE FROM collections WHERE name = ?`).run(name);
  db.prepare(`UPDATE documents SET collection_name = 'default_knowledge_base' WHERE collection_name = ?`).run(name);
  db.prepare(`UPDATE chunks SET collection_name = 'default_knowledge_base' WHERE collection_name = ?`).run(name);
  logActivity('vector', 'Collection Deleted', `Removed collection "${name}"`, 'warning');
  res.json({ ok: true });
});

app.get('/api/vectors/chunks', (req: Request, res: Response) => {
  const collection = req.query.collection ? String(req.query.collection) : 'all';
  const limit = Math.min(100, Number(req.query.limit || 40));

  let sql = `
    SELECT c.id, c.document_id, c.collection_name, c.chunk_index, c.content, c.token_count, c.metadata_json, c.created_at, d.name as document_name
    FROM chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE d.is_deleted = 0
  `;
  const params: Array<string | number> = [];
  if (collection !== 'all') {
    sql += ` AND c.collection_name = ?`;
    params.push(collection);
  }
  sql += ` ORDER BY c.created_at DESC, c.chunk_index ASC LIMIT ?`;
  params.push(limit);

  const chunks = db.prepare(sql).all(...params);
  res.json({ chunks });
});

app.post('/api/vectors/search', async (req: Request, res: Response) => {
  const query = String(req.body?.query || '').trim();
  const collection = req.body?.collection_name ? String(req.body.collection_name) : 'all';
  const topK = Math.min(20, Math.max(1, Number(req.body?.top_k || 6)));
  if (!query) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const results = await searchVectors(query, { collectionName: collection, topK, minScore: 0.05 });
  res.json({ results });
});

// ==================== AI CHAT ASSISTANT ====================
app.get('/api/chat/sessions', (_req: Request, res: Response) => {
  const sessions = db
    .prepare(
      `SELECT s.*,
         (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) as message_count
       FROM chat_sessions s
       ORDER BY s.updated_at DESC`,
    )
    .all();
  res.json({ sessions });
});

app.post('/api/chat/sessions', (req: Request, res: Response) => {
  const settings = getSettings();
  const id = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const title = String(req.body?.title || 'New RAG Conversation');
  const collectionName = String(req.body?.collection_name || 'all');
  const provider = String(req.body?.provider || settings.llm_provider || 'gemini');
  const model = String(req.body?.model || settings.llm_model || 'gemini-4-hydrogen');

  db.prepare(
    `INSERT INTO chat_sessions (id, title, collection_name, provider, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, title, collectionName, provider, model, nowIso, nowIso);

  res.status(201).json({ session: db.prepare(`SELECT * FROM chat_sessions WHERE id = ?`).get(id) });
});

app.delete('/api/chat/sessions/:id', (req: Request, res: Response) => {
  db.prepare(`DELETE FROM chat_sessions WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/chat/sessions/:id/messages', (req: Request, res: Response) => {
  const messages = db
    .prepare(`SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC`)
    .all(req.params.id) as Array<Record<string, unknown>>;

  const formatted = messages.map((m) => ({
    ...m,
    citations: safeJsonParse(String(m.citations_json || '[]'), []),
    retrieved_chunks: safeJsonParse(String(m.retrieved_chunks_json || '[]'), []),
  }));
  res.json({ messages: formatted });
});

app.post('/api/chat/query', async (req: Request, res: Response) => {
  try {
    const sessionId = String(req.body?.session_id || '');
    const question = String(req.body?.question || '').trim();
    const collectionName = String(req.body?.collection_name || 'all');
    const provider = req.body?.provider ? String(req.body.provider) : undefined;
    const model = req.body?.model ? String(req.body.model) : undefined;
    const regenerate = Boolean(req.body?.regenerate);

    if (!sessionId || !question) {
      res.status(400).json({ error: 'session_id and question are required.' });
      return;
    }

    const session = db.prepare(`SELECT * FROM chat_sessions WHERE id = ?`).get(sessionId) as
      | { id: string; title: string }
      | undefined;
    if (!session) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }

    const history = db
      .prepare(`SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 6`)
      .all(sessionId)
      .reverse() as Array<{ role: string; content: string }>;

    const nowIso = new Date().toISOString();
    let userMsgId = `msg_${Date.now()}_u`;
    if (!regenerate) {
      db.prepare(`
        INSERT INTO chat_messages (id, session_id, role, content, citations_json, retrieved_chunks_json, latency_ms, token_usage, provider_used, model_used, created_at)
        VALUES (?, ?, 'user', ?, '[]', '[]', 0, ?, '', '', ?)
      `).run(userMsgId, sessionId, question, Math.ceil(question.length / 4), nowIso);

      if (session.title === 'New RAG Conversation') {
        db.prepare(`UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ?`).run(
          question.slice(0, 56),
          nowIso,
          sessionId,
        );
      }
    }

    const ragResult = await runRagQuery(question, {
      collectionName,
      provider,
      model,
      history,
    });

    const assistantMsgId = `msg_${Date.now()}_a`;
    const replyIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO chat_messages (id, session_id, role, content, citations_json, retrieved_chunks_json, latency_ms, token_usage, provider_used, model_used, created_at)
      VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      assistantMsgId,
      sessionId,
      ragResult.answer,
      JSON.stringify(ragResult.citations),
      JSON.stringify(ragResult.retrievedChunks),
      ragResult.latencyMs,
      ragResult.tokenUsage,
      ragResult.providerUsed,
      ragResult.modelUsed,
      replyIso,
    );

    db.prepare(`UPDATE chat_sessions SET updated_at = ?, collection_name = ? WHERE id = ?`).run(
      replyIso,
      collectionName,
      sessionId,
    );

    logActivity(
      'chat',
      'RAG Query Executed',
      `[${ragResult.providerUsed}/${ragResult.modelUsed}] "${question.slice(0, 60)}" (${ragResult.citations.length} citations, ${ragResult.latencyMs}ms)`,
      ragResult.requiresSetup ? 'warning' : 'success',
    );

    res.json({
      message: {
        id: assistantMsgId,
        session_id: sessionId,
        role: 'assistant',
        content: ragResult.answer,
        citations: ragResult.citations,
        retrieved_chunks: ragResult.retrievedChunks,
        latency_ms: ragResult.latencyMs,
        token_usage: ragResult.tokenUsage,
        provider_used: ragResult.providerUsed,
        model_used: ragResult.modelUsed,
        created_at: replyIso,
      },
      requiresSetup: ragResult.requiresSetup || false,
      setupInstructions: ragResult.setupInstructions,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'RAG query failed.';
    logActivity('error', 'Chat Query Error', message, 'error');
    res.status(500).json({ error: message });
  }
});

// ==================== PIPELINE ====================
app.get('/api/pipeline', (_req: Request, res: Response) => {
  const runs = db
    .prepare(`SELECT * FROM pipeline_runs ORDER BY created_at DESC LIMIT 40`)
    .all() as Array<Record<string, unknown>>;

  const formatted = runs.map((r) => ({
    ...r,
    stages: safeJsonParse(String(r.stages_json || '[]'), []),
  }));

  const stats = db
    .prepare(
      `SELECT
         COUNT(*) as total_runs,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_runs,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_runs,
         COALESCE(AVG(duration_ms), 0) as avg_duration_ms,
         COALESCE(SUM(chunks_generated), 0) as total_chunks_processed
       FROM pipeline_runs`,
    )
    .get();

  res.json({ runs: formatted, stats, config: getSettings() });
});

// ==================== ANALYTICS ====================
app.get('/api/analytics', (_req: Request, res: Response) => {
  const uploadsByDay = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as date, COUNT(*) as count, COALESCE(SUM(size_bytes), 0) as bytes
       FROM documents WHERE is_deleted = 0
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`,
    )
    .all();

  const queriesByDay = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as date, COUNT(*) as count,
         COALESCE(AVG(latency_ms), 0) as avg_latency,
         COALESCE(SUM(token_usage), 0) as tokens
       FROM chat_messages WHERE role = 'assistant'
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`,
    )
    .all();

  const topDocuments = db
    .prepare(
      `SELECT id, name, extension, access_count, chunk_count, size_bytes
       FROM documents WHERE is_deleted = 0
       ORDER BY access_count DESC LIMIT 8`,
    )
    .all();

  const folderActivity = computeFolderStats()
    .sort((a, b) => b.file_count - a.file_count)
    .slice(0, 8);

  const pipelinePerf = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as succeeded,
         COALESCE(AVG(duration_ms), 0) as avg_duration_ms
       FROM pipeline_runs`,
    )
    .get() as { total: number; succeeded: number; avg_duration_ms: number };

  const tokenStats = db
    .prepare(
      `SELECT COALESCE(SUM(token_usage), 0) as total_tokens, COALESCE(AVG(latency_ms), 0) as avg_latency_ms
       FROM chat_messages WHERE role = 'assistant'`,
    )
    .get();

  res.json({
    uploadsByDay,
    queriesByDay,
    topDocuments,
    folderActivity,
    pipelinePerf,
    tokenStats,
  });
});

// ==================== EVALUATIONS ====================
app.get('/api/evaluations', (_req: Request, res: Response) => {
  const evaluations = db
    .prepare(`SELECT * FROM evaluations ORDER BY created_at DESC`)
    .all() as Array<Record<string, unknown>>;

  const formatted = evaluations.map((e) => ({
    ...e,
    retrieved_chunks: safeJsonParse(String(e.retrieved_chunks_json || '[]'), []),
  }));
  res.json({ evaluations: formatted });
});

app.post('/api/evaluations/run', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question || '').trim();
    const expectedAnswer = String(req.body?.expected_answer || '').trim();
    const collectionName = String(req.body?.collection_name || 'all');
    const provider = req.body?.provider ? String(req.body.provider) : undefined;
    const model = req.body?.model ? String(req.body.model) : undefined;

    if (!question) {
      res.status(400).json({ error: 'Evaluation question is required.' });
      return;
    }

    const evaluation = await runRagEvaluation(question, expectedAnswer, collectionName, provider, model);
    res.status(201).json({ evaluation });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Evaluation failed.' });
  }
});

app.delete('/api/evaluations/:id', (req: Request, res: Response) => {
  db.prepare(`DELETE FROM evaluations WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// ==================== ACTIVITY LOGS & NOTIFICATIONS ====================
app.get('/api/logs', (req: Request, res: Response) => {
  const category = req.query.category ? String(req.query.category) : 'all';
  const level = req.query.level ? String(req.query.level) : 'all';
  const q = req.query.q ? String(req.query.q).trim() : '';

  let sql = `SELECT * FROM activity_logs WHERE 1=1`;
  const params: string[] = [];

  if (category !== 'all') {
    sql += ` AND category = ?`;
    params.push(category);
  }
  if (level !== 'all') {
    sql += ` AND level = ?`;
    params.push(level);
  }
  if (q) {
    sql += ` AND (action LIKE ? OR details LIKE ?)`;
    params.push(`%${q}%`, `%${q}%`);
  }
  sql += ` ORDER BY created_at DESC LIMIT 200`;

  const logs = db.prepare(sql).all(...params);
  res.json({ logs });
});

app.get('/api/notifications', (_req: Request, res: Response) => {
  const notifications = db
    .prepare(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT 25`)
    .all() as Array<Record<string, unknown>>;
  res.json({
    notifications: notifications.map((n) => ({ ...n, is_read: Boolean(n.is_read) })),
  });
});

app.post('/api/notifications/read-all', (_req: Request, res: Response) => {
  db.prepare(`UPDATE notifications SET is_read = 1`).run();
  res.json({ ok: true });
});

// ==================== SETTINGS ====================
app.get('/api/settings', async (_req: Request, res: Response) => {
  const settings = getSettings();
  const chroma = await checkExternalChromaStatus();
  res.json({
    settings,
    envStatus: {
      geminiKeyConfigured: Boolean(getGeminiClient()),
      groqKeyConfigured: Boolean(process.env.GROQ_API_KEY),
      chromaServer: chroma,
    },
  });
});

app.put('/api/settings', (req: Request, res: Response) => {
  const updates = (req.body?.settings || {}) as Record<string, string>;
  const allowedKeys = new Set([
    'llm_provider',
    'llm_model',
    'embedding_model',
    'chunk_size',
    'chunk_overlap',
    'top_k',
    'similarity_threshold',
    'chroma_collection',
    'chroma_mode',
    'user_name',
    'user_email',
    'user_role',
    'notifications_enabled',
    'auto_index',
  ]);

  for (const [k, v] of Object.entries(updates)) {
    if (allowedKeys.has(k)) {
      setSetting(k, String(v));
    }
  }
  logActivity('settings', 'Configuration Updated', 'Updated RAG Pipeline and workspace preferences', 'info');
  addNotification('Settings Saved', 'Pipeline parameters updated for subsequent ingestion and queries.', 'info');
  res.json({ settings: getSettings() });
});

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ==================== VITE / STATIC SERVING ====================
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distDir = path.resolve(process.cwd(), 'dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RAG Studio server listening on http://0.0.0.0:${PORT}`);
});
