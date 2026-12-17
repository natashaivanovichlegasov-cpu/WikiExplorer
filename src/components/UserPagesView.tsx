import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookUser,
  CheckCircle2,
  Download,
  Edit3,
  EyeOff,
  Globe,
  Lock,
  MessageSquare,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import { downloadPersonalDataJson } from '../lib/wikiExport';
import {
  deleteDiscussionMessage,
  deletePersonalAccountData,
  ensureDefaultUserPages,
  listPublicUserPages,
  loadDiscussionMessages,
  loadUserWikiPage,
  postDiscussionMessage,
  rectifyUserProfile,
  saveUserWikiPage,
  updateLgpdConsent,
} from '../lib/wikiService';
import {
  LGPD_DPO_NAME,
  LGPD_POLICY_VERSION,
  MAX_CONTENT_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_MESSAGE_LEN,
  MAX_TITLE_LEN,
  type DiscussionMessage,
  type UserPageType,
  type UserProfile,
  type UserWikiPage,
  type WikiArticle,
  type WikiFolder,
} from '../types/wiki';
import { WikidotRenderer } from './WikidotRenderer';
import type { LegalTab } from './LegalModal';

interface UserPagesViewProps {
  currentUser: User;
  currentUserId: string;
  currentUserName: string;
  currentUserProfile: UserProfile | null;
  isAdmin: boolean;
  initialMode: 'personal' | 'talk' | 'directory';
  targetUserId: string;
  articles: WikiArticle[];
  folders: WikiFolder[];
  onOpenTargetUser: (uid: string, pageType: UserPageType) => void;
  onOpenDirectory: () => void;
  onOpenWikiArticle: (articleId: string) => void;
  onProfileUpdated?: (profile: UserProfile) => void;
  onOpenLegal?: (tab: LegalTab) => void;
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

export function UserPagesView({
  currentUser,
  currentUserId,
  currentUserName,
  currentUserProfile,
  isAdmin,
  initialMode,
  targetUserId,
  articles,
  folders,
  onOpenTargetUser,
  onOpenDirectory,
  onOpenWikiArticle,
  onProfileUpdated,
  onOpenLegal,
}: UserPagesViewProps) {
  const [page, setPage] = useState<UserWikiPage | null>(null);
  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [directoryPages, setDirectoryPages] = useState<UserWikiPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftPublic, setDraftPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [postingMsg, setPostingMsg] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasingAccount, setErasingAccount] = useState(false);
  const [rectifyName, setRectifyName] = useState(
    currentUserProfile?.displayName || currentUserName
  );
  const [lgpdSaving, setLgpdSaving] = useState(false);
  const [lgpdFeedback, setLgpdFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRectifyName(currentUserProfile?.displayName || currentUserName);
  }, [currentUserProfile?.displayName, currentUserName]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setEditing(false);
    try {
      if (initialMode === 'directory') {
        const list = await listPublicUserPages();
        setDirectoryPages(list);
        setPage(null);
        setMessages([]);
      } else {
        if (targetUserId === currentUserId) {
          await ensureDefaultUserPages(currentUserId, currentUserName);
        }
        const loadedPage = await loadUserWikiPage(targetUserId, initialMode);
        setPage(loadedPage);
        if (loadedPage && initialMode === 'talk') {
          const msgs = await loadDiscussionMessages(loadedPage.id);
          setMessages(msgs);
        } else {
          setMessages([]);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar página do usuário.');
    } finally {
      setLoading(false);
    }
  }, [initialMode, targetUserId, currentUserId, currentUserName]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startEditing = () => {
    if (!page) return;
    setDraftTitle(page.title);
    setDraftContent(page.content);
    setDraftPublic(page.isPublic);
    setEditing(true);
    setErrorMsg(null);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!page) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await saveUserWikiPage(page, {
        title: draftTitle,
        content: draftContent,
        isPublic: draftPublic,
        ownerName: page.ownerId === currentUserId ? currentUserName : page.ownerName,
      });
      setPage(updated);
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar página.');
    } finally {
      setSaving(false);
    }
  };

  const handlePostMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!page || !newMessage.trim()) return;
    setPostingMsg(true);
    setErrorMsg(null);
    try {
      await postDiscussionMessage(page.id, currentUserId, currentUserName, newMessage);
      setNewMessage('');
      const refreshed = await loadDiscussionMessages(page.id);
      setMessages(refreshed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao publicar mensagem.');
    } finally {
      setPostingMsg(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!page) return;
    await deleteDiscussionMessage(page.id, msgId);
    const refreshed = await loadDiscussionMessages(page.id);
    setMessages(refreshed);
  };

  const groupedDirectory = useMemo(() => {
    const map = new Map<
      string,
      { ownerId: string; ownerName: string; personal?: UserWikiPage; talk?: UserWikiPage }
    >();
    for (const p of directoryPages) {
      const entry = map.get(p.ownerId) || {
        ownerId: p.ownerId,
        ownerName: p.ownerName,
      };
      if (p.pageType === 'personal') entry.personal = p;
      else entry.talk = p;
      map.set(p.ownerId, entry);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.ownerName.localeCompare(b.ownerName, 'pt-BR')
    );
  }, [directoryPages]);

  const canEditPage = Boolean(page && (page.ownerId === currentUserId || isAdmin));

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Top Bar for User Pages inside WikiExplorer */}
      <div className="px-6 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded">
          <button
            type="button"
            onClick={() => onOpenTargetUser(targetUserId, 'personal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              initialMode === 'personal' ? 'bg-white text-slate-900' : 'text-slate-600'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5 text-[#0067C0]" />
            <span>
              {targetUserId === currentUserId ? 'Minha Página Pessoal' : 'Página Pessoal'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTargetUser(targetUserId, 'talk')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              initialMode === 'talk' ? 'bg-white text-slate-900' : 'text-slate-600'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#0067C0]" />
            <span>
              {targetUserId === currentUserId ? 'Minha Discussão' : 'Página de Discussão'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenDirectory}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
              initialMode === 'directory' ? 'bg-white text-slate-900' : 'text-slate-600'
            }`}
          >
            <BookUser className="w-3.5 h-3.5 text-[#0067C0]" />
            <span>Páginas da Comunidade</span>
          </button>
        </div>

        {targetUserId !== currentUserId && initialMode !== 'directory' && (
          <button
            type="button"
            onClick={() => onOpenTargetUser(currentUserId, initialMode)}
            className="text-xs font-medium text-[#0067C0] hover:underline cursor-pointer"
          >
            Voltar para minha página
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="px-6 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Carregando...</div>
        ) : initialMode === 'directory' ? (
          <div className="max-w-4xl mx-auto px-6 py-8">
            <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
              Páginas Pessoais e de Discussão
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              Acesse a página pessoal ou deixe recados na página de discussão de qualquer usuário do WikiExplorer.
            </p>

            {groupedDirectory.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma página pública disponível ainda.</p>
            ) : (
              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-4 pr-3 font-medium">Usuário</th>
                      <th className="py-2.5 px-3 font-medium">Página Pessoal</th>
                      <th className="py-2.5 px-3 pr-4 font-medium text-right">Discussão</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {groupedDirectory.map((entry) => (
                      <tr key={entry.ownerId} className="h-11 hover:bg-slate-50">
                        <td className="py-2 pl-4 pr-3 font-medium text-slate-900">
                          {entry.ownerName}
                          {entry.ownerId === currentUserId && (
                            <span className="ml-2 text-xs text-slate-400">(Você)</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-xs">
                          {entry.personal ? (
                            <button
                              type="button"
                              onClick={() => onOpenTargetUser(entry.ownerId, 'personal')}
                              className="text-[#0067C0] hover:underline font-medium cursor-pointer"
                            >
                              Abrir página pessoal
                            </button>
                          ) : (
                            <span className="text-slate-400">Privada</span>
                          )}
                        </td>
                        <td className="py-2 px-3 pr-4 text-right text-xs">
                          {entry.talk ? (
                            <button
                              type="button"
                              onClick={() => onOpenTargetUser(entry.ownerId, 'talk')}
                              className="text-[#0067C0] hover:underline font-medium cursor-pointer"
                            >
                              Abrir discussão
                            </button>
                          ) : (
                            <span className="text-slate-400">Indisponível</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : !page ? (
          <div className="p-8 text-sm text-slate-500">
            Página não encontrada ou definida como privada pelo usuário.
          </div>
        ) : editing ? (
          <form onSubmit={handleSavePage} className="max-w-4xl mx-auto px-6 py-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Editando {page.pageType === 'personal' ? 'Página Pessoal' : 'Página de Discussão'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-8">
                <label className="block text-xs font-medium text-slate-600 mb-1">Título</label>
                <input
                  type="text"
                  required
                  maxLength={MAX_TITLE_LEN}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                />
              </div>

              <div className="md:col-span-4 flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftPublic}
                    onChange={(e) => setDraftPublic(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Visível no diretório da comunidade</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Conteúdo (Sintaxe Wikidot)
              </label>
              <textarea
                rows={12}
                maxLength={MAX_CONTENT_LEN}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                className="w-full p-4 font-mono text-xs leading-relaxed border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
              />
            </div>
          </form>
        ) : (
          <div className="max-w-4xl mx-auto px-6 sm:px-10 py-8">
            <header className="pb-6 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  {page.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>Usuário: {page.ownerName}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {page.pageType === 'personal' ? 'Página Pessoal' : 'Página de Discussão'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    {page.isPublic ? (
                      <>
                        <Globe className="w-3 h-3" /> Pública
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" /> Privada
                      </>
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Rev. {page.revision}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Atualizada em {formatDate(page.updatedAt)}</span>
                </div>
              </div>

              {canEditPage && (
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              )}
            </header>

            <article className="py-6">
              <WikidotRenderer
                content={page.content}
                articles={articles}
                onOpenArticle={onOpenWikiArticle}
              />
            </article>

            {initialMode === 'personal' && page.ownerId === currentUserId && (
              <section className="mt-8 pt-6 border-t border-slate-200 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#0067C0]" />
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Central de Privacidade e Direitos do Titular (LGPD — Lei nº 13.709/2018)
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Gerencie seu consentimento, confira e retifique seus dados tratados, exporte
                      uma cópia completa (portabilidade) ou solicite a eliminação integral da conta.
                      Encarregado (DPO): <strong>{LGPD_DPO_NAME}</strong>.
                    </p>
                  </div>

                  {onOpenLegal && (
                    <div className="flex items-center gap-3 text-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenLegal('privacy')}
                        className="text-[#0067C0] hover:underline font-medium cursor-pointer"
                      >
                        Política LGPD
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLegal('dpo')}
                        className="text-[#0067C0] hover:underline font-medium cursor-pointer"
                      >
                        Contato DPO (Art. 41º)
                      </button>
                    </div>
                  )}
                </div>

                {lgpdFeedback && (
                  <div className="p-2.5 rounded border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{lgpdFeedback}</span>
                  </div>
                )}

                {/* Art. 18º I e II — Transparência e Acesso aos Dados Pessoais */}
                <div className="border border-slate-200 rounded bg-[#F8FAFC] p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    1. Dados Pessoais Tratados (Art. 18º, I e II)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    <div>
                      <span className="text-slate-500">Nome de exibição:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {currentUserProfile?.displayName || currentUserName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">E-mail Google:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {currentUserProfile?.email || currentUser.email || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Identificador (UID):</span>{' '}
                      <span className="font-mono text-slate-700">{currentUserId}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Foto de perfil armazenada:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {currentUserProfile?.photoURL ? 'Sim (URL Google)' : 'Minimizada (removida)'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Consentimento LGPD:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {currentUserProfile?.lgpdConsentAccepted
                          ? `Ativo (v.${currentUserProfile.lgpdConsentVersion || LGPD_POLICY_VERSION} · ${formatDate(currentUserProfile.lgpdConsentAt)})`
                          : 'Pendente / Revogado'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Acervo vinculado:</span>{' '}
                      <span className="font-medium text-slate-900 tabular-nums">
                        {folders.length} pastas · {articles.length} artigos
                      </span>
                    </div>
                  </div>
                </div>

                {/* Art. 18º III e IV — Retificação e Minimização */}
                <div className="border border-slate-200 rounded bg-white p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    2. Retificação e Minimização de Dados (Art. 18º, III e IV)
                  </h3>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex-1 min-w-[220px]">
                      <label className="block text-xs text-slate-600 mb-1">
                        Corrigir Nome de Exibição
                      </label>
                      <input
                        type="text"
                        maxLength={MAX_DISPLAY_NAME_LEN}
                        value={rectifyName}
                        onChange={(e) => setRectifyName(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={lgpdSaving || !rectifyName.trim()}
                      onClick={async () => {
                        setLgpdSaving(true);
                        setLgpdFeedback(null);
                        setErrorMsg(null);
                        try {
                          const updated = await rectifyUserProfile(currentUserId, {
                            displayName: rectifyName,
                          });
                          if (updated && onProfileUpdated) onProfileUpdated(updated);
                          setPage((prev) =>
                            prev ? { ...prev, ownerName: rectifyName.trim() } : prev
                          );
                          setLgpdFeedback('Nome de exibição retificado com sucesso.');
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Erro ao retificar nome.'
                          );
                        } finally {
                          setLgpdSaving(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0055A0] rounded cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Salvar Retificação</span>
                    </button>

                    {currentUserProfile?.photoURL && (
                      <button
                        type="button"
                        disabled={lgpdSaving}
                        onClick={async () => {
                          setLgpdSaving(true);
                          setLgpdFeedback(null);
                          setErrorMsg(null);
                          try {
                            const updated = await rectifyUserProfile(currentUserId, {
                              displayName: rectifyName || currentUserName,
                              removePhoto: true,
                            });
                            if (updated && onProfileUpdated) onProfileUpdated(updated);
                            setLgpdFeedback(
                              'Foto de perfil removida do banco de dados (minimização aplicada).'
                            );
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Erro ao remover foto.'
                            );
                          } finally {
                            setLgpdSaving(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer disabled:opacity-60"
                      >
                        <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                        <span>Remover Foto Armazenada</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Art. 18º V, VI e IX — Portabilidade, Revogação e Eliminação */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const talkPage = await loadUserWikiPage(currentUserId, 'talk');
                      const talkMessages = talkPage
                        ? await loadDiscussionMessages(talkPage.id)
                        : [];
                      downloadPersonalDataJson({
                        profile: currentUserProfile,
                        personalPage: page,
                        talkPage,
                        talkMessages,
                        articles,
                        folders,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0067C0]" />
                    <span>Exportar Meus Dados Completos (JSON)</span>
                  </button>

                  {currentUserProfile?.lgpdConsentAccepted && (
                    <button
                      type="button"
                      disabled={lgpdSaving}
                      onClick={async () => {
                        setLgpdSaving(true);
                        setErrorMsg(null);
                        try {
                          const updated = await updateLgpdConsent(currentUserId, false);
                          if (updated && onProfileUpdated) onProfileUpdated(updated);
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Erro ao revogar consentimento.'
                          );
                        } finally {
                          setLgpdSaving(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded cursor-pointer disabled:opacity-60"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      <span>Revogar Consentimento LGPD</span>
                    </button>
                  )}

                  {!confirmErase ? (
                    <button
                      type="button"
                      onClick={() => setConfirmErase(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Excluir Conta e Todos os Dados</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded px-3 py-1.5">
                      <span className="text-xs text-red-900 font-medium">
                        Excluir permanentemente perfil, pastas, artigos e páginas?
                      </span>
                      <button
                        type="button"
                        disabled={erasingAccount}
                        onClick={async () => {
                          setErasingAccount(true);
                          try {
                            await deletePersonalAccountData(currentUser);
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Erro ao excluir conta.'
                            );
                            setErasingAccount(false);
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer disabled:opacity-60"
                      >
                        {erasingAccount ? 'Excluindo...' : 'Sim, excluir tudo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmErase(false)}
                        className="px-2 py-1 text-xs text-slate-700 hover:underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {initialMode === 'talk' && (
              <section className="mt-8 pt-6 border-t border-slate-200">
                <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
                  Mensagens da Discussão ({messages.length})
                </h2>

                <div className="space-y-3 mb-6">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhuma mensagem publicada nesta discussão ainda.
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const canDelete =
                        isAdmin ||
                        msg.authorId === currentUserId ||
                        page.ownerId === currentUserId;
                      return (
                        <div
                          key={msg.id}
                          className="p-4 rounded border border-slate-200 bg-[#F8FAFC]"
                        >
                          <div className="flex items-center justify-between gap-3 mb-2">
                            <div className="text-xs">
                              <button
                                type="button"
                                onClick={() => onOpenTargetUser(msg.authorId, 'personal')}
                                className="font-semibold text-[#0067C0] hover:underline cursor-pointer"
                              >
                                {msg.authorName}
                              </button>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="text-slate-500 tabular-nums">
                                {formatDate(msg.createdAt)}
                              </span>
                            </div>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMessage(msg.id)}
                                title="Excluir mensagem"
                                className="p-1 rounded hover:bg-red-100 text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {msg.body}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handlePostMessage} className="space-y-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Deixar mensagem na página de discussão
                  </label>
                  <textarea
                    rows={3}
                    maxLength={MAX_MESSAGE_LEN}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Escreva sua mensagem ou comentário..."
                    className="w-full p-3 text-sm border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={postingMsg || !newMessage.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{postingMsg ? 'Enviando...' : 'Publicar Mensagem'}</span>
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
