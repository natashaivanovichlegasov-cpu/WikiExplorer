import { useState } from 'react';
import {
  BookUser,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  FileCode2,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Home,
  MessageSquare,
  Pencil,
  Shuffle,
  Star,
  Tag,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type {
  ExplorerLocation,
  WikiArticle,
  WikiFolder,
  WorkspaceSection,
} from '../types/wiki';

interface ExplorerSidebarProps {
  folders: WikiFolder[];
  articles: WikiArticle[];
  location: ExplorerLocation;
  activeSection: WorkspaceSection;
  isAdmin: boolean;
  expandedIds: Set<string>;
  onSelectSection: (section: WorkspaceSection) => void;
  onToggleExpand: (folderId: string) => void;
  onSelectFolder: (folderId: string) => void;
  onSelectArticle: (articleId: string) => void;
  onRandomArticle: () => void;
  onCreateFolder: (parentId: string) => void;
  onCreateArticle: (folderId: string) => void;
  onRenameFolder: (folder: WikiFolder) => void;
  onDeleteFolder: (folder: WikiFolder) => void;
}

export function ExplorerSidebar({
  folders,
  articles,
  location,
  activeSection,
  isAdmin,
  expandedIds,
  onSelectSection,
  onToggleExpand,
  onSelectFolder,
  onSelectArticle,
  onRandomArticle,
  onCreateFolder,
  onCreateArticle,
  onRenameFolder,
  onDeleteFolder,
}: ExplorerSidebarProps) {
  const [quickAccessOpen, setQuickAccessOpen] = useState(true);
  const [rootOpen, setRootOpen] = useState(true);

  const pinnedArticles = articles.filter((a) => a.isPinned);

  const getChildFolders = (parentId: string) =>
    folders.filter((f) => f.parentId === parentId);

  const getFolderArticles = (folderId: string) =>
    articles.filter((a) => a.folderId === folderId);

  const renderFolderBranch = (folder: WikiFolder, depth: number) => {
    const childFolders = getChildFolders(folder.id);
    const childArticles = getFolderArticles(folder.id);
    const hasChildren = childFolders.length > 0 || childArticles.length > 0;
    const isExpanded = expandedIds.has(folder.id);
    const isSelectedFolder =
      activeSection === 'wiki' &&
      location.kind === 'folder' &&
      location.folderId === folder.id;

    return (
      <div key={folder.id}>
        <div
          className={`group flex items-center gap-1 pr-2 py-1 rounded text-sm transition-colors ${
            isSelectedFolder
              ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
              : 'text-slate-700 hover:bg-slate-200/70'
          }`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <button
            type="button"
            onClick={() => onToggleExpand(folder.id)}
            aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-300/60 text-slate-500 shrink-0 cursor-pointer"
          >
            {hasChildren ? (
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
            onClick={() => onSelectFolder(folder.id)}
            className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 cursor-pointer"
          >
            {isExpanded ? (
              <FolderOpen className="w-4 h-4 text-[#D99B26] shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
            )}
            <span className="truncate text-[13px]">{folder.name}</span>
          </button>

          <span className="text-[11px] text-slate-400 tabular-nums shrink-0 group-hover:hidden">
            {childFolders.length + childArticles.length}
          </span>

          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onCreateArticle(folder.id)}
              title="Novo artigo nesta pasta"
              className="p-1 rounded hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onCreateFolder(folder.id)}
              title="Nova subpasta"
              className="p-1 rounded hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRenameFolder(folder)}
              title="Renomear pasta"
              className="p-1 rounded hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteFolder(folder)}
              title="Excluir pasta"
              className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isExpanded && (
          <div>
            {childFolders.map((cf) => renderFolderBranch(cf, depth + 1))}
            {childArticles.map((art) => {
              const isSelectedArticle =
                activeSection === 'wiki' &&
                location.kind === 'article' &&
                location.articleId === art.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onSelectArticle(art.id)}
                  className={`w-full flex items-center gap-2 pr-2 py-1 rounded text-left transition-colors cursor-pointer ${
                    isSelectedArticle
                      ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                  style={{ paddingLeft: `${28 + (depth + 1) * 14}px` }}
                >
                  <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate text-[13px]">{art.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const rootFolders = getChildFolders('root');
  const rootArticles = getFolderArticles('root');
  const isRootSelected =
    activeSection === 'wiki' && location.kind === 'folder' && location.folderId === 'root';

  return (
    <aside
      aria-label="Árvore de pastas da Wiki"
      className="h-full bg-[#F3F5F8] border-r border-slate-200 flex flex-col select-none"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 font-display">Navegação</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onCreateFolder('root')}
            title="Nova pasta na raiz"
            className="p-1.5 rounded hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onCreateArticle('root')}
            title="Novo artigo na raiz"
            className="p-1.5 rounded hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <FilePlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {/* Acesso Rápido */}
        <div>
          <button
            type="button"
            onClick={() => setQuickAccessOpen((prev) => !prev)}
            className="w-full flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {quickAccessOpen ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            )}
            <Star className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">Acesso Rápido</span>
          </button>
          {quickAccessOpen && (
            <div className="mt-1 space-y-0.5 pl-4">
              <button
                type="button"
                onClick={onRandomArticle}
                disabled={articles.length === 0}
                className="w-full flex items-center gap-2 px-2 py-1 rounded text-left transition-colors cursor-pointer text-slate-700 hover:bg-slate-200/70 disabled:opacity-45 disabled:cursor-default"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate text-[13px]">Artigo Aleatório</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSection('recent-changes')}
                className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                  activeSection === 'recent-changes'
                    ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate text-[13px]">Mudanças Recentes</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSection('categories')}
                className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                  activeSection === 'categories'
                    ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate text-[13px]">Categorias</span>
              </button>
              {pinnedArticles.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-400">
                  Fixe artigos para acesso direto.
                </p>
              ) : (
                pinnedArticles.map((art) => {
                  const isActive =
                    activeSection === 'wiki' &&
                    location.kind === 'article' &&
                    location.articleId === art.id;
                  return (
                    <button
                      key={`pin-${art.id}`}
                      type="button"
                      onClick={() => onSelectArticle(art.id)}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                          : 'text-slate-700 hover:bg-slate-200/70'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                      <span className="truncate text-[13px]">{art.title}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Wiki Raiz */}
        <div className="border-t border-slate-200/80 pt-2">
          <div
            className={`flex items-center gap-1 pr-2 py-1 rounded transition-colors ${
              isRootSelected
                ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                : 'text-slate-800 hover:bg-slate-200/70'
            }`}
          >
            <button
              type="button"
              onClick={() => setRootOpen((prev) => !prev)}
              aria-label={rootOpen ? 'Recolher Wiki' : 'Expandir Wiki'}
              className="w-5 h-5 flex items-center justify-center rounded hover:bg-slate-300/60 text-slate-500 shrink-0 cursor-pointer ml-1"
            >
              {rootOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectFolder('root')}
              className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate text-[13px] font-medium">Wiki (Raiz)</span>
            </button>
            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
              {rootFolders.length + rootArticles.length}
            </span>
          </div>

          {rootOpen && (
            <div className="mt-0.5">
              {rootFolders.map((folder) => renderFolderBranch(folder, 1))}
              {rootArticles.map((art) => {
                const isSelectedArticle =
                  activeSection === 'wiki' &&
                  location.kind === 'article' &&
                  location.articleId === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => onSelectArticle(art.id)}
                    className={`w-full flex items-center gap-2 pr-2 py-1 rounded text-left transition-colors cursor-pointer ${
                      isSelectedArticle
                        ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                    style={{ paddingLeft: '36px' }}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                    <span className="truncate text-[13px]">{art.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Páginas do Usuário (Acessível pelo WikiExplorer para todo usuário) */}
        <div className="border-t border-slate-200 pt-3">
          <div className="px-2 pb-1.5 text-xs font-semibold text-slate-600 font-display">
            Páginas do Usuário
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onSelectSection('user-personal')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                activeSection === 'user-personal'
                  ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <UserIcon className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate">Minha Página Pessoal</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('user-talk')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                activeSection === 'user-talk'
                  ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <MessageSquare className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate">Minha Discussão</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('user-directory')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                activeSection === 'user-directory'
                  ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <BookUser className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate">Páginas da Comunidade</span>
            </button>
          </div>
        </div>

        {/* Administração (Visível SOMENTE quando o usuário for Administrador) */}
        {isAdmin && (
          <div className="border-t border-slate-200 pt-3">
            <div className="px-2 pb-1.5 text-xs font-semibold text-slate-600 font-display">
              Administração
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => onSelectSection('admin-db')}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                  activeSection === 'admin-db'
                    ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Database className="w-4 h-4 text-[#0067C0] shrink-0" />
                <span className="truncate">Banco de Dados Firebase</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('admin-extensions')}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                  activeSection === 'admin-extensions'
                    ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <FileCode2 className="w-4 h-4 text-[#0067C0] shrink-0" />
                <span className="truncate">Sistema / Extensões</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('admin-users')}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-[13px] transition-colors cursor-pointer ${
                  activeSection === 'admin-users'
                    ? 'bg-[#E5F1FB] text-[#004E98] font-medium'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Users className="w-4 h-4 text-[#0067C0] shrink-0" />
                <span className="truncate">Gerenciamento de Usuários</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
