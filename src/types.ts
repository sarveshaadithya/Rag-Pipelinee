export interface FolderItem {
  id: string;
  name: string;
  parent_id: string | null;
  is_favorite: boolean;
  file_count: number;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  original_name: string;
  folder_id: string | null;
  folder_name?: string | null;
  collection_name: string;
  mime_type: string;
  extension: string;
  size_bytes: number;
  storage_path: string;
  status: 'pending' | 'extracting' | 'chunking' | 'embedding' | 'indexed' | 'failed';
  error_message: string | null;
  chunk_count: number;
  token_count: number;
  char_count: number;
  is_starred: boolean;
  is_deleted: boolean;
  access_count: number;
  content_preview: string;
  created_at: string;
  updated_at: string;
}

export interface ChunkItem {
  id: string;
  document_id: string;
  document_name?: string;
  collection_name: string;
  chunk_index: number;
  content: string;
  token_count: number;
  metadata_json: string;
  created_at: string;
}

export interface CollectionItem {
  id: string;
  name: string;
  description: string;
  embedding_model: string;
  distance_metric: string;
  vector_count: number;
  doc_count: number;
  created_at: string;
}

export interface Citation {
  documentId: string;
  documentName: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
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

export interface ChatSession {
  id: string;
  title: string;
  collection_name: string;
  provider: string;
  model: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  retrieved_chunks: RetrievedChunk[];
  latency_ms: number;
  token_usage: number;
  provider_used: string;
  model_used: string;
  created_at: string;
}

export interface PipelineStage {
  stageNumber: number;
  name: string;
  status: 'completed' | 'failed' | 'skipped';
  durationMs: number;
  details: string;
}

export interface PipelineRun {
  id: string;
  document_id: string | null;
  document_name: string;
  stage: string;
  status: 'running' | 'completed' | 'failed';
  chunks_generated: number;
  embedding_model: string;
  duration_ms: number;
  error_message: string | null;
  stages: PipelineStage[];
  created_at: string;
}

export interface EvaluationItem {
  id: string;
  question: string;
  expected_answer: string;
  generated_answer: string;
  collection_name: string;
  provider: string;
  model: string;
  retrieval_accuracy: number;
  faithfulness: number;
  context_relevance: number;
  answer_relevance: number;
  latency_ms: number;
  retrieved_chunks: RetrievedChunk[];
  created_at: string;
}

export interface ActivityLog {
  id: string;
  category: string;
  action: string;
  details: string;
  level: 'info' | 'success' | 'warning' | 'error';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  is_read: boolean;
  created_at: string;
}
