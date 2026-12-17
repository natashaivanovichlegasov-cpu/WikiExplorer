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
  HardDrive,
  MessageSquare,
  Pencil,
  ScanSearch,
  Shield,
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

const EXPLORER_ROW_BASE =
  'w-full flex items-center gap-1.5 px-1.5 py-1 rounded-[3px] border text-left text-[13px] transition-colors cursor-pointer';
const EXPLORER_ROW_ACTIVE =
  'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98] font-medium';
const EXPLORER_ROW_IDLE =
  'border-transparent text-slate-700 hover:bg-[#E8EEF5] hover:border-slate-300/60 hover:text-slate-900';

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
  const [userPagesOpen, setUserPagesOpen] = useState(true);
  const [adminOpen, setAdminOpen] = useState(true);

  const pinnedArticles = articles.filter((a) => a.isPinned);

  const getChildFolders = (parentId: string) =>
    folders.filter((f) => f.parentId === parentId);

  const getFolderArticles = (folderId: string) =>
    articles.filter((a) => a.folderId === folderId);

  const renderFolderBranch = (folder: WikiFolder) => {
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
          className={`group flex items-center gap-1 px-1 py-0.5 rounded-[3px] border text-[13px] transition-colors ${
            isSelectedFolder
              ? EXPLORER_ROW_ACTIVE
              : 'border-transparent text-slate-700 hover:bg-[#E8EEF5] hover:border-slate-300/60'
          }`}
        >
          <button
            type="button"
            onClick={() => onToggleExpand(folder.id)}
            aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            className="w-4 h-4 flex items-center justify-center rounded-[2px] hover:bg-slate-300/60 text-slate-500 shrink-0 cursor-pointer"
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
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
          >
            {isExpanded ? (
              <FolderOpen className="w-4 h-4 text-[#D99B26] shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
            )}
            <span className="truncate text-[13px]">{folder.name}</span>
          </button>

          <span className="text-[11px] text-slate-400 tabular-nums shrink-0 pr-1 group-hover:hidden">
            {childFolders.length + childArticles.length}
          </span>

          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onCreateArticle(folder.id)}
              title="Novo artigo nesta pasta"
              className="p-0.5 rounded-[2px] hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onCreateFolder(folder.id)}
              title="Nova subpasta"
              className="p-0.5 rounded-[2px] hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRenameFolder(folder)}
              title="Renomear pasta"
              className="p-0.5 rounded-[2px] hover:bg-slate-300/70 text-slate-600 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteFolder(folder)}
              title="Excluir pasta"
              className="p-0.5 rounded-[2px] hover:bg-red-100 text-red-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isExpanded && hasChildren && (
          <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
            {childFolders.map((cf) => renderFolderBranch(cf))}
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
                  className={`${EXPLORER_ROW_BASE} pl-5 ${
                    isSelectedArticle ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">{art.title}</span>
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
  const isUserSectionActive =
    activeSection === 'user-personal' ||
    activeSection === 'user-talk' ||
    activeSection === 'user-directory';
  const isAdminSectionActive =
    activeSection === 'admin-db' ||
    activeSection === 'admin-extensions' ||
    activeSection === 'admin-users' ||
    activeSection === 'admin-sockpuppets';

  return (
    <aside
      aria-label="Árvore de pastas da Wiki"
      className="h-full bg-[#F3F5F8] border-r border-slate-200 flex flex-col select-none"
    >
      <div className="px-3 py-2 border-b border-slate-200 bg-[#F3F5F8] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 font-display">
          Explorador de Pastas
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onCreateFolder('root')}
            title="Nova pasta na raiz"
            className="p-1.5 rounded-[3px] border border-transparent hover:bg-[#E8EEF5] hover:border-slate-300/60 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onCreateArticle('root')}
            title="Novo artigo na raiz"
            className="p-1.5 rounded-[3px] border border-transparent hover:bg-[#E8EEF5] hover:border-slate-300/60 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-1.5 py-2 space-y-1">
        {/* Acesso Rápido */}
        <div>
          <button
            type="button"
            onClick={() => setQuickAccessOpen((prev) => !prev)}
            className={`${EXPLORER_ROW_BASE} px-1 ${EXPLORER_ROW_IDLE} font-medium text-slate-800`}
          >
            {quickAccessOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <Star className="w-4 h-4 text-[#D99B26] shrink-0" />
            <span className="truncate">Acesso Rápido</span>
          </button>
          {quickAccessOpen && (
            <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
              <button
                type="button"
                onClick={onRandomArticle}
                disabled={articles.length === 0}
                className={`${EXPLORER_ROW_BASE} ${EXPLORER_ROW_IDLE} disabled:opacity-45 disabled:cursor-default`}
              >
                <Shuffle className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Artigo Aleatório</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSection('recent-changes')}
                className={`${EXPLORER_ROW_BASE} ${
                  activeSection === 'recent-changes' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Mudanças Recentes</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectSection('categories')}
                className={`${EXPLORER_ROW_BASE} ${
                  activeSection === 'categories' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Categorias</span>
              </button>
              {pinnedArticles.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-slate-400">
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
                      className={`${EXPLORER_ROW_BASE} ${
                        isActive ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                      <span className="truncate">{art.title}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Wiki Raiz */}
        <div>
          <div
            className={`flex items-center gap-1 px-1 py-0.5 rounded-[3px] border text-[13px] transition-colors ${
              isRootSelected
                ? EXPLORER_ROW_ACTIVE
                : 'border-transparent text-slate-800 hover:bg-[#E8EEF5] hover:border-slate-300/60'
            }`}
          >
            <button
              type="button"
              onClick={() => setRootOpen((prev) => !prev)}
              aria-label={rootOpen ? 'Recolher Wiki' : 'Expandir Wiki'}
              className="w-4 h-4 flex items-center justify-center rounded-[2px] hover:bg-slate-300/60 text-slate-500 shrink-0 cursor-pointer"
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
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5 cursor-pointer"
            >
              <HardDrive className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate font-medium">Wiki (Raiz)</span>
            </button>
            <span className="text-[11px] text-slate-400 tabular-nums shrink-0 pr-1">
              {rootFolders.length + rootArticles.length}
            </span>
          </div>

          {rootOpen && (
            <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
              {rootFolders.map((folder) => renderFolderBranch(folder))}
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
                    className={`${EXPLORER_ROW_BASE} pl-5 ${
                      isSelectedArticle ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                    <span className="truncate">{art.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Páginas do Usuário (Acessível pelo WikiExplorer para todo usuário) */}
        <div>
          <button
            type="button"
            onClick={() => setUserPagesOpen((prev) => !prev)}
            className={`${EXPLORER_ROW_BASE} px-1 ${
              !userPagesOpen && isUserSectionActive
                ? EXPLORER_ROW_ACTIVE
                : `${EXPLORER_ROW_IDLE} font-medium text-slate-800`
            }`}
          >
            {userPagesOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            {userPagesOpen ? (
              <FolderOpen className="w-4 h-4 text-[#D99B26] shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
            )}
            <span className="truncate">Páginas do Usuário</span>
            <span className="ml-auto text-[11px] text-slate-400 tabular-nums shrink-0 pr-1">
              3
            </span>
          </button>

          {userPagesOpen && (
            <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
              <button
                type="button"
                onClick={() => onSelectSection('user-personal')}
                className={`${EXPLORER_ROW_BASE} ${
                  activeSection === 'user-personal' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                }`}
              >
                <UserIcon className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Minha Página Pessoal</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('user-talk')}
                className={`${EXPLORER_ROW_BASE} ${
                  activeSection === 'user-talk' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Minha Discussão</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('user-directory')}
                className={`${EXPLORER_ROW_BASE} ${
                  activeSection === 'user-directory' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                }`}
              >
                <BookUser className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                <span className="truncate">Páginas da Comunidade</span>
              </button>
            </div>
          )}
        </div>

        {/* Administração (Visível SOMENTE quando o usuário for Administrador) */}
        {isAdmin && (
          <div>
            <button
              type="button"
              onClick={() => setAdminOpen((prev) => !prev)}
              className={`${EXPLORER_ROW_BASE} px-1 ${
                !adminOpen && isAdminSectionActive
                  ? EXPLORER_ROW_ACTIVE
                  : `${EXPLORER_ROW_IDLE} font-medium text-slate-800`
              }`}
            >
              {adminOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <Shield className="w-4 h-4 text-[#0067C0] shrink-0" />
              <span className="truncate">Administração</span>
              <span className="ml-auto text-[11px] text-slate-400 tabular-nums shrink-0 pr-1">
                4
              </span>
            </button>

            {adminOpen && (
              <div className="ml-[11px] pl-2 border-l border-slate-300/80 mt-0.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => onSelectSection('admin-db')}
                  className={`${EXPLORER_ROW_BASE} ${
                    activeSection === 'admin-db' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                  }`}
                >
                  <Database className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">Banco de Dados Firebase</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSection('admin-extensions')}
                  className={`${EXPLORER_ROW_BASE} ${
                    activeSection === 'admin-extensions' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">Sistema / Extensões</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSection('admin-users')}
                  className={`${EXPLORER_ROW_BASE} ${
                    activeSection === 'admin-users' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">Gerenciamento de Usuários</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSection('admin-sockpuppets')}
                  className={`${EXPLORER_ROW_BASE} ${
                    activeSection === 'admin-sockpuppets' ? EXPLORER_ROW_ACTIVE : EXPLORER_ROW_IDLE
                  }`}
                >
                  <ScanSearch className="w-3.5 h-3.5 text-[#0067C0] shrink-0" />
                  <span className="truncate">Verificação de Fantoches</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

