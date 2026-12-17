import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Ban, LogOut, Menu, X } from 'lucide-react';
import { ArticleView } from './components/ArticleView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { ExplorerToolbar } from './components/ExplorerToolbar';
import {
  ConfirmDeleteDialog,
  FolderNameDialog,
  MoveTargetDialog,
} from './components/FolderDialogs';
import { FolderView } from './components/FolderView';
import type { LegalTab } from './components/LegalModal';
import { LoginScreen } from './components/LoginScreen';
import { auth } from './lib/firebase';
import { syncPageSeo } from './lib/seo';
import {
  createArticle,
  createFolder,
  deleteArticle,
  deleteFolderTree,
  moveArticle,
  moveFolder,
  renameFolder,
  seedStarterWiki,
  subscribeUserWiki,
  syncUserProfile,
  toggleArticleLock,
  togglePinArticle,
  updateArticle,
} from './lib/wikiService';
import type {
  ExplorerLocation,
  FolderViewMode,
  UserProfile,
  UserStatus,
  WikiArticle,
  WikiFolder,
  WikiRevision,
  WorkspaceSection,
} from './types/wiki';

const AdminDatabaseExplorer = lazy(() =>
  import('./components/AdminDatabaseExplorer').then((m) => ({ default: m.AdminDatabaseExplorer }))
);
const AdminExtensionsExplorer = lazy(() =>
  import('./components/AdminExtensionsExplorer').then((m) => ({
    default: m.AdminExtensionsExplorer,
  }))
);
const AdminUsersView = lazy(() =>
  import('./components/AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
);
const ArticleEditor = lazy(() =>
  import('./components/ArticleEditor').then((m) => ({ default: m.ArticleEditor }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const LgpdConsentModal = lazy(() =>
  import('./components/LgpdConsentModal').then((m) => ({ default: m.LgpdConsentModal }))
);
const RevisionHistoryModal = lazy(() =>
  import('./components/RevisionHistoryModal').then((m) => ({ default: m.RevisionHistoryModal }))
);
const UserPagesView = lazy(() =>
  import('./components/UserPagesView').then((m) => ({ default: m.UserPagesView }))
);
const WikiDirectoryViews = lazy(() =>
  import('./components/WikiDirectoryViews').then((m) => ({ default: m.WikiDirectoryViews }))
);

function LazyPaneFallback() {
  return <div className="flex-1 p-6 text-xs text-slate-500 bg-white">Carregando módulo...</div>;
}

type DialogState =
  | { kind: 'none' }
  | { kind: 'create-folder'; parentId: string }
  | { kind: 'rename-folder'; folder: WikiFolder }
  | { kind: 'move-folder'; folder: WikiFolder }
  | { kind: 'delete-folder'; folder: WikiFolder }
  | { kind: 'move-article'; article: WikiArticle }
  | { kind: 'delete-article'; article: WikiArticle }
  | { kind: 'history'; article: WikiArticle };

type EditorState =
  | { kind: 'closed' }
  | { kind: 'create'; folderId: string; initialTitle?: string; initialSlug?: string }
  | { kind: 'edit'; article: WikiArticle };

function WikiWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userStatus, setUserStatus] = useState<UserStatus>('active');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('wiki');
  const [targetUserPageUid, setTargetUserPageUid] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  const [folders, setFolders] = useState<WikiFolder[]>([]);
  const [articles, setArticles] = useState<WikiArticle[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [history, setHistory] = useState<ExplorerLocation[]>([{ kind: 'folder', folderId: 'root' }]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<FolderViewMode>('details');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [editorState, setEditorState] = useState<EditorState>({ kind: 'closed' });
  const [dialogState, setDialogState] = useState<DialogState>({ kind: 'none' });
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setUserProfile(null);
        setProfileReady(false);
        setIsAdmin(false);
        setUserStatus('active');
        setActiveSection('wiki');
        setFolders([]);
        setArticles([]);
        setDataLoaded(false);
        setEditorState({ kind: 'closed' });
        setDialogState({ kind: 'none' });
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid || !user) return;

    let mounted = true;
    syncUserProfile(user)
      .then(({ profile, isAdmin: adminFlag }) => {
        if (!mounted) return;
        setUserProfile(profile);
        setIsAdmin(adminFlag);
        setUserStatus(profile.status);
        setProfileReady(true);
      })
      .catch((err) => {
        if (!mounted) return;
        setProfileReady(true);
        setBannerError(err instanceof Error ? err.message : 'Erro ao sincronizar perfil.');
      });

    let foldersReady = false;
    let articlesReady = false;

    const unsubscribe = subscribeUserWiki(
      uid,
      (nextFolders) => {
        if (!mounted) return;
        setFolders(nextFolders);
        foldersReady = true;
        if (foldersReady && articlesReady) setDataLoaded(true);
      },
      (nextArticles) => {
        if (!mounted) return;
        setArticles(nextArticles);
        articlesReady = true;
        if (foldersReady && articlesReady) setDataLoaded(true);
      }
    );

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [authReady, uid, user]);

  const currentLocation = history[historyIdx] || { kind: 'folder', folderId: 'root' };

  const navigateTo = useCallback(
    (loc: ExplorerLocation) => {
      setActiveSection('wiki');
      setEditorState({ kind: 'closed' });
      setMobileMenuOpen(false);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.kind === loc.kind &&
          ((last.kind === 'folder' && loc.kind === 'folder' && last.folderId === loc.folderId) ||
            (last.kind === 'article' && loc.kind === 'article' && last.articleId === loc.articleId))
        ) {
          return prev;
        }
        const next = [...sliced, loc];
        setHistoryIdx(next.length - 1);
        return next;
      });
    },
    [historyIdx]
  );

  const expandAncestors = useCallback(
    (folderId: string) => {
      const toExpand: string[] = [];
      let cursor = folderId;
      while (cursor && cursor !== 'root') {
        toExpand.push(cursor);
        const found = folders.find((f) => f.id === cursor);
        cursor = found ? found.parentId : 'root';
      }
      if (toExpand.length > 0) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          for (const id of toExpand) next.add(id);
          return next;
        });
      }
    },
    [folders]
  );

  const openFolder = useCallback(
    (folderId: string) => {
      setSearchQuery('');
      expandAncestors(folderId);
      navigateTo({ kind: 'folder', folderId });
    },
    [expandAncestors, navigateTo]
  );

  const openArticle = useCallback(
    (articleId: string) => {
      setSearchQuery('');
      const found = articles.find((a) => a.id === articleId);
      if (found) {
        expandAncestors(found.folderId);
      }
      navigateTo({ kind: 'article', articleId });
    },
    [articles, expandAncestors, navigateTo]
  );

  const activeArticle = useMemo(() => {
    if (currentLocation.kind !== 'article') return null;
    return articles.find((a) => a.id === currentLocation.articleId) || null;
  }, [currentLocation, articles]);

  useEffect(() => {
    if (activeSection === 'wiki' && activeArticle) {
      syncPageSeo({ title: `${activeArticle.title} – WikiExplorer` });
    } else {
      syncPageSeo();
    }
  }, [activeSection, activeArticle]);

  const openRandomArticle = useCallback(() => {
    if (articles.length === 0) return;
    const pool =
      articles.length > 1 && activeArticle
        ? articles.filter((a) => a.id !== activeArticle.id)
        : articles;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) {
      openArticle(chosen.id);
    }
  }, [articles, activeArticle, openArticle]);

  const activeFolderId = useMemo(() => {
    if (currentLocation.kind === 'folder') {
      if (currentLocation.folderId === 'root') return 'root';
      const exists = folders.some((f) => f.id === currentLocation.folderId);
      return exists ? currentLocation.folderId : 'root';
    }
    if (activeArticle) return activeArticle.folderId;
    return 'root';
  }, [currentLocation, folders, activeArticle]);

  const activeFolder = useMemo(
    () => (activeFolderId === 'root' ? null : folders.find((f) => f.id === activeFolderId) || null),
    [activeFolderId, folders]
  );

  const breadcrumbs = useMemo(() => {
    const chain: { id: string; label: string; kind: 'folder' | 'article' }[] = [];
    let cursor = activeFolderId;
    const guard = new Set<string>();
    while (cursor && cursor !== 'root' && !guard.has(cursor)) {
      guard.add(cursor);
      const found = folders.find((f) => f.id === cursor);
      if (!found) break;
      chain.unshift({ id: found.id, label: found.name, kind: 'folder' });
      cursor = found.parentId;
    }
    chain.unshift({ id: 'root', label: 'Wiki (Raiz)', kind: 'folder' });
    if (activeArticle && editorState.kind === 'closed') {
      chain.push({ id: activeArticle.id, label: activeArticle.title, kind: 'article' });
    }
    return chain;
  }, [activeFolderId, folders, activeArticle, editorState.kind]);

  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx < history.length - 1;
  const canGoUp =
    Boolean(activeArticle) || (activeFolderId !== 'root' && Boolean(activeFolder));

  const handleBack = () => {
    if (!canGoBack) return;
    setEditorState({ kind: 'closed' });
    setHistoryIdx((i) => Math.max(0, i - 1));
  };

  const handleForward = () => {
    if (!canGoForward) return;
    setEditorState({ kind: 'closed' });
    setHistoryIdx((i) => Math.min(history.length - 1, i + 1));
  };

  const handleUp = () => {
    if (activeArticle) {
      openFolder(activeArticle.folderId);
      return;
    }
    if (activeFolder) {
      openFolder(activeFolder.parentId);
    }
  };

  const handleToggleExpand = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return folders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return folders.filter((f) => f.parentId === activeFolderId);
  }, [folders, searchQuery, activeFolderId]);

  const visibleArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return articles.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return articles.filter((a) => a.folderId === activeFolderId);
  }, [articles, searchQuery, activeFolderId]);

  const handleSeedStarter = async () => {
    if (!user) return;
    setSeeding(true);
    setBannerError(null);
    try {
      await seedStarterWiki(user.uid, user.displayName || 'Usuário');
      setExpandedIds(new Set());
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Erro ao criar Wiki de exemplo.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F5F8] flex items-center justify-center">
        <div className="text-sm text-slate-600 font-display">Verificando sessão Google...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (profileReady && userStatus === 'suspended' && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#F3F5F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-8 text-center">
          <Ban className="w-8 h-8 text-red-700 mx-auto mb-3" />
          <h1 className="font-display text-lg font-semibold text-slate-900 mb-2">
            Conta suspensa
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            O acesso desta conta foi suspenso por um administrador. Entre em contato caso precise de reativação.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    );
  }

  const authorName =
    userProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Usuário';
  const isCompletelyEmpty = dataLoaded && folders.length === 0 && articles.length === 0;
  const isAdminOnlySection =
    activeSection === 'admin-db' ||
    activeSection === 'admin-extensions' ||
    activeSection === 'admin-users' ||
    activeSection === 'admin-sockpuppets';
  const effectiveSection: WorkspaceSection =
    isAdminOnlySection && !isAdmin ? 'wiki' : activeSection;

  const handleSelectSection = (sec: WorkspaceSection) => {
    setEditorState({ kind: 'closed' });
    if (sec === 'user-personal' || sec === 'user-talk') {
      setTargetUserPageUid(user.uid);
    }
    if (sec === 'categories') {
      setSelectedCategory(null);
    }
    setActiveSection(sec);
  };

  const openCategoryView = (category: string) => {
    setSelectedCategory(category);
    setActiveSection('categories');
  };

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden">
      {/* Top Application Header */}
      <header className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-8 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Alternar barra lateral"
            className="lg:hidden p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('wiki');
              openFolder('root');
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0067C0] transition-colors"
          >
            WikiExplorer
          </button>
        </div>

        {/* Navegação administrativa no topo visível SOMENTE para Administradores */}
        {isAdmin && (
          <nav
            aria-label="Navegação de Administração"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => setActiveSection('wiki')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                effectiveSection === 'wiki'
                  ? 'text-[#0067C0] underline underline-offset-4'
                  : 'hover:text-slate-900 hover:underline underline-offset-4'
              }`}
            >
              Wiki
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('admin-db')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                effectiveSection === 'admin-db'
                  ? 'text-[#0067C0] underline underline-offset-4'
                  : 'hover:text-slate-900 hover:underline underline-offset-4'
              }`}
            >
              Banco de Dados
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('admin-extensions')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                effectiveSection === 'admin-extensions'
                  ? 'text-[#0067C0] underline underline-offset-4'
                  : 'hover:text-slate-900 hover:underline underline-offset-4'
              }`}
            >
              Sistema / Extensões
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('admin-users')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                effectiveSection === 'admin-users'
                  ? 'text-[#0067C0] underline underline-offset-4'
                  : 'hover:text-slate-900 hover:underline underline-offset-4'
              }`}
            >
              Usuários
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('admin-sockpuppets')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                effectiveSection === 'admin-sockpuppets'
                  ? 'text-[#0067C0] underline underline-offset-4'
                  : 'hover:text-slate-900 hover:underline underline-offset-4'
              }`}
            >
              Fantoches
            </button>
          </nav>
        )}

        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => handleSelectSection('user-personal')}
            title="Abrir minha página pessoal"
            className="flex items-center gap-2 min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
          >
            {(profileReady ? userProfile?.photoURL : user.photoURL) ? (
              <img
                src={(profileReady ? userProfile?.photoURL : user.photoURL) || ''}
                alt={authorName}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full border border-slate-200 object-cover shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-[#EFF6FC] border border-[#CFE4F7] text-[#0067C0] text-xs font-semibold flex items-center justify-center shrink-0">
                {authorName.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="hidden sm:inline text-xs font-medium text-slate-700 truncate max-w-[180px]">
              {authorName}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {bannerError && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center justify-between">
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-red-700 hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Windows Explorer Split */}
      <div className="flex-1 min-h-0 flex relative">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block w-68 shrink-0 h-full">
          <ExplorerSidebar
            folders={folders}
            articles={articles}
            location={currentLocation}
            activeSection={effectiveSection}
            isAdmin={isAdmin}
            expandedIds={expandedIds}
            onSelectSection={handleSelectSection}
            onToggleExpand={handleToggleExpand}
            onSelectFolder={openFolder}
            onSelectArticle={openArticle}
            onRandomArticle={openRandomArticle}
            onCreateFolder={(parentId) => {
              setActiveSection('wiki');
              setDialogState({ kind: 'create-folder', parentId });
            }}
            onCreateArticle={(folderId) => {
              setActiveSection('wiki');
              setEditorState({ kind: 'create', folderId });
            }}
            onRenameFolder={(folder) => setDialogState({ kind: 'rename-folder', folder })}
            onDeleteFolder={(folder) => setDialogState({ kind: 'delete-folder', folder })}
          />
        </div>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-12 z-40 flex">
            <div className="w-72 h-full bg-[#F3F5F8] shadow-lg">
              <ExplorerSidebar
                folders={folders}
                articles={articles}
                location={currentLocation}
                activeSection={effectiveSection}
                isAdmin={isAdmin}
                expandedIds={expandedIds}
                onSelectSection={(sec) => {
                  setMobileMenuOpen(false);
                  handleSelectSection(sec);
                }}
                onToggleExpand={handleToggleExpand}
                onSelectFolder={openFolder}
                onSelectArticle={openArticle}
                onRandomArticle={() => {
                  setMobileMenuOpen(false);
                  openRandomArticle();
                }}
                onCreateFolder={(parentId) => {
                  setMobileMenuOpen(false);
                  setActiveSection('wiki');
                  setDialogState({ kind: 'create-folder', parentId });
                }}
                onCreateArticle={(folderId) => {
                  setMobileMenuOpen(false);
                  setActiveSection('wiki');
                  setEditorState({ kind: 'create', folderId });
                }}
                onRenameFolder={(folder) => setDialogState({ kind: 'rename-folder', folder })}
                onDeleteFolder={(folder) => setDialogState({ kind: 'delete-folder', folder })}
              />
            </div>
            <div
              className="flex-1 bg-slate-900/30"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Right Workspace Pane */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {effectiveSection === 'admin-db' && isAdmin ? (
            <Suspense fallback={<LazyPaneFallback />}>
              <AdminDatabaseExplorer />
            </Suspense>
          ) : effectiveSection === 'admin-extensions' && isAdmin ? (
            <Suspense fallback={<LazyPaneFallback />}>
              <AdminExtensionsExplorer adminUid={user.uid} adminName={authorName} />
            </Suspense>
          ) : (effectiveSection === 'admin-users' || effectiveSection === 'admin-sockpuppets') &&
            isAdmin ? (
            <Suspense fallback={<LazyPaneFallback />}>
              <AdminUsersView
                currentAdminUid={user.uid}
                initialTab={effectiveSection === 'admin-sockpuppets' ? 'sockpuppets' : 'users'}
              />
            </Suspense>
          ) : effectiveSection === 'recent-changes' || effectiveSection === 'categories' ? (
            <Suspense fallback={<LazyPaneFallback />}>
              <WikiDirectoryViews
                mode={effectiveSection}
                articles={articles}
                folders={folders}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                onOpenArticle={openArticle}
                onOpenFolder={openFolder}
              />
            </Suspense>
          ) : effectiveSection === 'user-personal' ||
            effectiveSection === 'user-talk' ||
            effectiveSection === 'user-directory' ? (
            <Suspense fallback={<LazyPaneFallback />}>
              <UserPagesView
                currentUser={user}
                currentUserId={user.uid}
                currentUserName={authorName}
                currentUserProfile={userProfile}
                isAdmin={isAdmin}
                initialMode={
                  effectiveSection === 'user-personal'
                    ? 'personal'
                    : effectiveSection === 'user-talk'
                    ? 'talk'
                    : 'directory'
                }
                targetUserId={targetUserPageUid || user.uid}
                articles={articles}
                folders={folders}
                onOpenTargetUser={(targetUid, pageType) => {
                  setTargetUserPageUid(targetUid);
                  setActiveSection(pageType === 'personal' ? 'user-personal' : 'user-talk');
                }}
                onOpenDirectory={() => setActiveSection('user-directory')}
                onOpenWikiArticle={openArticle}
                onProfileUpdated={(updated) => setUserProfile(updated)}
                onOpenLegal={(tab) => setLegalTab(tab)}
              />
            </Suspense>
          ) : (
            <>
              <ExplorerToolbar
                canGoBack={canGoBack}
                canGoForward={canGoForward}
                canGoUp={canGoUp}
                onBack={handleBack}
                onForward={handleForward}
                onUp={handleUp}
                breadcrumbs={breadcrumbs}
                onSelectFolder={openFolder}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onNewArticle={() => setEditorState({ kind: 'create', folderId: activeFolderId })}
                onNewFolder={() =>
                  setDialogState({ kind: 'create-folder', parentId: activeFolderId })
                }
                onRandomArticle={openRandomArticle}
                canOpenRandom={articles.length > 0}
                showSeedButton={isCompletelyEmpty}
                seeding={seeding}
                onSeedStarterWiki={handleSeedStarter}
                activeFolderContext={activeFolder}
              />

              {!dataLoaded ? (
                <div className="flex-1 p-6 space-y-3 bg-white">
                  <div className="h-8 bg-slate-100 rounded w-1/3 animate-pulse" />
                  <div className="h-10 bg-slate-50 border border-slate-100 rounded animate-pulse" />
                  <div className="h-10 bg-slate-50 border border-slate-100 rounded animate-pulse" />
                  <div className="h-10 bg-slate-50 border border-slate-100 rounded animate-pulse" />
                </div>
              ) : editorState.kind !== 'closed' ? (
                <Suspense fallback={<LazyPaneFallback />}>
                  <ArticleEditor
                    mode={editorState.kind}
                    initialTitle={
                      editorState.kind === 'edit'
                        ? editorState.article.title
                        : editorState.initialTitle || ''
                    }
                    initialSlug={
                      editorState.kind === 'edit'
                        ? editorState.article.slug
                        : editorState.initialSlug || ''
                    }
                    initialFolderId={
                      editorState.kind === 'edit'
                        ? editorState.article.folderId
                        : editorState.folderId
                    }
                    initialContent={
                      editorState.kind === 'edit' ? editorState.article.content : ''
                    }
                    initialTags={editorState.kind === 'edit' ? editorState.article.tags : []}
                    folders={folders}
                    articles={articles}
                    onCancel={() => setEditorState({ kind: 'closed' })}
                    onSave={async (payload) => {
                      if (editorState.kind === 'create') {
                        const created = await createArticle(user.uid, authorName, payload);
                        setEditorState({ kind: 'closed' });
                        openArticle(created.id);
                      } else {
                        await updateArticle(
                          user.uid,
                          authorName,
                          editorState.article,
                          {
                            title: payload.title,
                            slug: payload.slug,
                            content: payload.content,
                            tags: payload.tags,
                          },
                          payload.summary
                        );
                        setEditorState({ kind: 'closed' });
                      }
                    }}
                  />
                </Suspense>
              ) : activeArticle && !searchQuery.trim() ? (
                <ArticleView
                  article={activeArticle}
                  folders={folders}
                  articles={articles}
                  isAdmin={isAdmin}
                  onEdit={() => setEditorState({ kind: 'edit', article: activeArticle })}
                  onShowHistory={() => setDialogState({ kind: 'history', article: activeArticle })}
                  onMove={() => setDialogState({ kind: 'move-article', article: activeArticle })}
                  onDelete={() => setDialogState({ kind: 'delete-article', article: activeArticle })}
                  onTogglePin={() =>
                    void togglePinArticle(activeArticle.id, !activeArticle.isPinned)
                  }
                  onToggleLock={() =>
                    void toggleArticleLock(activeArticle.id, !activeArticle.isLocked)
                  }
                  onApplyBotCheck={async (nextContent, summary) => {
                    await updateArticle(
                      user.uid,
                      authorName,
                      activeArticle,
                      {
                        title: activeArticle.title,
                        slug: activeArticle.slug,
                        content: nextContent,
                        tags: activeArticle.tags,
                      },
                      summary
                    );
                  }}
                  onOpenArticle={openArticle}
                  onOpenCategory={openCategoryView}
                  onCreateMissingArticle={(suggestedSlug, suggestedTitle) =>
                    setEditorState({
                      kind: 'create',
                      folderId: activeArticle.folderId,
                      initialSlug: suggestedSlug,
                      initialTitle: suggestedTitle,
                    })
                  }
                />
              ) : (
                <FolderView
                  mode={viewMode}
                  folderId={activeFolderId}
                  searchQuery={searchQuery.trim() || undefined}
                  folders={visibleFolders}
                  articles={visibleArticles}
                  allFolders={folders}
                  selectedItemId={selectedItemId}
                  onSelectItem={setSelectedItemId}
                  onOpenFolder={openFolder}
                  onOpenArticle={openArticle}
                  onCreateFolder={() =>
                    setDialogState({ kind: 'create-folder', parentId: activeFolderId })
                  }
                  onCreateArticle={() =>
                    setEditorState({ kind: 'create', folderId: activeFolderId })
                  }
                  onRenameFolder={(folder) => setDialogState({ kind: 'rename-folder', folder })}
                  onMoveFolder={(folder) => setDialogState({ kind: 'move-folder', folder })}
                  onDeleteFolder={(folder) => setDialogState({ kind: 'delete-folder', folder })}
                  onMoveArticle={(article) => setDialogState({ kind: 'move-article', article })}
                  onDeleteArticle={(article) => setDialogState({ kind: 'delete-article', article })}
                  onTogglePinArticle={(article) =>
                    void togglePinArticle(article.id, !article.isPinned)
                  }
                  isCompletelyEmpty={isCompletelyEmpty}
                  seeding={seeding}
                  onSeedStarterWiki={handleSeedStarter}
                />
              )}

              {/* Windows Explorer Status Bar for Wiki */}
              <div className="h-7 bg-[#F3F5F8] border-t border-slate-200 px-4 flex items-center justify-between text-[11px] text-slate-600 shrink-0 select-none">
                <div className="flex items-center gap-3 tabular-nums">
                  {activeArticle && editorState.kind === 'closed' && !searchQuery.trim() ? (
                    <span>
                      Artigo: {activeArticle.slug} · Revisão {activeArticle.revision}
                    </span>
                  ) : (
                    <span>
                      {visibleFolders.length + visibleArticles.length} itens ({visibleFolders.length}{' '}
                      {visibleFolders.length === 1 ? 'pasta' : 'pastas'}, {visibleArticles.length}{' '}
                      {visibleArticles.length === 1 ? 'artigo' : 'artigos'})
                    </span>
                  )}
                </div>
                <div className="hidden sm:block text-slate-500 tabular-nums">
                  Total na Wiki: {folders.length} pastas · {articles.length} artigos
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Rodapé global do projeto */}
      <footer className="bg-white border-t border-slate-200 px-4 py-2 text-[11px] text-slate-600 leading-relaxed shrink-0">
        <p className="text-center">
          WikiExplorer é um projeto realizado por &quot;Natasha Ivanovich Legasov&quot; para protótipos de Wikis alternativas a MediaWiki, com parceria ao ecossistema WazzimaGiygg. Projeto com aprimorament contínuo, confira as atualizações no GitHub e também em plataformas como Vercel. Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!
          {' · '}
          <button
            type="button"
            onClick={() => setLegalTab('privacy')}
            className="text-[#0067C0] hover:underline font-medium cursor-pointer"
          >
            Privacidade &amp; LGPD
          </button>
          {' · '}
          <button
            type="button"
            onClick={() => setLegalTab('dpo')}
            className="text-[#0067C0] hover:underline font-medium cursor-pointer"
          >
            Encarregado (DPO)
          </button>
        </p>
      </footer>

      {/* Modal Dialogs */}
      {dialogState.kind === 'create-folder' && (
        <FolderNameDialog
          title="Nova Pasta"
          confirmLabel="Criar Pasta"
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async (name) => {
            const created = await createFolder(user.uid, name, dialogState.parentId);
            expandAncestors(created.id);
          }}
        />
      )}

      {dialogState.kind === 'rename-folder' && (
        <FolderNameDialog
          title="Renomear Pasta"
          initialName={dialogState.folder.name}
          confirmLabel="Salvar Nome"
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async (name) => {
            await renameFolder(dialogState.folder.id, name);
          }}
        />
      )}

      {dialogState.kind === 'move-folder' && (
        <MoveTargetDialog
          title={`Mover pasta "${dialogState.folder.name}"`}
          currentParentId={dialogState.folder.parentId}
          folders={folders}
          excludeFolderId={dialogState.folder.id}
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async (targetFolderId) => {
            await moveFolder(dialogState.folder.id, targetFolderId, folders);
          }}
        />
      )}

      {dialogState.kind === 'move-article' && (
        <MoveTargetDialog
          title={`Mover artigo "${dialogState.article.title}"`}
          currentParentId={dialogState.article.folderId}
          folders={folders}
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async (targetFolderId) => {
            await moveArticle(dialogState.article.id, targetFolderId);
          }}
        />
      )}

      {dialogState.kind === 'delete-folder' && (
        <ConfirmDeleteDialog
          itemType="folder"
          folder={dialogState.folder}
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async () => {
            const targetFolder = dialogState.folder;
            await deleteFolderTree(user.uid, targetFolder.id, folders, articles);
            if (activeFolderId === targetFolder.id) {
              openFolder(targetFolder.parentId);
            }
          }}
        />
      )}

      {dialogState.kind === 'delete-article' && (
        <ConfirmDeleteDialog
          itemType="article"
          article={dialogState.article}
          onClose={() => setDialogState({ kind: 'none' })}
          onConfirm={async () => {
            const targetArticle = dialogState.article;
            await deleteArticle(user.uid, targetArticle.id);
            if (activeArticle?.id === targetArticle.id) {
              openFolder(targetArticle.folderId);
            }
          }}
        />
      )}

      {dialogState.kind === 'history' && (
        <Suspense fallback={null}>
          <RevisionHistoryModal
            uid={user.uid}
            article={dialogState.article}
            articles={articles}
            isAdmin={isAdmin}
            onClose={() => setDialogState({ kind: 'none' })}
            onRestore={async (rev: WikiRevision) => {
              await updateArticle(
                user.uid,
                authorName,
                dialogState.article,
                {
                  title: rev.title,
                  slug: dialogState.article.slug,
                  content: rev.content,
                  tags: dialogState.article.tags,
                },
                `Restaurado da revisão ${rev.revision}`
              );
            }}
          />
        </Suspense>
      )}

      {profileReady &&
        userProfile &&
        userProfile.lgpdConsentAccepted !== true && (
          <Suspense fallback={null}>
            <LgpdConsentModal
              user={user}
              profile={userProfile}
              onConsentAccepted={(updated) => setUserProfile(updated)}
              onOpenLegal={(tab) => setLegalTab(tab)}
              onSignOut={handleSignOut}
            />
          </Suspense>
        )}

      {legalTab && (
        <Suspense fallback={null}>
          <LegalModal initialTab={legalTab} onClose={() => setLegalTab(null)} />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WikiWorkspace />
    </ErrorBoundary>
  );
}
