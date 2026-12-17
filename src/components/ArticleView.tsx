import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  Edit3,
  FolderInput,
  History,
  Lock,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import {
  applyBotPredefinicao,
  hasBotPredefinicao,
  verifyArticleWithBot,
} from '../lib/articleBot';
import { downloadSingleArticleJson } from '../lib/wikiExport';
import { getArticleAllCategories } from '../lib/wikiTemplates';
import type { WikiArticle, WikiFolder } from '../types/wiki';
import { WikidotRenderer } from './WikidotRenderer';

interface ArticleViewProps {
  article: WikiArticle;
  folders: WikiFolder[];
  articles: WikiArticle[];
  isAdmin: boolean;
  onEdit: () => void;
  onShowHistory: () => void;
  onMove: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onToggleLock: () => void;
  onApplyBotCheck?: (nextContent: string, summary: string) => Promise<void>;
  onOpenArticle: (articleId: string) => void;
  onOpenCategory: (category: string) => void;
  onCreateMissingArticle: (suggestedSlug: string, suggestedTitle: string) => void;
}

function formatFullDate(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function ArticleView({
  article,
  folders,
  articles,
  isAdmin,
  onEdit,
  onShowHistory,
  onMove,
  onDelete,
  onTogglePin,
  onToggleLock,
  onApplyBotCheck,
  onOpenArticle,
  onOpenCategory,
  onCreateMissingArticle,
}: ArticleViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [showBotPanel, setShowBotPanel] = useState(false);
  const [applyingBot, setApplyingBot] = useState(false);

  const folderName =
    article.folderId === 'root'
      ? 'Wiki (Raiz)'
      : folders.find((f) => f.id === article.folderId)?.name || 'Pasta';

  const wordCount = article.content.trim()
    ? article.content.trim().split(/\s+/).length
    : 0;

  const categories = useMemo(() => getArticleAllCategories(article), [article]);
  const botReport = useMemo(
    () =>
      showBotPanel
        ? verifyArticleWithBot(
            {
              title: article.title,
              slug: article.slug,
              content: article.content,
              tags: article.tags,
            },
            articles
          )
        : null,
    [showBotPanel, article, articles]
  );

  const hasExistingBotBanner = useMemo(
    () => hasBotPredefinicao(article.content),
    [article.content]
  );

  const isLockedForCurrentUser = Boolean(article.isLocked) && !isAdmin;

  const handleApplyBotBanner = async () => {
    if (!onApplyBotCheck || !botReport) return;
    const applied = applyBotPredefinicao(article.content, botReport);
    if (!applied.changed) return;
    setApplyingBot(true);
    try {
      const summary = applied.inserted
        ? `WikiBot: predefinição de revisão (${botReport.issues.length} pendência(s))`
        : 'WikiBot: predefinição removida após resolução';
      await onApplyBotCheck(applied.nextContent, summary);
    } finally {
      setApplyingBot(false);
    }
  };

  const handleCopyWikiLink = async () => {
    try {
      await navigator.clipboard.writeText(`[[[${article.slug}|${article.title}]]]`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white">
      <div className="max-w-4xl mx-auto px-6 sm:px-10 py-8">
        {/* Clean editorial article header */}
        <header className="pb-6 border-b border-slate-200">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  {article.title}
                </h1>
                {article.isLocked && (
                  <span
                    title="Artigo protegido por administrador"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-800"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{folderName}</span>
                <span aria-hidden="true">·</span>
                <span>Por {article.authorName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Atualizado em {formatFullDate(article.updatedAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Rev. {article.revision}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{wordCount} palavras</span>
              </div>
              {categories.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="text-slate-400">Categorias:</span>
                  {categories.map((cat, i) => (
                    <span key={cat} className="inline-flex items-center">
                      {i > 0 && <span className="mr-2 text-slate-300">·</span>}
                      <button
                        type="button"
                        onClick={() => onOpenCategory(cat)}
                        className="text-[#0067C0] hover:underline cursor-pointer"
                      >
                        {cat}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onToggleLock}
                  title={article.isLocked ? 'Desbloquear edição do artigo' : 'Proteger artigo contra edições'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    article.isLocked
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {article.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{article.isLocked ? 'Protegido' : 'Proteger'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onTogglePin}
                title={article.isPinned ? 'Remover do Acesso Rápido' : 'Fixar no Acesso Rápido'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  article.isPinned
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Star className="w-3.5 h-3.5" fill={article.isPinned ? 'currentColor' : 'none'} />
                <span className="hidden sm:inline">{article.isPinned ? 'Fixado' : 'Fixar'}</span>
              </button>

              {!isLockedForCurrentUser && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              )}
            </div>
          </div>

          {isLockedForCurrentUser && (
            <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
              Este artigo está protegido pela administração contra edições ou exclusão.
            </p>
          )}
        </header>

        {/* WikiBot Verification Panel */}
        {showBotPanel && botReport && (
          <div className="mt-4 p-4 rounded border border-slate-200 bg-[#F8FAFC] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Bot className="w-4 h-4 text-[#0067C0]" />
                <span>Verificação por Bot (WikiBot) · {botReport.summaryLine}</span>
              </span>
              <div className="flex items-center gap-3">
                {!isLockedForCurrentUser &&
                  onApplyBotCheck &&
                  (botReport.issues.length > 0 || hasExistingBotBanner) && (
                    <button
                      type="button"
                      disabled={applyingBot}
                      onClick={handleApplyBotBanner}
                      className="px-3 py-1 rounded text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] disabled:opacity-60 cursor-pointer"
                    >
                      {applyingBot
                        ? 'Aplicando...'
                        : botReport.issues.length > 0
                        ? hasExistingBotBanner
                          ? 'Atualizar Predefinição no Artigo'
                          : 'Inserir Predefinição no Artigo'
                        : 'Remover Predefinição'}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setShowBotPanel(false)}
                  className="text-xs text-slate-500 hover:underline font-normal cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
            {botReport.issues.length === 0 ? (
              <p className="text-xs text-emerald-700">
                Nenhum erro estrutural, falta de fontes ou link quebrado encontrado pelo WikiBot.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs pl-4 list-disc">
                {botReport.issues.map((issue) => (
                  <li
                    key={issue.id}
                    className={
                      issue.severity === 'erro'
                        ? 'text-red-900'
                        : issue.severity === 'aviso'
                        ? 'text-amber-900'
                        : 'text-slate-700'
                    }
                  >
                    <strong className="font-semibold">
                      [{issue.severity.toUpperCase()}] {issue.title}:
                    </strong>{' '}
                    {issue.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Rendered Wikidot body */}
        <article className="py-6 min-h-[260px]">
          <WikidotRenderer
            content={article.content}
            articles={articles}
            onOpenArticle={onOpenArticle}
            onOpenCategory={onOpenCategory}
            onCreateMissingArticle={
              isLockedForCurrentUser ? undefined : onCreateMissingArticle
            }
          />
        </article>

        {/* Wikidot-style bottom page tools */}
        <footer className="mt-8 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            {!isLockedForCurrentUser && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar página</span>
              </button>
            )}
            <button
              type="button"
              onClick={onShowHistory}
              className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Histórico &amp; Diff ({article.revision})</span>
            </button>
            {!isLockedForCurrentUser && (
              <button
                type="button"
                onClick={onMove}
                className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5" />
                <span>Mover pasta</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadSingleArticleJson(article, folders)}
              className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBotPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Verificar (Bot)</span>
            </button>
            <button
              type="button"
              onClick={handleCopyWikiLink}
              className="inline-flex items-center gap-1.5 hover:text-[#0067C0] font-medium cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-emerald-700">Link copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar link interno</span>
                </>
              )}
            </button>
          </div>

          {!isLockedForCurrentUser && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1.5 text-red-700 hover:underline font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir artigo</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
