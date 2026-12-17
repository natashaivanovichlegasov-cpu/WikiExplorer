import { useMemo, useState } from 'react';
import { Clock, Download, FileText, Folder, Lock, Tag } from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { downloadAllArticlesZip } from '../lib/wikiExport';
import { getArticleAllCategories } from '../lib/wikiTemplates';
import type { WikiArticle, WikiFolder } from '../types/wiki';

interface WikiDirectoryViewsProps {
  mode: 'recent-changes' | 'categories';
  articles: WikiArticle[];
  folders: WikiFolder[];
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
  onOpenArticle: (articleId: string) => void;
  onOpenFolder: (folderId: string) => void;
}

function formatDate(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function WikiDirectoryViews({
  mode,
  articles,
  folders,
  selectedCategory,
  onSelectCategory,
  onOpenArticle,
  onOpenFolder,
}: WikiDirectoryViewsProps) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    map.set('root', 'Wiki (Raiz)');
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const recentArticles = useMemo(() => {
    return [...articles].sort((a, b) => {
      const aMs = a.updatedAt && typeof a.updatedAt.toMillis === 'function' ? a.updatedAt.toMillis() : 0;
      const bMs = b.updatedAt && typeof b.updatedAt.toMillis === 'function' ? b.updatedAt.toMillis() : 0;
      return bMs - aMs;
    });
  }, [articles]);

  const categoryGroups = useMemo(() => {
    const map = new Map<string, { label: string; articles: WikiArticle[] }>();
    for (const art of articles) {
      const cats = getArticleAllCategories(art);
      for (const c of cats) {
        const key = c.toLowerCase();
        const existing = map.get(key) || { label: c, articles: [] };
        existing.articles.push(art);
        map.set(key, existing);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [articles]);

  const filteredCategoryArticles = useMemo(() => {
    if (!selectedCategory) return [];
    const target = selectedCategory.toLowerCase();
    return articles.filter((a) =>
      getArticleAllCategories(a).some((c) => c.toLowerCase() === target)
    );
  }, [articles, selectedCategory]);

  const handleExportZip = () => {
    const res = downloadAllArticlesZip(articles, folders);
    const kb = Math.max(1, Math.round(res.byteSize / 1024));
    setExportNotice(`Backup exportado: ${res.filename} (${res.count} páginas, ${kb} KB).`);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      <div className="px-6 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {mode === 'recent-changes' ? (
            <Clock className="w-4 h-4 text-[#0067C0]" />
          ) : (
            <Tag className="w-4 h-4 text-[#0067C0]" />
          )}
          <h1 className="font-display text-sm font-semibold text-slate-900">
            {mode === 'recent-changes'
              ? 'Mudanças Recentes'
              : selectedCategory
              ? `Categoria: ${selectedCategory}`
              : 'Categorias e Tags da Wiki'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'categories' && selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
            >
              Todas as categorias
            </button>
          )}
          <button
            type="button"
            onClick={handleExportZip}
            disabled={articles.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#0067C0]" />
            <span>Exportar Backup (.zip)</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="px-6 py-2 bg-[#EFF6FC] border-b border-[#CFE4F7] text-xs text-[#004E98] flex items-center justify-between">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {mode === 'recent-changes' ? (
          recentArticles.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">Nenhum artigo encontrado na Wiki ainda.</div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pl-6 pr-3 font-medium">Artigo</th>
                  <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Pasta</th>
                  <th className="py-2.5 px-3 font-medium">Revisão</th>
                  <th className="py-2.5 px-3 font-medium hidden md:table-cell">Autor</th>
                  <th className="py-2.5 px-3 pr-6 font-medium text-right">Última alteração</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentArticles.map((art) => (
                  <tr key={art.id} className="h-11 hover:bg-slate-50">
                    <td className="py-2 pl-6 pr-3">
                      <button
                        type="button"
                        onClick={() => onOpenArticle(art.id)}
                        className="inline-flex items-center gap-2 font-medium text-[#0067C0] hover:underline cursor-pointer text-left"
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span>{art.title}</span>
                        {art.isLocked && <Lock className="w-3 h-3 text-amber-700 shrink-0" />}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600 hidden sm:table-cell">
                      <button
                        type="button"
                        onClick={() => onOpenFolder(art.folderId)}
                        className="inline-flex items-center gap-1.5 hover:text-[#0067C0] cursor-pointer"
                      >
                        <Folder className="w-3.5 h-3.5 text-[#D99B26]" />
                        <span>{folderNameMap.get(art.folderId) || 'Pasta'}</span>
                      </button>
                    </td>
                    <td className="py-2 px-3 text-xs font-mono text-slate-600 tabular-nums">
                      Rev. {art.revision}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600 hidden md:table-cell">
                      {art.authorName}
                    </td>
                    <td className="py-2 px-3 pr-6 text-xs text-slate-500 text-right tabular-nums">
                      {formatDate(art.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : selectedCategory ? (
          filteredCategoryArticles.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">
              Nenhum artigo classificado em &quot;{selectedCategory}&quot;.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-[#F8FAFC] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pl-6 pr-3 font-medium">Artigo</th>
                  <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Pasta</th>
                  <th className="py-2.5 px-3 pr-6 font-medium text-right">Modificado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCategoryArticles.map((art) => (
                  <tr key={art.id} className="h-11 hover:bg-slate-50">
                    <td className="py-2 pl-6 pr-3">
                      <button
                        type="button"
                        onClick={() => onOpenArticle(art.id)}
                        className="inline-flex items-center gap-2 font-medium text-[#0067C0] hover:underline cursor-pointer"
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span>{art.title}</span>
                      </button>
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600 hidden sm:table-cell">
                      {folderNameMap.get(art.folderId) || 'Pasta'}
                    </td>
                    <td className="py-2 px-3 pr-6 text-xs text-slate-500 text-right tabular-nums">
                      {formatDate(art.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : categoryGroups.length === 0 ? (
          <div className="p-8 text-sm text-slate-500">
            Nenhuma categoria ou tag registrada ainda. Adicione tags nos metadados do artigo ou use{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              [[Categoria:Nome]]
            </code>
            .
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-w-5xl">
            {categoryGroups.map((group) => (
              <button
                key={group.label}
                type="button"
                onClick={() => onSelectCategory(group.label)}
                className="flex items-center justify-between p-4 rounded border border-slate-200 hover:border-[#0067C0] hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Folder className="w-4 h-4 text-[#D99B26] shrink-0" />
                  <span className="text-sm font-medium text-slate-900 truncate">
                    {group.label}
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                  {group.articles.length} {group.articles.length === 1 ? 'artigo' : 'artigos'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
