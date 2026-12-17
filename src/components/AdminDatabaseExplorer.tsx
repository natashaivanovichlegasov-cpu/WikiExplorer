import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  LayoutGrid,
  List,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteJsonDocument,
  listCollectionJsonDocs,
  saveJsonDocument,
  type FirestoreJsonDoc,
} from '../lib/adminService';
import type { FolderViewMode } from '../types/wiki';

const ROOT_COLLECTIONS = [
  'admins',
  'articles',
  'extensions',
  'folders',
  'userPages',
  'users',
] as const;

type DbLocation =
  | { kind: 'root' }
  | { kind: 'collection'; path: string }
  | { kind: 'doc'; collectionPath: string; docId: string; isNew?: boolean };

function formatBytes(bytes: number): string {
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDateMs(ms: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

function getTemplateForCollection(colPath: string): string {
  if (colPath === 'extensions') {
    return JSON.stringify(
      {
        name: 'nova-extensao.app.ts',
        folderPath: 'Sistema/Extensões/Extensões',
        description: 'Descrição da aplicação editável',
        language: 'typescript',
        code: '// Código da extensão\nexport const enabled = true;\n',
        enabled: true,
        version: '1.0.0',
        updatedBy: 'Administrador',
      },
      null,
      2
    );
  }
  if (colPath === 'folders') {
    return JSON.stringify(
      {
        ownerId: 'UID_DO_USUARIO',
        name: 'Nova Pasta',
        parentId: 'root',
      },
      null,
      2
    );
  }
  return JSON.stringify(
    {
      titulo: 'Novo documento',
    },
    null,
    2
  );
}

export function AdminDatabaseExplorer() {
  const [history, setHistory] = useState<DbLocation[]>([{ kind: 'root' }]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [docsByCollection, setDocsByCollection] = useState<Record<string, FirestoreJsonDoc[]>>({});
  const [loadingCol, setLoadingCol] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<FolderViewMode>('details');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [treeExpanded, setTreeExpanded] = useState<Set<string>>(() => new Set(['root']));

  // Text file JSON editor state
  const [editingJson, setEditingJson] = useState(false);
  const [draftDocId, setDraftDocId] = useState('');
  const [draftJsonText, setDraftJsonText] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<{
    collectionPath: string;
    docId: string;
  } | null>(null);

  const currentLoc = history[historyIdx] || { kind: 'root' };

  const navigate = useCallback(
    (loc: DbLocation) => {
      setDocError(null);
      setEditingJson(false);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const next = [...sliced, loc];
        setHistoryIdx(next.length - 1);
        return next;
      });
    },
    [historyIdx]
  );

  const fetchCollection = useCallback(async (colPath: string) => {
    setLoadingCol(colPath);
    try {
      const items = await listCollectionJsonDocs(colPath);
      setDocsByCollection((prev) => ({ ...prev, [colPath]: items }));
    } finally {
      setLoadingCol(null);
    }
  }, []);

  useEffect(() => {
    if (currentLoc.kind === 'collection') {
      void fetchCollection(currentLoc.path);
    } else if (currentLoc.kind === 'doc' && !currentLoc.isNew) {
      if (!docsByCollection[currentLoc.collectionPath]) {
        void fetchCollection(currentLoc.collectionPath);
      }
    }
  }, [currentLoc, docsByCollection, fetchCollection]);

  const openCollection = (path: string) => {
    setSearchQuery('');
    navigate({ kind: 'collection', path });
  };

  const openJsonFile = (collectionPath: string, docItem: FirestoreJsonDoc) => {
    setDraftDocId(docItem.id);
    setDraftJsonText(JSON.stringify(docItem.data, null, 2));
    setEditingJson(false);
    setDocError(null);
    navigate({ kind: 'doc', collectionPath, docId: docItem.id });
  };

  const openNewJsonFile = (collectionPath: string) => {
    setDraftDocId(`doc_${Date.now().toString(36)}`);
    setDraftJsonText(getTemplateForCollection(collectionPath));
    setEditingJson(true);
    setDocError(null);
    navigate({ kind: 'doc', collectionPath, docId: 'novo', isNew: true });
  };

  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx < history.length - 1;
  const canGoUp = currentLoc.kind !== 'root';

  const handleUp = () => {
    if (currentLoc.kind === 'doc') {
      openCollection(currentLoc.collectionPath);
      return;
    }
    if (currentLoc.kind === 'collection') {
      const parts = currentLoc.path.split('/');
      if (parts.length > 1) {
        openCollection(parts[0]);
      } else {
        navigate({ kind: 'root' });
      }
    }
  };

  const breadcrumbs = useMemo(() => {
    const items: { label: string; loc: DbLocation }[] = [
      { label: 'Firebase Firestore', loc: { kind: 'root' } },
    ];
    if (currentLoc.kind === 'collection') {
      const parts = currentLoc.path.split('/');
      if (parts.length === 1) {
        items.push({ label: parts[0], loc: currentLoc });
      } else if (parts.length === 3) {
        items.push({ label: parts[0], loc: { kind: 'collection', path: parts[0] } });
        items.push({ label: `${parts[1]} (${parts[2]})`, loc: currentLoc });
      }
    } else if (currentLoc.kind === 'doc') {
      const parts = currentLoc.collectionPath.split('/');
      if (parts.length === 1) {
        items.push({ label: parts[0], loc: { kind: 'collection', path: parts[0] } });
      } else if (parts.length === 3) {
        items.push({ label: parts[0], loc: { kind: 'collection', path: parts[0] } });
        items.push({
          label: `${parts[1]} (${parts[2]})`,
          loc: { kind: 'collection', path: currentLoc.collectionPath },
        });
      }
      items.push({
        label: currentLoc.isNew ? 'novo-arquivo.json' : `${currentLoc.docId}.json`,
        loc: currentLoc,
      });
    }
    return items;
  }, [currentLoc]);

  const activeCollectionDocs = useMemo(() => {
    if (currentLoc.kind !== 'collection') return [];
    const list = docsByCollection[currentLoc.path] || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.id.toLowerCase().includes(q) ||
        JSON.stringify(d.data).toLowerCase().includes(q)
    );
  }, [currentLoc, docsByCollection, searchQuery]);

  const activeRootFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [...ROOT_COLLECTIONS];
    return ROOT_COLLECTIONS.filter((c) => c.toLowerCase().includes(q));
  }, [searchQuery]);

  const activeDocRecord = useMemo(() => {
    if (currentLoc.kind !== 'doc' || currentLoc.isNew) return null;
    const list = docsByCollection[currentLoc.collectionPath] || [];
    return list.find((d) => d.id === currentLoc.docId) || null;
  }, [currentLoc, docsByCollection]);

  const handleSaveJsonDoc = async () => {
    if (currentLoc.kind !== 'doc') return;
    setSavingDoc(true);
    setDocError(null);
    try {
      await saveJsonDocument(
        currentLoc.collectionPath,
        draftDocId,
        draftJsonText,
        Boolean(currentLoc.isNew)
      );
      await fetchCollection(currentLoc.collectionPath);
      setEditingJson(false);
      if (currentLoc.isNew) {
        navigate({
          kind: 'doc',
          collectionPath: currentLoc.collectionPath,
          docId: draftDocId.trim(),
        });
      }
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Erro ao gravar JSON no Firebase.');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!confirmDeleteDoc) return;
    await deleteJsonDocument(confirmDeleteDoc.collectionPath, confirmDeleteDoc.docId);
    const colPath = confirmDeleteDoc.collectionPath;
    setConfirmDeleteDoc(null);
    await fetchCollection(colPath);
    openCollection(colPath);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(draftJsonText);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Explorer Toolbar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="px-3 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2 border-b border-slate-100">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => canGoBack && setHistoryIdx((i) => i - 1)}
              disabled={!canGoBack}
              title="Voltar"
              className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => canGoForward && setHistoryIdx((i) => i + 1)}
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
            aria-label="Endereço do banco Firebase"
            className="flex-1 min-w-[220px] flex items-center gap-1 px-3 py-1.5 bg-[#F8FAFC] border border-slate-200 rounded text-xs overflow-x-auto"
          >
            <Database className="w-3.5 h-3.5 text-[#0067C0] shrink-0 mr-1" />
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={`${crumb.label}-${idx}`} className="flex items-center gap-1 shrink-0">
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  <button
                    type="button"
                    onClick={() => navigate(crumb.loc)}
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
          </nav>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar coleções ou JSON..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded focus:outline-none focus:border-[#0067C0] focus:bg-white"
            />
          </div>
        </div>

        <div className="px-3 py-1.5 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {currentLoc.kind === 'collection' && (
              <>
                <button
                  type="button"
                  onClick={() => openNewJsonFile(currentLoc.path)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer whitespace-nowrap"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                  <span>Novo Arquivo (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void fetchCollection(currentLoc.path)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingCol === currentLoc.path ? 'animate-spin' : ''}`}
                  />
                  <span>Atualizar</span>
                </button>
              </>
            )}
            {currentLoc.kind === 'root' && (
              <span className="text-xs text-slate-600 px-1">
                Gerenciamento do Banco de Dados Firebase · Coleções como pastas e documentos JSON como arquivos de texto
              </span>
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

      {/* Main Split: Tree + Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Internal OS Tree Pane */}
        <aside className="hidden md:flex w-60 shrink-0 bg-[#F3F5F8] border-r border-slate-200 flex-col select-none overflow-y-auto px-1.5 py-2">
          <button
            type="button"
            onClick={() => navigate({ kind: 'root' })}
            className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded-[3px] border text-[13px] font-medium transition-colors cursor-pointer ${
              currentLoc.kind === 'root'
                ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98]'
                : 'border-transparent text-slate-800 hover:bg-[#E8EEF5] hover:border-slate-300/60'
            }`}
          >
            <span
              onClick={(e) => {
                e.stopPropagation();
                setTreeExpanded((prev) => {
                  const next = new Set(prev);
                  if (next.has('root')) next.delete('root');
                  else next.add('root');
                  return next;
                });
              }}
              className="w-4 h-4 flex items-center justify-center rounded-[2px] hover:bg-slate-300/60 text-slate-500 shrink-0"
            >
              {treeExpanded.has('root') ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </span>
            <Database className="w-4 h-4 text-[#0067C0] shrink-0" />
            <span className="truncate">Firebase Firestore</span>
          </button>

          {treeExpanded.has('root') && (
            <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
              {ROOT_COLLECTIONS.map((col) => {
                const isSelected =
                  (currentLoc.kind === 'collection' && currentLoc.path === col) ||
                  (currentLoc.kind === 'doc' && currentLoc.collectionPath === col);
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => openCollection(col)}
                    className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded-[3px] border text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98] font-medium'
                        : 'border-transparent text-slate-700 hover:bg-[#E8EEF5] hover:border-slate-300/60'
                    }`}
                  >
                    {isSelected ? (
                      <FolderOpen className="w-4 h-4 text-[#D99B26] shrink-0" />
                    ) : (
                      <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                    )}
                    <span className="truncate font-mono">{col}</span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Explorer Viewport */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-white">
          {currentLoc.kind === 'root' && (
            <div className="flex-1 overflow-auto">
              {viewMode === 'tiles' ? (
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeRootFolders.map((col) => (
                    <div
                      key={col}
                      onClick={() => setSelectedKey(col)}
                      onDoubleClick={() => openCollection(col)}
                      className={`p-4 rounded border flex items-center gap-3 cursor-pointer transition-colors ${
                        selectedKey === col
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
                            openCollection(col);
                          }}
                          className="font-mono text-sm font-semibold text-slate-900 hover:text-[#0067C0] cursor-pointer block truncate"
                        >
                          {col}
                        </button>
                        <p className="text-xs text-slate-500">Pasta de coleção</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2 pl-4 pr-3 font-medium">Nome</th>
                      <th className="py-2 px-3 font-medium">Tipo</th>
                      <th className="py-2 px-3 font-medium text-right pr-4">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {activeRootFolders.map((col) => (
                      <tr
                        key={col}
                        onClick={() => setSelectedKey(col)}
                        onDoubleClick={() => openCollection(col)}
                        className={`h-10 cursor-pointer ${
                          selectedKey === col ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-3">
                          <div className="flex items-center gap-2.5">
                            <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollection(col);
                              }}
                              className="font-mono font-medium text-slate-900 hover:text-[#0067C0] cursor-pointer"
                            >
                              {col}
                            </button>
                          </div>
                        </td>
                        <td className="py-1.5 px-3 text-xs text-slate-500">Pasta de coleção</td>
                        <td className="py-1.5 px-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCollection(col);
                            }}
                            className="text-xs text-[#0067C0] hover:underline cursor-pointer"
                          >
                            Abrir pasta
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {currentLoc.kind === 'collection' && (
            <div className="flex-1 overflow-auto">
              {loadingCol === currentLoc.path && !docsByCollection[currentLoc.path] ? (
                <div className="p-6 text-xs text-slate-500">Carregando arquivos JSON da coleção...</div>
              ) : activeCollectionDocs.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-medium text-slate-700 mb-1">
                    Nenhum arquivo JSON nesta coleção
                  </p>
                  <p className="text-xs text-slate-500 mb-4">
                    Você pode criar um novo documento JSON clicando em "Novo Arquivo (.json)".
                  </p>
                </div>
              ) : viewMode === 'tiles' ? (
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeCollectionDocs.map((docItem) => (
                    <div key={docItem.id} className="space-y-2">
                      <div
                        onClick={() => setSelectedKey(docItem.id)}
                        onDoubleClick={() => openJsonFile(currentLoc.path, docItem)}
                        className={`p-3.5 rounded border flex items-start gap-3 cursor-pointer ${
                          selectedKey === docItem.id
                            ? 'bg-[#E5F1FB] border-[#99C7EC]'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <FileText className="w-7 h-7 text-slate-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openJsonFile(currentLoc.path, docItem);
                            }}
                            className="font-mono text-xs font-semibold text-slate-900 hover:text-[#0067C0] truncate block w-full text-left cursor-pointer"
                          >
                            {docItem.id}.json
                          </button>
                          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Arquivo de texto (JSON) · {formatBytes(docItem.sizeBytes)}
                          </p>
                          {currentLoc.path === 'articles' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollection(`articles/${docItem.id}/revisions`);
                              }}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#0067C0] hover:underline cursor-pointer"
                            >
                              <Folder className="w-3 h-3 text-[#D99B26]" />
                              <span>Abrir subpasta revisions</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2 pl-4 pr-3 font-medium">Nome</th>
                      <th className="py-2 px-3 font-medium hidden md:table-cell">Modificado em</th>
                      <th className="py-2 px-3 font-medium">Tipo</th>
                      <th className="py-2 px-3 font-medium text-right hidden sm:table-cell">
                        Tamanho
                      </th>
                      <th className="py-2 pl-2 pr-4 font-medium text-right w-32">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {currentLoc.path === 'articles' &&
                      activeCollectionDocs.map((docItem) => (
                        <tr
                          key={`rev-${docItem.id}`}
                          onClick={() => setSelectedKey(`rev-${docItem.id}`)}
                          onDoubleClick={() => openCollection(`articles/${docItem.id}/revisions`)}
                          className={`h-10 cursor-pointer ${
                            selectedKey === `rev-${docItem.id}` ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-1.5 pl-4 pr-3 max-w-[260px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openCollection(`articles/${docItem.id}/revisions`);
                                }}
                                className="font-mono text-xs font-medium text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                              >
                                {docItem.id}/revisions
                              </button>
                            </div>
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-400 font-mono tabular-nums hidden md:table-cell">
                            —
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                            Pasta de subcoleção
                          </td>
                          <td className="py-1.5 px-3 text-xs text-slate-400 text-right hidden sm:table-cell">
                            —
                          </td>
                          <td className="py-1.5 pl-2 pr-4 text-right text-xs">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollection(`articles/${docItem.id}/revisions`);
                              }}
                              className="text-[#0067C0] hover:underline cursor-pointer"
                            >
                              Abrir
                            </button>
                          </td>
                        </tr>
                      ))}

                    {activeCollectionDocs.map((docItem) => (
                      <tr
                        key={docItem.id}
                        onClick={() => setSelectedKey(docItem.id)}
                        onDoubleClick={() => openJsonFile(currentLoc.path, docItem)}
                        className={`h-10 cursor-pointer ${
                          selectedKey === docItem.id ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-3 max-w-[280px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openJsonFile(currentLoc.path, docItem);
                              }}
                              className="font-mono text-xs font-medium text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                            >
                              {docItem.id}.json
                            </button>
                          </div>
                        </td>
                        <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap hidden md:table-cell">
                          {formatDateMs(docItem.updatedAtMs)}
                        </td>
                        <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                          Arquivo de texto (JSON)
                        </td>
                        <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums text-right whitespace-nowrap hidden sm:table-cell">
                          {formatBytes(docItem.sizeBytes)}
                        </td>
                        <td className="py-1.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openJsonFile(currentLoc.path, docItem);
                              }}
                              title="Abrir arquivo texto JSON"
                              className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteDoc({
                                  collectionPath: currentLoc.path,
                                  docId: docItem.id,
                                });
                              }}
                              title="Excluir documento"
                              className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {currentLoc.kind === 'doc' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {currentLoc.isNew ? `${draftDocId || 'novo'}.json` : `${currentLoc.docId}.json`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Arquivo de texto (JSON) · Coleção: <span className="font-mono">{currentLoc.collectionPath}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedJson ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  {!editingJson ? (
                    <button
                      type="button"
                      onClick={() => setEditingJson(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar Texto JSON</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (currentLoc.isNew) {
                            openCollection(currentLoc.collectionPath);
                          } else if (activeDocRecord) {
                            setDraftJsonText(JSON.stringify(activeDocRecord.data, null, 2));
                            setEditingJson(false);
                            setDocError(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancelar</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveJsonDoc}
                        disabled={savingDoc}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingDoc ? 'Gravando...' : 'Salvar no Firebase'}</span>
                      </button>
                    </>
                  )}

                  {!currentLoc.isNew && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteDoc({
                          collectionPath: currentLoc.collectionPath,
                          docId: currentLoc.docId,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  )}
                </div>
              </div>

              {currentLoc.isNew && (
                <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex items-center gap-3">
                  <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                    ID do Documento:
                  </label>
                  <input
                    type="text"
                    value={draftDocId}
                    onChange={(e) => setDraftDocId(e.target.value)}
                    className="w-72 px-3 py-1 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                  />
                </div>
              )}

              {docError && (
                <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800">
                  {docError}
                </div>
              )}

              <div className="flex-1 min-h-0 flex flex-col">
                {editingJson ? (
                  <textarea
                    value={draftJsonText}
                    onChange={(e) => setDraftJsonText(e.target.value)}
                    spellCheck={false}
                    className="flex-1 w-full p-5 font-mono text-xs leading-relaxed text-slate-900 bg-white resize-none focus:outline-none"
                  />
                ) : (
                  <pre className="flex-1 overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-800 bg-white">
                    <code>{draftJsonText}</code>
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="h-7 bg-[#F3F5F8] border-t border-slate-200 px-4 flex items-center justify-between text-[11px] text-slate-600 shrink-0 tabular-nums">
        <span>
          {currentLoc.kind === 'root'
            ? `${activeRootFolders.length} pastas de coleção`
            : currentLoc.kind === 'collection'
            ? `${activeCollectionDocs.length} arquivos de texto JSON em ${currentLoc.path}`
            : `Arquivo de texto JSON · ${draftJsonText.length} caracteres`}
        </span>
        <span className="hidden sm:inline text-slate-500">Administração · Banco de Dados Firebase</span>
      </div>

      {/* Delete confirmation modal */}
      {confirmDeleteDoc && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
              Excluir arquivo JSON?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              Deseja excluir permanentemente o documento{' '}
              <span className="font-mono font-semibold">{confirmDeleteDoc.docId}.json</span> da
              coleção <span className="font-mono">{confirmDeleteDoc.collectionPath}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteDoc}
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
