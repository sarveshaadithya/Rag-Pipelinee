import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronRight,
  Cpu,
  Database,
  FileBarChart,
  FileText,
  FlaskConical,
  FolderOpen,
  GitBranch,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatBytes, formatRelative } from '../lib/format';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NotificationItem } from '../types';

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/analytics', label: 'Analytics Dashboard', icon: BarChart3 },
      { to: '/chat', label: 'AI Chat Assistant', icon: MessageSquare },
    ],
  },
  {
    label: 'Knowledge & Storage',
    items: [
      { to: '/knowledge-base', label: 'Knowledge Base', icon: BookOpen },
      { to: '/documents', label: 'Documents', icon: FileText },
      { to: '/folders', label: 'My Folders', icon: FolderOpen },
      { to: '/collections', label: 'Collections', icon: Layers },
    ],
  },
  {
    label: 'RAG Engine',
    items: [
      { to: '/pipeline', label: 'RAG Pipeline', icon: GitBranch },
      { to: '/embeddings', label: 'Embeddings Manager', icon: Cpu },
      { to: '/vector-db', label: 'Vector Database', icon: Database },
      { to: '/evaluation', label: 'Evaluation & Testing', icon: FlaskConical },
    ],
  },
  {
    label: 'Governance',
    items: [
      { to: '/logs', label: 'Activity Logs', icon: Activity },
      { to: '/reports', label: 'Reports', icon: FileBarChart },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/analytics': 'Analytics Dashboard',
  '/chat': 'AI Chat Assistant',
  '/knowledge-base': 'Knowledge Base',
  '/documents': 'Documents',
  '/folders': 'My Folders',
  '/collections': 'Collections',
  '/pipeline': 'RAG Pipeline',
  '/embeddings': 'Embeddings Manager',
  '/vector-db': 'Vector Database',
  '/evaluation': 'Evaluation & Testing',
  '/logs': 'Activity Logs',
  '/reports': 'Reports',
  '/settings': 'Settings',
  '/recycle-bin': 'Recycle Bin',
};

export function Layout({ children }: { children: ReactNode }) {
  const { openUpload, openPreview, refreshKey } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    documents: Array<{ id: string; name: string; extension: string; size_bytes: number }>;
    folders: Array<{ id: string; name: string }>;
    collections: Array<{ id: string; name: string }>;
  }>({ documents: [], folders: [], collections: [] });

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [userName, setUserName] = useState('Aarav Sharma');
  const [userRole, setUserRole] = useState('AI/ML Engineering Intern');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const loadHeaderMeta = () => {
    api
      .get('/notifications')
      .then((res) => setNotifications(res.data.notifications || []))
      .catch(() => {});
    api
      .get('/settings')
      .then((res) => {
        if (res.data.settings?.user_name) setUserName(res.data.settings.user_name);
        if (res.data.settings?.user_role) setUserRole(res.data.settings.user_role);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHeaderMeta();
  }, [refreshKey]);

  // Keyboard shortcuts (Cmd/Ctrl+K search, Cmd/Ctrl+U upload)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        openUpload();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openUpload]);

  // Click outside search dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Debounced global search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults({ documents: [], folders: [], collections: [] });
      return;
    }
    const timer = setTimeout(() => {
      api
        .get('/search', { params: { q: searchQuery.trim() } })
        .then((res) => setSearchResults(res.data))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Workspace';

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#F5F8FF] border-r border-[#E2E8F0]">
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4">
        <Link
          to="/"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#4169E1] text-white">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-none stroke-current" strokeWidth="2.1">
              <path d="M12 3L4 7.5v9L12 21l8-4.5v-9L12 3z" />
              <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
            </svg>
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-display text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
              RAG Studio
            </span>
          )}
        </Link>
        {!isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#0F172A] lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wide text-[#64748B]">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white text-[#4169E1] shadow-xs border border-[#E2E8F0]'
                          : 'text-[#334155] hover:bg-white/70 hover:text-[#0F172A]'
                      } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#E2E8F0] p-3">
        <NavLink
          to="/recycle-bin"
          onClick={() => isMobile && setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-white text-[#4169E1] border border-[#E2E8F0]'
                : 'text-[#475569] hover:bg-white/70 hover:text-[#0F172A]'
            } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
          }
          title={collapsed && !isMobile ? 'Recycle Bin' : undefined}
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Recycle Bin</span>}
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[264px] max-w-[82vw]">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          {/* Left: Mobile toggle + Breadcrumb */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#E2E8F0] p-2 text-[#334155] hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link to="/" className="hidden text-[#64748B] hover:text-[#0F172A] sm:inline whitespace-nowrap">
                RAG Studio
              </Link>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[#94A3B8] sm:inline" />
              <span className="truncate font-semibold text-[#0F172A]">{pageTitle}</span>
            </nav>
          </div>

          {/* Center: Global Search */}
          <div ref={searchWrapRef} className="relative hidden max-w-md flex-1 md:block">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search documents, folders, collections... (Ctrl+K)"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4169E1] focus:bg-white focus:outline-none"
              />
            </div>

            {searchOpen && searchQuery.trim() && (
              <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
                {searchResults.documents.length === 0 &&
                searchResults.folders.length === 0 &&
                searchResults.collections.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[#64748B]">
                    No matches for "{searchQuery}"
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {searchResults.documents.length > 0 && (
                      <div className="py-1">
                        <div className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                          Documents
                        </div>
                        {searchResults.documents.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              openPreview(doc.id);
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[#F5F8FF]"
                          >
                            <span className="truncate font-medium text-[#0F172A]">{doc.name}</span>
                            <span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-[#64748B]">
                              {formatBytes(doc.size_bytes)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.folders.length > 0 && (
                      <div className="py-1">
                        <div className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                          Folders
                        </div>
                        {searchResults.folders.map((fld) => (
                          <button
                            key={fld.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/folders?folder=${fld.id}`);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[#F5F8FF]"
                          >
                            <FolderOpen className="h-3.5 w-3.5 text-[#4169E1]" />
                            <span className="truncate text-[#0F172A]">{fld.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.collections.length > 0 && (
                      <div className="py-1">
                        <div className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                          Collections
                        </div>
                        {searchResults.collections.map((col) => (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate('/collections');
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-[#F5F8FF]"
                          >
                            <Layers className="h-3.5 w-3.5 text-[#8B7CF6]" />
                            <span className="truncate text-[#0F172A]">{col.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => openUpload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3154C4] whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Quick Upload</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F5F8FF] hover:text-[#0F172A]"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#4169E1] px-1 font-mono text-[10px] font-semibold tabular-nums text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                    <span className="text-sm font-semibold text-[#0F172A]">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-medium text-[#4169E1] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                        No notifications yet
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 ${n.is_read ? 'bg-white' : 'bg-[#F5F8FF]/60'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#0F172A]">{n.title}</span>
                            <span className="text-[11px] text-[#64748B]">
                              {formatRelative(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#475569]">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Help & Support */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hidden rounded-lg border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F5F8FF] hover:text-[#0F172A] sm:inline-flex"
              aria-label="Help and support"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] p-1 pr-2.5 hover:bg-[#F5F8FF]"
              >
                {!avatarError ? (
                  <img
                    src="/src/assets/images/avatar_rag_engineer_1797231677623.jpg"
                    alt={userName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="h-7 w-7 rounded-md object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#4169E1] text-xs font-semibold text-white">
                    {userName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="hidden text-xs font-medium text-[#0F172A] xl:inline whitespace-nowrap">
                  {userName}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl">
                  <div className="border-b border-[#E2E8F0] px-3 py-2">
                    <div className="text-sm font-semibold text-[#0F172A]">{userName}</div>
                    <div className="text-xs text-[#64748B]">{userRole}</div>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F5F8FF]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Profile & Pipeline Settings
                  </Link>
                  <Link
                    to="/recycle-bin"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F5F8FF]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Recycle Bin
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 bg-[#F8FAFC] p-4 sm:p-6">
          <div className="mx-auto max-w-[1360px]">{children}</div>
        </main>
      </div>

      {/* Help & Shortcuts Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#0F172A]">Help & Keyboard Shortcuts</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-sm text-[#334155]">
              <p>
                RAG Studio indexes your uploaded PDF, DOCX, TXT, CSV, XLSX, PPTX, and Markdown files
                through a 10-stage LangChain splitting, vector embedding, and grounded LLM pipeline.
              </p>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span>Global Search</span>
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px]">
                    Ctrl / Cmd + K
                  </kbd>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Quick Multi-File Upload</span>
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px]">
                    Ctrl / Cmd + U
                  </kbd>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Close Modals / Menus</span>
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px]">
                    Esc
                  </kbd>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
