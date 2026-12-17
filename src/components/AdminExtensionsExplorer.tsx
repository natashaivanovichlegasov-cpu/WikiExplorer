import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  Pencil,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import {
  createSystemExtension,
  deleteSystemExtension,
  ensureBotExtensionInstalled,
  loadSystemExtensions,
  runBotScanAcrossWiki,
  seedStarterExtensions,
  updateSystemExtension,
} from '../lib/adminService';
import {
  MAX_EXT_DESC_LEN,
  MAX_EXT_NAME_LEN,
  MAX_EXT_VERSION_LEN,
  SYSTEM_EXTENSIONS_BASE_PATH,
  type ExtensionLanguage,
  type FolderViewMode,
  type SystemExtension,
} from '../types/wiki';

interface AdminExtensionsExplorerProps {
  adminUid: string;
  adminName: string;
}

type ExtViewState =
  | { kind: 'folder'; path: string }
  | { kind: 'edit'; extension: SystemExtension }
  | { kind: 'create'; folderPath: string };

const SYSTEM_ROOT = 'Sistema';
const EXTENSIONS_PARENT = 'Sistema/Extensões';

function formatTs(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

function getParentPath(path: string): string | null {
  const parts = path.split('/').filter(Boolean);
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join('/');
}

export function AdminExtensionsExplorer({ adminUid, adminName }: AdminExtensionsExplorerProps) {
  const [extensions, setExtensions] = useState<SystemExtension[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [runningBot, setRunningBot] = useState(false);
  const [botReportMsg, setBotReportMsg] = useState<string | null>(null);

  const [history, setHistory] = useState<string[]>([SYSTEM_EXTENSIONS_BASE_PATH]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [viewState, setViewState] = useState<ExtViewState>({
    kind: 'folder',
    path: SYSTEM_EXTENSIONS_BASE_PATH,
  });

  const [customSubfolders, setCustomSubfolders] = useState<string[]>([]);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(
    () => new Set([SYSTEM_ROOT, EXTENSIONS_PARENT, SYSTEM_EXTENSIONS_BASE_PATH])
  );
  const [viewMode, setViewMode] = useState<FolderViewMode>('details');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Subfolder modal
  const [newFolderModal, setNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Delete confirmation
  const [confirmDeleteExt, setConfirmDeleteExt] = useState<SystemExtension | null>(null);

  // Application editor fields
  const [appName, setAppName] = useState('');
  const [appFolderPath, setAppFolderPath] = useState(SYSTEM_EXTENSIONS_BASE_PATH);
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [appLanguage, setAppLanguage] = useState<ExtensionLanguage>('typescript');
  const [appDescription, setAppDescription] = useState('');
  const [appEnabled, setAppEnabled] = useState(true);
  const [appCode, setAppCode] = useState('');
  const [savingApp, setSavingApp] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  const refreshExtensions = useCallback(async () => {
    setLoading(true);
    try {
      const items = await loadSystemExtensions();
      setExtensions(items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshExtensions();
  }, [refreshExtensions]);

  const currentFolderPath =
    viewState.kind === 'folder'
      ? viewState.path
      : viewState.kind === 'edit'
      ? viewState.extension.folderPath
      : viewState.folderPath;

  const openFolder = useCallback(
    (path: string) => {
      setSearchQuery('');
      setViewState({ kind: 'folder', path });
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        if (sliced[sliced.length - 1] === path) return prev;
        const next = [...sliced, path];
        setHistoryIdx(next.length - 1);
        return next;
      });
    },
    [historyIdx]
  );

  const openExtensionEditor = (ext: SystemExtension) => {
    setAppName(ext.name);
    setAppFolderPath(ext.folderPath);
    setAppVersion(ext.version);
    setAppLanguage(ext.language);
    setAppDescription(ext.description);
    setAppEnabled(ext.enabled);
    setAppCode(ext.code);
    setAppError(null);
    setViewState({ kind: 'edit', extension: ext });
  };

  const openNewExtension = (folderPath: string) => {
    const validTarget = folderPath.startsWith(SYSTEM_EXTENSIONS_BASE_PATH)
      ? folderPath
      : SYSTEM_EXTENSIONS_BASE_PATH;
    setAppName('nova-aplicacao.app.ts');
    setAppFolderPath(validTarget);
    setAppVersion('1.0.0');
    setAppLanguage('typescript');
    setAppDescription('');
    setAppEnabled(true);
    setAppCode(
      `// Aplicação editável do sistema\nexport function initExtension() {\n  return { status: 'ready' };\n}\n`
    );
    setAppError(null);
    setViewState({ kind: 'create', folderPath: validTarget });
  };

  // All folders present in Sistema > Extensões > Extensões
  const allFolderPaths = useMemo(() => {
    const set = new Set<string>([
      SYSTEM_ROOT,
      EXTENSIONS_PARENT,
      SYSTEM_EXTENSIONS_BASE_PATH,
      ...customSubfolders,
    ]);
    for (const ext of extensions) {
      const parts = ext.folderPath.split('/').filter(Boolean);
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        set.add(acc);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [extensions, customSubfolders]);

  const getDirectChildFolders = (parentPath: string): string[] => {
    const depth = parentPath.split('/').length;
    return allFolderPaths.filter(
      (p) => p.startsWith(`${parentPath}/`) && p.split('/').length === depth + 1
    );
  };

  const visibleFolders = useMemo(() => {
    if (viewState.kind !== 'folder') return [];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return allFolderPaths.filter((p) => p.toLowerCase().includes(q));
    }
    return getDirectChildFolders(viewState.path);
  }, [viewState, searchQuery, allFolderPaths]);

  const visibleExtensions = useMemo(() => {
    if (viewState.kind !== 'folder') return [];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return extensions.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.code.toLowerCase().includes(q)
      );
    }
    return extensions.filter((e) => e.folderPath === viewState.path);
  }, [viewState, searchQuery, extensions]);

  const breadcrumbs = useMemo(() => {
    const parts = currentFolderPath.split('/').filter(Boolean);
    const items: { label: string; path: string }[] = [];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      items.push({ label: part, path: acc });
    }
    return items;
  }, [currentFolderPath]);

  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx < history.length - 1;
  const parentPath = getParentPath(currentFolderPath);
  const canGoUp = viewState.kind !== 'folder' || Boolean(parentPath);

  const handleBack = () => {
    if (!canGoBack) return;
    const target = history[historyIdx - 1];
    setHistoryIdx((i) => i - 1);
    setViewState({ kind: 'folder', path: target });
  };

  const handleForward = () => {
    if (!canGoForward) return;
    const target = history[historyIdx + 1];
    setHistoryIdx((i) => i + 1);
    setViewState({ kind: 'folder', path: target });
  };

  const handleUp = () => {
    if (viewState.kind !== 'folder') {
      openFolder(currentFolderPath);
      return;
    }
    if (parentPath) {
      openFolder(parentPath);
    }
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppError(null);
    setSavingApp(true);
    try {
      if (viewState.kind === 'create') {
        await createSystemExtension(adminName, {
          name: appName,
          folderPath: appFolderPath,
          description: appDescription,
          language: appLanguage,
          code: appCode,
          enabled: appEnabled,
          version: appVersion,
        });
      } else if (viewState.kind === 'edit') {
        await updateSystemExtension(viewState.extension.id, adminName, {
          name: appName,
          folderPath: appFolderPath,
          description: appDescription,
          language: appLanguage,
          code: appCode,
          enabled: appEnabled,
          version: appVersion,
        });
      }
      await refreshExtensions();
      openFolder(appFolderPath);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Erro ao salvar extensão.');
    } finally {
      setSavingApp(false);
    }
  };

  const handleCreateSubfolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim().replace(/[/\\]/g, '-');
    if (!clean) return;
    const base = currentFolderPath.startsWith(SYSTEM_EXTENSIONS_BASE_PATH)
      ? currentFolderPath
      : SYSTEM_EXTENSIONS_BASE_PATH;
    const full = `${base}/${clean}`;
    setCustomSubfolders((prev) => (prev.includes(full) ? prev : [...prev, full]));
    setExpandedPaths((prev) => new Set([...prev, base, full]));
    setNewFolderName('');
    setNewFolderModal(false);
    openFolder(full);
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedStarterExtensions(adminName);
      await refreshExtensions();
      openFolder(SYSTEM_EXTENSIONS_BASE_PATH);
    } finally {
      setSeeding(false);
    }
  };

  const botExtension = useMemo(
    () =>
      extensions.find((e) => e.name.toLowerCase().includes('bot-verificador')) || null,
    [extensions]
  );

  const handleInstallBot = async () => {
    setSeeding(true);
    try {
      await ensureBotExtensionInstalled(adminName);
      await refreshExtensions();
      setBotReportMsg('Extensão WikiBot instalada em Sistema / Extensões.');
    } finally {
      setSeeding(false);
    }
  };

  const handleRunBotAll = async () => {
    setRunningBot(true);
    setBotReportMsg(null);
    try {
      const summary = await runBotScanAcrossWiki(adminUid, adminName);
      setBotReportMsg(
        `WikiBot executado: ${summary.scanned} artigo(s) verificado(s), ${summary.flagged} com pendências e ${summary.updated} atualizado(s) com predefinição.`
      );
    } catch (err) {
      setBotReportMsg(
        err instanceof Error ? err.message : 'Erro ao executar verificação por bot.'
      );
    } finally {
      setRunningBot(false);
    }
  };

  const renderTreeBranch = (path: string) => {
    const label = path.split('/').pop() || path;
    const children = getDirectChildFolders(path);
    const branchExtensions = extensions.filter((e) => e.folderPath === path);
    const hasKids = children.length > 0 || branchExtensions.length > 0;
    const isExpanded = expandedPaths.has(path);
    const isSelected = viewState.kind === 'folder' && viewState.path === path;

    return (
      <div key={path}>
        <div
          className={`flex items-center gap-1 px-1 py-0.5 rounded-[3px] border text-[13px] transition-colors cursor-pointer ${
            isSelected
              ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98] font-medium'
              : 'border-transparent text-slate-700 hover:bg-[#E8EEF5] hover:border-slate-300/60'
          }`}
        >
          <button
            type="button"
            onClick={() =>
              setExpandedPaths((prev) => {
                const next = new Set(prev);
                if (next.has(path)) next.delete(path);
                else next.add(path);
                return next;
              })
            }
            className="w-4 h-4 flex items-center justify-center rounded-[2px] hover:bg-slate-300/60 text-slate-500 shrink-0 cursor-pointer"
          >
            {hasKids ? (
              isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )
            ) : (
              <span className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => openFolder(path)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
          >
            {isExpanded ? (
              <FolderOpen className="w-4 h-4 text-[#D99B26] shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
            )}
            <span className="truncate">{label}</span>
          </button>
        </div>

        {isExpanded && hasKids && (
          <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
            {children.map((child) => renderTreeBranch(child))}
            {branchExtensions.map((ext) => {
              const isExtActive =
                viewState.kind === 'edit' && viewState.extension.id === ext.id;
              return (
                <button
                  key={ext.id}
                  type="button"
                  onClick={() => openExtensionEditor(ext)}
                  className={`w-full flex items-center gap-1.5 pl-4 pr-1.5 py-1 rounded-[3px] border text-left text-xs transition-colors cursor-pointer ${
                    isExtActive
                      ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98] font-medium'
                      : 'border-transparent text-slate-600 hover:bg-[#E8EEF5] hover:border-slate-300/60 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">{ext.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* OS Explorer Toolbar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="px-3 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2 border-b border-slate-100">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              title="Voltar"
              className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleForward}
              disabled={!canGoForward}
              title="Avançar"
              className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleUp}
              disabled={!canGoUp}
              title="Pasta acima"
              className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>

          <nav
            aria-label="Endereço do Sistema e Extensões"
            className="flex-1 min-w-[220px] flex items-center gap-1 px-3 py-1.5 bg-[#F8FAFC] border border-slate-200 rounded text-xs overflow-x-auto"
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1 && viewState.kind === 'folder';
              return (
                <div key={crumb.path} className="flex items-center gap-1 shrink-0">
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  <button
                    type="button"
                    onClick={() => openFolder(crumb.path)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap ${
                      isLast
                        ? 'font-semibold text-slate-900'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {crumb.label}
                  </button>
                </div>
              );
            })}
            {viewState.kind !== 'folder' && (
              <div className="flex items-center gap-1 shrink-0">
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="px-1.5 py-0.5 font-semibold text-slate-900">
                  {viewState.kind === 'create' ? 'nova-extensao' : viewState.extension.name}
                </span>
              </div>
            )}
          </nav>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar extensões..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded focus:outline-none focus:border-[#0067C0] focus:bg-white"
            />
          </div>
        </div>

        <div className="px-3 py-1.5 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openNewExtension(currentFolderPath)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer whitespace-nowrap"
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Nova Extensão</span>
            </button>

            <button
              type="button"
              onClick={() => setNewFolderModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#D99B26]" />
              <span>Nova Subpasta</span>
            </button>

            {extensions.length === 0 && !loading && (
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0067C0] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E1EFFB] rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{seeding ? 'Carregando...' : 'Carregar Extensões Iniciais'}</span>
              </button>
            )}

            {extensions.length > 0 && !botExtension && !loading && (
              <button
                type="button"
                onClick={handleInstallBot}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0067C0] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E1EFFB] rounded cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Instalar Bot Verificador</span>
              </button>
            )}

            {botExtension && (
              <button
                type="button"
                onClick={handleRunBotAll}
                disabled={runningBot || !botExtension.enabled}
                title={
                  botExtension.enabled
                    ? 'Verificar todos os artigos da Wiki e inserir predefinições onde houver erros'
                    : 'Ative a extensão bot-verificador-artigos.app.ts para executar'
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>{runningBot ? 'Verificando artigos...' : 'Executar WikiBot nos Artigos'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('details')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                viewMode === 'details' ? 'bg-white text-slate-900' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Detalhes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tiles')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                viewMode === 'tiles' ? 'bg-white text-slate-900' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Ícones</span>
            </button>
          </div>
        </div>
      </div>

      {botReportMsg && (
        <div className="px-4 py-2 bg-[#EFF6FC] border-b border-[#CFE4F7] text-xs text-slate-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Bot className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
            <span>{botReportMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setBotReportMsg(null)}
            className="text-[#0067C0] hover:underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Split: Tree + Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="hidden md:flex w-64 shrink-0 bg-[#F3F5F8] border-r border-slate-200 flex-col select-none overflow-y-auto px-1.5 py-2">
          {renderTreeBranch(SYSTEM_ROOT)}
        </aside>

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
          {viewState.kind === 'folder' ? (
            loading ? (
              <div className="p-6 text-xs text-slate-500">Carregando sistema de extensões...</div>
            ) : visibleFolders.length === 0 && visibleExtensions.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-8 text-center">
                <div className="max-w-md">
                  <FileCode2 className="w-10 h-10 text-[#0067C0] mx-auto mb-3" />
                  <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
                    Pasta de extensões vazia
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed mb-5">
                    As extensões são classificadas como arquivos de aplicações editáveis e armazenadas dentro de{' '}
                    <span className="font-mono">Sistema &gt; Extensões &gt; Extensões</span>.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => openNewExtension(viewState.path)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer"
                    >
                      <FilePlus className="w-3.5 h-3.5" />
                      <span>Nova Extensão</span>
                    </button>
                    {extensions.length === 0 && (
                      <button
                        type="button"
                        onClick={handleSeed}
                        disabled={seeding}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0067C0] bg-[#EFF6FC] border border-[#CFE4F7] rounded cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Carregar Extensões Iniciais</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : viewMode === 'tiles' ? (
              <div className="flex-1 overflow-auto p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {visibleFolders.map((folderPath) => {
                    const name = folderPath.split('/').pop() || folderPath;
                    return (
                      <div
                        key={folderPath}
                        onClick={() => setSelectedId(folderPath)}
                        onDoubleClick={() => openFolder(folderPath)}
                        className={`p-3.5 rounded border flex items-start gap-3 cursor-pointer ${
                          selectedId === folderPath
                            ? 'bg-[#E5F1FB] border-[#99C7EC]'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Folder className="w-8 h-8 text-[#D99B26] shrink-0" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openFolder(folderPath);
                            }}
                            className="text-sm font-semibold text-slate-900 hover:text-[#0067C0] truncate block text-left cursor-pointer"
                          >
                            {name}
                          </button>
                          <p className="text-xs text-slate-500 mt-0.5">Pasta de sistema</p>
                        </div>
                      </div>
                    );
                  })}

                  {visibleExtensions.map((ext) => (
                    <div
                      key={ext.id}
                      onClick={() => setSelectedId(ext.id)}
                      onDoubleClick={() => openExtensionEditor(ext)}
                      className={`p-3.5 rounded border flex items-start gap-3 cursor-pointer ${
                        selectedId === ext.id
                          ? 'bg-[#E5F1FB] border-[#99C7EC]'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <FileCode2 className="w-8 h-8 text-[#0067C0] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openExtensionEditor(ext);
                          }}
                          className="font-mono text-xs font-semibold text-slate-900 hover:text-[#0067C0] truncate block w-full text-left cursor-pointer"
                        >
                          {ext.name}
                        </button>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Arquivo de aplicação editável
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          v{ext.version} · {ext.enabled ? 'Ativa' : 'Inativa'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2 pl-4 pr-3 font-medium">Nome</th>
                      <th className="py-2 px-3 font-medium hidden md:table-cell">Modificado em</th>
                      <th className="py-2 px-3 font-medium">Tipo</th>
                      <th className="py-2 px-3 font-medium hidden lg:table-cell">Versão / Status</th>
                      <th className="py-2 px-3 font-medium text-right hidden sm:table-cell">
                        Tamanho
                      </th>
                      <th className="py-2 pl-2 pr-4 font-medium text-right w-24">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {visibleFolders.map((folderPath) => {
                      const name = folderPath.split('/').pop() || folderPath;
                      return (
                        <tr
                          key={folderPath}
                          onClick={() => setSelectedId(folderPath)}
                          onDoubleClick={() => openFolder(folderPath)}
                          className={`h-10 cursor-pointer ${
                            selectedId === folderPath ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-1.5 pl-4 pr-3">
                            <div className="flex items-center gap-2.5">
                              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openFolder(folderPath);
                                }}
                                className="font-medium text-slate-900 hover:text-[#0067C0] cursor-pointer"
                              >
                                {name}
                              </button>
                            </div>
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-400 hidden md:table-cell">
                            —
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                            Pasta de sistema
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-400 hidden lg:table-cell">
                            —
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-400 text-right hidden sm:table-cell">
                            —
                          </td>
                          <td className="py-1.5 pl-2 pr-4 text-right text-xs">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openFolder(folderPath);
                              }}
                              className="text-[#0067C0] hover:underline cursor-pointer"
                            >
                              Abrir
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {visibleExtensions.map((ext) => {
                      const sizeLabel =
                        ext.code.length >= 1024
                          ? `${(ext.code.length / 1024).toFixed(1)} KB`
                          : `${ext.code.length} B`;
                      return (
                        <tr
                          key={ext.id}
                          onClick={() => setSelectedId(ext.id)}
                          onDoubleClick={() => openExtensionEditor(ext)}
                          className={`h-10 cursor-pointer ${
                            selectedId === ext.id ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-1.5 pl-4 pr-3 max-w-[260px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileCode2 className="w-4 h-4 text-[#0067C0] shrink-0" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openExtensionEditor(ext);
                                }}
                                className="font-mono text-xs font-medium text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                              >
                                {ext.name}
                              </button>
                            </div>
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap hidden md:table-cell">
                            {formatTs(ext.updatedAt)}
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                            Arquivo de aplicação editável
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap tabular-nums hidden lg:table-cell">
                            v{ext.version} · {ext.enabled ? 'Ativa' : 'Inativa'}
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums text-right whitespace-nowrap hidden sm:table-cell">
                            {sizeLabel}
                          </td>
                          <td className="py-1.5 pl-2 pr-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openExtensionEditor(ext);
                                }}
                                title="Editar aplicação"
                                className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteExt(ext);
                                }}
                                title="Excluir extensão"
                                className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <form
              onSubmit={handleSaveApp}
              className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white"
            >
              <div className="px-5 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-[#0067C0]" />
                  <div>
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      {viewState.kind === 'create' ? 'Nova Aplicação Editável' : appName}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Arquivo de aplicação editável · {appFolderPath}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openFolder(currentFolderPath)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Voltar</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingApp}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingApp ? 'Salvando...' : 'Salvar Aplicação'}</span>
                  </button>
                </div>
              </div>

              <div className="px-5 py-3 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 bg-white">
                <div className="md:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Nome do Arquivo da Extensão
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={MAX_EXT_NAME_LEN}
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Pasta em Sistema
                  </label>
                  <select
                    value={appFolderPath}
                    onChange={(e) => setAppFolderPath(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-[#0067C0]"
                  >
                    {allFolderPaths
                      .filter((p) => p.startsWith(SYSTEM_EXTENSIONS_BASE_PATH))
                      .map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Linguagem
                  </label>
                  <select
                    value={appLanguage}
                    onChange={(e) => setAppLanguage(e.target.value as ExtensionLanguage)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-[#0067C0]"
                  >
                    <option value="typescript">TypeScript</option>
                    <option value="javascript">JavaScript</option>
                    <option value="json">JSON</option>
                  </select>
                </div>

                <div className="md:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Versão
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={MAX_EXT_VERSION_LEN}
                    value={appVersion}
                    onChange={(e) => setAppVersion(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                  />
                </div>

                <div className="md:col-span-2 flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appEnabled}
                      onChange={(e) => setAppEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-[#0067C0]"
                    />
                    <span>Extensão Ativa</span>
                  </label>
                </div>

                <div className="md:col-span-12">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Descrição da Aplicação
                  </label>
                  <input
                    type="text"
                    maxLength={MAX_EXT_DESC_LEN}
                    value={appDescription}
                    onChange={(e) => setAppDescription(e.target.value)}
                    placeholder="O que esta extensão faz no sistema..."
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                  />
                </div>
              </div>

              {appError && (
                <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800">
                  {appError}
                </div>
              )}

              <textarea
                value={appCode}
                onChange={(e) => setAppCode(e.target.value)}
                spellCheck={false}
                placeholder="Código-fonte editável da extensão..."
                className="flex-1 w-full p-5 font-mono text-xs leading-relaxed text-slate-900 bg-white resize-none focus:outline-none"
              />
            </form>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="h-7 bg-[#F3F5F8] border-t border-slate-200 px-4 flex items-center justify-between text-[11px] text-slate-600 shrink-0 tabular-nums">
        <span>
          {viewState.kind === 'folder'
            ? `${visibleFolders.length + visibleExtensions.length} itens em ${viewState.path}`
            : `Editando arquivo de aplicação editável`}
        </span>
        <span className="hidden sm:inline text-slate-500">
          Sistema / Extensões · {extensions.length} extensões cadastradas
        </span>
      </div>

      {/* Subfolder Modal */}
      {newFolderModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateSubfolder}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
              Nova Subpasta em Extensões
            </h2>
            <input
              type="text"
              autoFocus
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Ex: Personalizadas"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer"
              >
                Criar Subpasta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Extension Modal */}
      {confirmDeleteExt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
              Excluir extensão?
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              Deseja excluir o arquivo de aplicação{' '}
              <span className="font-mono font-semibold">{confirmDeleteExt.name}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteExt(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDeleteExt;
                  setConfirmDeleteExt(null);
                  await deleteSystemExtension(target.id);
                  await refreshExtensions();
                }}
                className="px-4 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
