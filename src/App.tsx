import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { FoldersPage } from './pages/FoldersPage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { ChatAssistantPage } from './pages/ChatAssistantPage';
import { PipelinePage } from './pages/PipelinePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { VectorDatabasePage } from './pages/VectorDatabasePage';
import { EvaluationPage } from './pages/EvaluationPage';
import { LogsAndReportsPage } from './pages/LogsAndReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { RecycleBinPage } from './pages/RecycleBinPage';

export default function App() {
  return (
    <BrowserRouter>
      <WorkspaceProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/chat" element={<ChatAssistantPage />} />
            <Route path="/knowledge-base" element={<KnowledgeBasePage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/folders" element={<FoldersPage />} />
            <Route path="/collections" element={<VectorDatabasePage initialTab="collections" />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/embeddings" element={<VectorDatabasePage initialTab="search" />} />
            <Route path="/vector-db" element={<VectorDatabasePage initialTab="chunks" />} />
            <Route path="/evaluation" element={<EvaluationPage />} />
            <Route path="/logs" element={<LogsAndReportsPage mode="logs" />} />
            <Route path="/reports" element={<LogsAndReportsPage mode="reports" />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/recycle-bin" element={<RecycleBinPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
