import { useEffect, useMemo, useState } from 'react';
import {
  Columns2,
  GitCompareArrows,
  History,
  RotateCcw,
  Rows3,
  X,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import {
  computeRevisionDiff,
  type InlineDiffSegment,
} from '../lib/wikiDiff';
import { loadArticleRevisions } from '../lib/wikiService';
import type { WikiArticle, WikiRevision } from '../types/wiki';
import { WikidotRenderer } from './WikidotRenderer';

interface RevisionHistoryModalProps {
  uid: string;
  article: WikiArticle;
  articles: WikiArticle[];
  isAdmin?: boolean;
  onRestore: (revision: WikiRevision) => Promise<void>;
  onClose: () => void;
}

function formatRevDate(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

function renderInlineSegments(
  segments: InlineDiffSegment[] | null,
  side: 'old' | 'new'
) {
  if (!segments || segments.length === 0) {
    return <span className="select-none text-transparent">&nbsp;</span>;
  }
  return segments.map((seg, idx) => {
    if (seg.type === 'removed') {
      return (
        <span
          key={idx}
          className="bg-red-200/80 text-red-950 rounded-xs px-0.5 line-through"
        >
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'added') {
      return (
        <span
          key={idx}
          className="bg-emerald-200/80 text-emerald-950 rounded-xs px-0.5"
        >
          {seg.text}
        </span>
      );
    }
    return (
      <span
        key={idx}
        className={side === 'old' ? 'text-slate-700' : 'text-slate-800'}
      >
        {seg.text}
      </span>
    );
  });
}

export function RevisionHistoryModal({
  uid,
  article,
  articles,
  isAdmin = false,
  onRestore,
  onClose,
}: RevisionHistoryModalProps) {
  const [revisions, setRevisions] = useState<WikiRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<WikiRevision | null>(null);
  const [compareFrom, setCompareFrom] = useState<WikiRevision | null>(null);
  const [tabMode, setTabMode] = useState<'preview' | 'diff'>('preview');
  const [diffLayout, setDiffLayout] = useState<'side-by-side' | 'unified'>('side-by-side');
  const [showFullDiff, setShowFullDiff] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadArticleRevisions(uid, article.id)
      .then((list) => {
        if (!active) return;
        setRevisions(list);
        if (list.length > 0) {
          setSelected(list[0]);
          setCompareFrom(list.length > 1 ? list[1] : null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid, article.id]);

  const handleSelectRevision = (rev: WikiRevision, index: number) => {
    setSelected(rev);
    const prevRev = revisions[index + 1] ?? null;
    setCompareFrom(prevRev);
    setShowFullDiff(false);
  };

  const diffResult = useMemo(() => {
    if (!selected || !compareFrom) return null;
    return computeRevisionDiff(
      compareFrom.title,
      compareFrom.content,
      selected.title,
      selected.content
    );
  }, [selected, compareFrom]);

  const handleRestore = async () => {
    if (!selected) return;
    setRestoring(true);
    try {
      await onRestore(selected);
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  const canRestore = !article.isLocked || isAdmin;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Histórico de revisões"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-5xl w-full h-[84vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#F8FAFC]">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-[#0067C0] shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
              Histórico de Revisões — {article.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded">
              <button
                type="button"
                onClick={() => setTabMode('preview')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  tabMode === 'preview' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                Leitura
              </button>
              <button
                type="button"
                onClick={() => setTabMode('diff')}
                disabled={!compareFrom}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer disabled:opacity-45 ${
                  tabMode === 'diff' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                <GitCompareArrows className="w-3.5 h-3.5" />
                <span>Comparar Diff</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar histórico"
              className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-200 overflow-y-auto bg-[#F3F5F8] p-2 space-y-1 shrink-0">
            {loading ? (
              <p className="p-3 text-xs text-slate-500">Carregando revisões...</p>
            ) : revisions.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">Nenhuma revisão registrada.</p>
            ) : (
              revisions.map((rev, index) => {
                const isActive = selected?.id === rev.id;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => handleSelectRevision(rev, index)}
                    className={`w-full text-left p-2.5 rounded border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white border-[#0067C0] text-slate-900'
                        : 'bg-transparent border-transparent hover:bg-white/70 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="font-mono tabular-nums">Revisão {rev.revision}</span>
                      <span className="text-[11px] font-normal text-slate-500 tabular-nums">
                        {formatRevDate(rev.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{rev.summary}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{rev.authorName}</p>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6 bg-white">
            {!selected ? (
              <p className="text-sm text-slate-500">Selecione uma revisão para visualizar.</p>
            ) : tabMode === 'diff' && compareFrom && diffResult ? (
              <div>
                <div className="pb-4 mb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Comparação: Rev. {compareFrom.revision} → Rev. {selected.revision}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      <span className="text-emerald-700">+{diffResult.addedLines} linhas</span>
                      <span className="text-red-700">-{diffResult.removedLines} linhas</span>
                      <span className="text-slate-500">
                        Δ {diffResult.charDelta >= 0 ? `+${diffResult.charDelta}` : diffResult.charDelta} caracteres
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Revisão base para comparação"
                      value={compareFrom.id}
                      onChange={(e) => {
                        const found = revisions.find((r) => r.id === e.target.value);
                        if (found) setCompareFrom(found);
                      }}
                      className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                    >
                      {revisions
                        .filter((r) => r.id !== selected.id)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            Base: Rev. {r.revision}
                          </option>
                        ))}
                    </select>

                    <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setDiffLayout('side-by-side')}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded cursor-pointer ${
                          diffLayout === 'side-by-side'
                            ? 'bg-white text-slate-900 font-medium'
                            : 'text-slate-600'
                        }`}
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        <span>Lado a Lado</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffLayout('unified')}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded cursor-pointer ${
                          diffLayout === 'unified'
                            ? 'bg-white text-slate-900 font-medium'
                            : 'text-slate-600'
                        }`}
                      >
                        <Rows3 className="w-3.5 h-3.5" />
                        <span>Unificado</span>
                      </button>
                    </div>
                  </div>
                </div>

                {diffResult.titleChanged && (
                  <div className="mb-4 p-3 rounded border border-slate-200 bg-[#F8FAFC] text-xs space-y-1">
                    <div className="font-semibold text-slate-700">Título alterado:</div>
                    <div className="font-mono">
                      <span className="text-slate-500 mr-2">Antes:</span>
                      {renderInlineSegments(diffResult.oldTitleSegments, 'old')}
                    </div>
                    <div className="font-mono">
                      <span className="text-slate-500 mr-2">Depois:</span>
                      {renderInlineSegments(diffResult.newTitleSegments, 'new')}
                    </div>
                  </div>
                )}

                {!diffResult.hasChanges ? (
                  <p className="text-sm text-slate-500 py-6">
                    Nenhuma diferença textual entre a Revisão {compareFrom.revision} e a Revisão {selected.revision}.
                  </p>
                ) : diffLayout === 'side-by-side' ? (
                  <div className="border border-slate-200 rounded overflow-x-auto font-mono text-xs">
                    <table className="w-full border-collapse">
                      <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-500 text-left">
                        <tr>
                          <th className="py-1.5 px-2 w-10 text-right border-r border-slate-200">#</th>
                          <th className="py-1.5 px-3 w-1/2 border-r border-slate-200">
                            Rev. {compareFrom.revision}
                          </th>
                          <th className="py-1.5 px-2 w-10 text-right border-r border-slate-200">#</th>
                          <th className="py-1.5 px-3 w-1/2">Rev. {selected.revision}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(showFullDiff
                          ? diffResult.allSideBySideRows
                          : diffResult.sideBySideRows
                        ).map((row, idx) =>
                          row.kind === 'separator' ? (
                            <tr key={`sep-${idx}`} className="bg-slate-50">
                              <td colSpan={4} className="py-1 px-3 text-center text-[11px] text-slate-500">
                                <button
                                  type="button"
                                  onClick={() => setShowFullDiff(true)}
                                  className="text-[#0067C0] hover:underline cursor-pointer"
                                >
                                  Mostrar {row.omittedCount} linhas inalteradas
                                </button>
                              </td>
                            </tr>
                          ) : (
                            <tr key={`row-${idx}`} className="align-top">
                              <td className="py-1 px-2 text-right text-slate-400 select-none border-r border-slate-200 tabular-nums">
                                {row.oldLineNumber ?? ''}
                              </td>
                              <td
                                className={`py-1 px-3 whitespace-pre-wrap break-words border-r border-slate-200 ${
                                  row.oldType === 'removed' ? 'bg-red-50/80' : ''
                                }`}
                              >
                                {renderInlineSegments(row.oldSegments, 'old')}
                              </td>
                              <td className="py-1 px-2 text-right text-slate-400 select-none border-r border-slate-200 tabular-nums">
                                {row.newLineNumber ?? ''}
                              </td>
                              <td
                                className={`py-1 px-3 whitespace-pre-wrap break-words ${
                                  row.newType === 'added' ? 'bg-emerald-50/80' : ''
                                }`}
                              >
                                {renderInlineSegments(row.newSegments, 'new')}
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded overflow-x-auto font-mono text-xs">
                    <table className="w-full border-collapse">
                      <tbody className="divide-y divide-slate-100">
                        {(showFullDiff ? diffResult.allUnifiedRows : diffResult.unifiedRows).map(
                          (row, idx) =>
                            row.kind === 'separator' ? (
                              <tr key={`usep-${idx}`} className="bg-slate-50">
                                <td colSpan={3} className="py-1 px-3 text-center text-[11px] text-slate-500">
                                  <button
                                    type="button"
                                    onClick={() => setShowFullDiff(true)}
                                    className="text-[#0067C0] hover:underline cursor-pointer"
                                  >
                                    Mostrar {row.omittedCount} linhas inalteradas
                                  </button>
                                </td>
                              </tr>
                            ) : (
                              <tr
                                key={`urow-${idx}`}
                                className={`align-top ${
                                  row.kind === 'removed'
                                    ? 'bg-red-50/80'
                                    : row.kind === 'added'
                                    ? 'bg-emerald-50/80'
                                    : ''
                                }`}
                              >
                                <td className="py-1 px-2 w-10 text-right text-slate-400 select-none border-r border-slate-200 tabular-nums">
                                  {row.oldLineNumber ?? ''}
                                </td>
                                <td className="py-1 px-2 w-10 text-right text-slate-400 select-none border-r border-slate-200 tabular-nums">
                                  {row.newLineNumber ?? ''}
                                </td>
                                <td className="py-1 px-3 whitespace-pre-wrap break-words">
                                  <span className="inline-block w-4 select-none text-slate-400">
                                    {row.kind === 'removed' ? '-' : row.kind === 'added' ? '+' : ' '}
                                  </span>
                                  {renderInlineSegments(
                                    row.segments,
                                    row.kind === 'removed' ? 'old' : 'new'
                                  )}
                                </td>
                              </tr>
                            )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="pb-4 mb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selected.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Revisão {selected.revision} · {selected.summary}
                    </p>
                  </div>
                  {selected.revision !== article.revision && canRestore && (
                    <button
                      type="button"
                      onClick={handleRestore}
                      disabled={restoring}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{restoring ? 'Restaurando...' : 'Restaurar esta revisão'}</span>
                    </button>
                  )}
                </div>
                <WikidotRenderer
                  content={selected.content}
                  articles={articles}
                  onOpenArticle={() => {}}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
