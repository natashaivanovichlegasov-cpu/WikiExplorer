import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  FilePlus,
  FolderPlus,
  LayoutGrid,
  List,
  Search,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import type { FolderViewMode, WikiFolder } from '../types/wiki';

interface ExplorerToolbarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  breadcrumbs: { id: string; label: string; kind: 'folder' | 'article' }[];
  onSelectFolder: (folderId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  viewMode: FolderViewMode;
  onChangeViewMode: (mode: FolderViewMode) => void;
  onNewArticle: () => void;
  onNewFolder: () => void;
  onRandomArticle: () => void;
  canOpenRandom: boolean;
  showSeedButton: boolean;
  seeding: boolean;
  onSeedStarterWiki: () => void;
  activeFolderContext: WikiFolder | null;
}

export function ExplorerToolbar({
  canGoBack,
  canGoForward,
  canGoUp,
  onBack,
  onForward,
  onUp,
  breadcrumbs,
  onSelectFolder,
  searchQuery,
  onSearchChange,
  viewMode,
  onChangeViewMode,
  onNewArticle,
  onNewFolder,
  onRandomArticle,
  canOpenRandom,
  showSeedButton,
  seeding,
  onSeedStarterWiki,
}: ExplorerToolbarProps) {
  return (
    <div className="bg-white border-b border-slate-200">
      {/* Address bar row */}
      <div className="px-3 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2 border-b border-slate-100">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            title="Voltar"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            title="Avançar"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onUp}
            disabled={!canGoUp}
            title="Pasta acima"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>

        {/* Breadcrumb address bar */}
        <nav
          aria-label="Barra de endereços"
          className="flex-1 min-w-[220px] flex items-center gap-1 px-3 py-1.5 bg-[#F8FAFC] border border-slate-200 rounded text-xs overflow-x-auto"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <div key={`${crumb.kind}-${crumb.id}`} className="flex items-center gap-1 shrink-0">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                {crumb.kind === 'folder' ? (
                  <button
                    type="button"
                    onClick={() => onSelectFolder(crumb.id)}
                    className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      isLast
                        ? 'font-semibold text-slate-900'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className="px-1.5 py-0.5 font-semibold text-slate-900 whitespace-nowrap">
                    {crumb.label}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        {/* Search input */}
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Pesquisar na Wiki..."
            aria-label="Pesquisar artigos e pastas"
            className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0067C0] focus:bg-white transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Command bar row */}
      <div className="px-3 py-1.5 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNewArticle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FilePlus className="w-3.5 h-3.5" />
            <span>Novo Artigo</span>
          </button>

          <button
            type="button"
            onClick={onNewFolder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#D99B26]" />
            <span>Nova Pasta</span>
          </button>

          <button
            type="button"
            onClick={onRandomArticle}
            disabled={!canOpenRandom}
            title="Abrir um artigo aleatório da Wiki"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-default"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#0067C0]" />
            <span>Artigo Aleatório</span>
          </button>

          {showSeedButton && (
            <button
              type="button"
              onClick={onSeedStarterWiki}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0067C0] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E1EFFB] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{seeding ? 'Criando guia...' : 'Carregar Wiki de Exemplo'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded shrink-0">
          <button
            type="button"
            onClick={() => onChangeViewMode('details')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'details'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Detalhes</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('tiles')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'tiles'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Ícones</span>
          </button>
        </div>
      </div>
    </div>
  );
}
