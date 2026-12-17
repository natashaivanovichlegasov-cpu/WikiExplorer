import { memo, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Lock,
  Pencil,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import type { FolderViewMode, WikiArticle, WikiFolder } from '../types/wiki';

interface FolderViewProps {
  mode: FolderViewMode;
  folderId: string;
  searchQuery?: string;
  folders: WikiFolder[];
  articles: WikiArticle[];
  allFolders: WikiFolder[];
  selectedItemId: string | null;
  onSelectItem: (id: string) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenArticle: (articleId: string) => void;
  onCreateFolder: () => void;
  onCreateArticle: () => void;
  onRenameFolder: (folder: WikiFolder) => void;
  onMoveFolder: (folder: WikiFolder) => void;
  onDeleteFolder: (folder: WikiFolder) => void;
  onMoveArticle: (article: WikiArticle) => void;
  onDeleteArticle: (article: WikiArticle) => void;
  onTogglePinArticle: (article: WikiArticle) => void;
  isCompletelyEmpty: boolean;
  seeding: boolean;
  onSeedStarterWiki: () => void;
}

type SortKey = 'name' | 'updatedAt' | 'type' | 'size';

function formatTimestamp(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  const d = ts.toDate();
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function getMillis(ts?: Timestamp): number {
  if (!ts || typeof ts.toMillis !== 'function') return Date.now();
  return ts.toMillis();
}

export const FolderView = memo(function FolderView({
  mode,
  folderId,
  searchQuery,
  folders,
  articles,
  allFolders,
  selectedItemId,
  onSelectItem,
  onOpenFolder,
  onOpenArticle,
  onCreateFolder,
  onCreateArticle,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onMoveArticle,
  onDeleteArticle,
  onTogglePinArticle,
  isCompletelyEmpty,
  seeding,
  onSeedStarterWiki,
}: FolderViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    map.set('root', 'Wiki (Raiz)');
    for (const f of allFolders) {
      map.set(f.id, f.name);
    }
    return map;
  }, [allFolders]);

  const sortedFolders = useMemo(() => {
    const copy = [...folders];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'pt-BR');
      else if (sortKey === 'updatedAt') cmp = getMillis(a.updatedAt) - getMillis(b.updatedAt);
      else cmp = a.name.localeCompare(b.name, 'pt-BR');
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [folders, sortKey, sortAsc]);

  const sortedArticles = useMemo(() => {
    const copy = [...articles];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.title.localeCompare(b.title, 'pt-BR');
      else if (sortKey === 'updatedAt') cmp = getMillis(a.updatedAt) - getMillis(b.updatedAt);
      else if (sortKey === 'size') cmp = a.content.length - b.content.length;
      else cmp = a.title.localeCompare(b.title, 'pt-BR');
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [articles, sortKey, sortAsc]);

  const isEmpty = sortedFolders.length === 0 && sortedArticles.length === 0;

  if (isEmpty) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="max-w-md w-full text-center">
          <div className="w-12 h-12 rounded-lg bg-[#F3F5F8] border border-slate-200 flex items-center justify-center mx-auto mb-4 text-[#D99B26]">
            <Folder className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
            {searchQuery
              ? `Nenhum resultado para "${searchQuery}"`
              : isCompletelyEmpty
              ? 'Sua Wiki ainda está vazia'
              : 'Esta pasta está vazia'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            {searchQuery
              ? 'Tente buscar por outro título, palavra-chave ou tag.'
              : isCompletelyEmpty
              ? 'Crie seu primeiro artigo ou pasta, ou carregue uma Wiki inicial com exemplos de sintaxe do Wikidot.'
              : 'Crie um artigo ou subpasta aqui para organizar seus conteúdos.'}
          </p>
          {!searchQuery && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onCreateArticle}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded transition-colors cursor-pointer"
              >
                <FilePlus className="w-4 h-4" />
                <span>Novo Artigo</span>
              </button>
              <button
                type="button"
                onClick={onCreateFolder}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors cursor-pointer"
              >
                <FolderPlus className="w-4 h-4 text-[#D99B26]" />
                <span>Nova Pasta</span>
              </button>
              {isCompletelyEmpty && (
                <button
                  type="button"
                  onClick={onSeedStarterWiki}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0067C0] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E1EFFB] rounded transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{seeding ? 'Carregando...' : 'Carregar Wiki de Exemplo'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return null;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-slate-500" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-slate-500" />
    );
  };

  if (mode === 'tiles') {
    return (
      <div className="flex-1 overflow-y-auto p-6 bg-white">
        {searchQuery && (
          <p className="text-xs text-slate-500 mb-4">
            Resultados da busca para <span className="font-medium text-slate-800">"{searchQuery}"</span>
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {sortedFolders.map((folder) => {
            const isSelected = selectedItemId === folder.id;
            return (
              <div
                key={folder.id}
                onClick={() => onSelectItem(folder.id)}
                onDoubleClick={() => onOpenFolder(folder.id)}
                className={`group p-3.5 rounded border transition-colors cursor-pointer flex items-start gap-3 ${
                  isSelected
                    ? 'bg-[#E5F1FB] border-[#99C7EC]'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Folder className="w-8 h-8 text-[#D99B26] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFolder(folder.id);
                      }}
                      className="text-sm font-semibold text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                    >
                      {folder.name}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pasta de arquivos
                  </p>
                  <div className="mt-2 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRenameFolder(folder);
                      }}
                      className="text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Renomear
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFolder(folder);
                      }}
                      className="text-[11px] text-red-700 hover:underline cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {sortedArticles.map((article) => {
            const isSelected = selectedItemId === article.id;
            return (
              <div
                key={article.id}
                onClick={() => onSelectItem(article.id)}
                onDoubleClick={() => onOpenArticle(article.id)}
                className={`group p-3.5 rounded border transition-colors cursor-pointer flex items-start gap-3 ${
                  isSelected
                    ? 'bg-[#E5F1FB] border-[#99C7EC]'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-8 h-8 text-[#0067C0] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenArticle(article.id);
                    }}
                    className="text-sm font-semibold text-slate-900 hover:text-[#0067C0] truncate block w-full text-left cursor-pointer"
                  >
                    {article.title}
                  </button>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    Rev. {article.revision} · {article.authorName}
                  </p>
                  {article.tags.length > 0 && (
                    <p className="text-[11px] text-slate-400 mt-1 truncate">
                      {article.tags.join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto bg-white">
      {searchQuery && (
        <div className="px-4 py-2 border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
          Resultados da pesquisa em toda a Wiki para{' '}
          <span className="font-semibold text-slate-900">"{searchQuery}"</span>
        </div>
      )}
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs font-medium text-slate-500 select-none z-10">
          <tr>
            <th className="py-2 pl-4 pr-3 font-medium">
              <button
                type="button"
                onClick={() => handleSort('name')}
                className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Nome <SortIcon col="name" />
              </button>
            </th>
            <th className="py-2 px-3 font-medium hidden md:table-cell">
              <button
                type="button"
                onClick={() => handleSort('updatedAt')}
                className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Data de modificação <SortIcon col="updatedAt" />
              </button>
            </th>
            <th className="py-2 px-3 font-medium hidden sm:table-cell">
              {searchQuery ? 'Localização' : 'Tipo'}
            </th>
            <th className="py-2 px-3 font-medium hidden lg:table-cell">Autor / Tags</th>
            <th className="py-2 px-3 font-medium text-right hidden sm:table-cell">
              <button
                type="button"
                onClick={() => handleSort('size')}
                className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                Tamanho <SortIcon col="size" />
              </button>
            </th>
            <th className="py-2 pl-2 pr-4 font-medium text-right w-28">Ações</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {sortedFolders.map((folder) => {
            const isSelected = selectedItemId === folder.id;
            return (
              <tr
                key={folder.id}
                onClick={() => onSelectItem(folder.id)}
                onDoubleClick={() => onOpenFolder(folder.id)}
                className={`group h-10 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                }`}
              >
                <td className="py-1.5 pl-4 pr-3 max-w-[260px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFolder(folder.id);
                      }}
                      className="font-medium text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                    >
                      {folder.name}
                    </button>
                  </div>
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap hidden md:table-cell">
                  {formatTimestamp(folder.updatedAt)}
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap hidden sm:table-cell">
                  {searchQuery
                    ? folderNameById.get(folder.parentId) || 'Wiki (Raiz)'
                    : 'Pasta de arquivos'}
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-400 hidden lg:table-cell">—</td>
                <td className="py-1.5 px-3 text-xs text-slate-400 text-right tabular-nums hidden sm:table-cell">
                  —
                </td>
                <td className="py-1.5 pl-2 pr-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1 opacity-75 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRenameFolder(folder);
                      }}
                      title="Renomear pasta"
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveFolder(folder);
                      }}
                      title="Mover pasta"
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFolder(folder);
                      }}
                      title="Excluir pasta"
                      className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}

          {sortedArticles.map((article) => {
            const isSelected = selectedItemId === article.id;
            const charLen = article.content.length;
            const sizeLabel =
              charLen >= 1024 ? `${(charLen / 1024).toFixed(1)} KB` : `${charLen} B`;

            return (
              <tr
                key={article.id}
                onClick={() => onSelectItem(article.id)}
                onDoubleClick={() => onOpenArticle(article.id)}
                className={`group h-10 transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#E5F1FB]' : 'hover:bg-slate-50'
                }`}
              >
                <td className="py-1.5 pl-4 pr-3 max-w-[280px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#0067C0] shrink-0" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenArticle(article.id);
                      }}
                      className="font-medium text-slate-900 hover:text-[#0067C0] truncate text-left cursor-pointer"
                    >
                      {article.title}
                    </button>
                    {article.isLocked && (
                      <Lock className="w-3 h-3 text-amber-700 shrink-0" />
                    )}
                  </div>
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap hidden md:table-cell">
                  {formatTimestamp(article.updatedAt)}
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 whitespace-nowrap hidden sm:table-cell">
                  {searchQuery
                    ? folderNameById.get(article.folderId) || 'Wiki (Raiz)'
                    : 'Artigo Wiki'}
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 truncate max-w-[200px] hidden lg:table-cell">
                  <span>{article.authorName}</span>
                  {article.tags.length > 0 && (
                    <>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="text-slate-400">{article.tags.join(' · ')}</span>
                    </>
                  )}
                </td>
                <td className="py-1.5 px-3 text-xs text-slate-500 font-mono tabular-nums text-right whitespace-nowrap hidden sm:table-cell">
                  {sizeLabel}
                </td>
                <td className="py-1.5 pl-2 pr-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1 opacity-75 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinArticle(article);
                      }}
                      title={article.isPinned ? 'Remover do Acesso Rápido' : 'Fixar no Acesso Rápido'}
                      className={`p-1 rounded hover:bg-slate-200 cursor-pointer ${
                        article.isPinned ? 'text-amber-600' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={article.isPinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveArticle(article);
                      }}
                      title="Mover artigo para outra pasta"
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteArticle(article);
                      }}
                      title="Excluir artigo"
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
      {folderId !== 'root' && !searchQuery && (
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">
          Dica: clique duas vezes em um artigo para abrir no modo de leitura Wikidot.
        </div>
      )}
    </div>
  );
});
