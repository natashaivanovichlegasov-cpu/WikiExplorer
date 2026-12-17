import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Link2,
  RefreshCw,
  ScanSearch,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import {
  deleteUserProfileDoc,
  grantAdminAccess,
  loadAllUsersAndAdmins,
  loadSockpuppetAuditData,
  revokeAdminAccess,
  updateUserStatus,
  updateUserVerification,
} from '../lib/adminService';
import { analyzeSockpuppets } from '../lib/sockpuppetDetector';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  MAX_VERIFICATION_NOTE_LEN,
  type AccountVerificationStatus,
  type AdminRecord,
  type UserProfile,
  type UserWikiPage,
  type WikiArticle,
} from '../types/wiki';

interface AdminUsersViewProps {
  currentAdminUid: string;
  initialTab?: 'users' | 'sockpuppets';
}

type UserFilter = 'all' | 'active' | 'suspended' | 'admins' | 'sockpuppet-alert';

function formatShortDate(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(ts.toDate());
}

function VerificationLabel({
  status,
  masterName,
}: {
  status?: AccountVerificationStatus;
  masterName?: string;
}) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium text-xs">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Verificada</span>
      </span>
    );
  }
  if (status === 'suspect') {
    return (
      <div className="flex flex-col">
        <span className="inline-flex items-center gap-1 text-amber-700 font-medium text-xs">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Suspeita</span>
        </span>
        {masterName && (
          <span className="text-[11px] text-slate-500 truncate max-w-[150px]">
            Vínculo: {masterName}
          </span>
        )}
      </div>
    );
  }
  if (status === 'sockpuppet') {
    return (
      <div className="flex flex-col">
        <span className="inline-flex items-center gap-1 text-red-700 font-medium text-xs">
          <UserX className="w-3.5 h-3.5 shrink-0" />
          <span>Fantoche</span>
        </span>
        {masterName && (
          <span className="text-[11px] text-slate-500 truncate max-w-[150px]">
            Principal: {masterName}
          </span>
        )}
      </div>
    );
  }
  return <span className="text-xs text-slate-400">Não verificada</span>;
}

export function AdminUsersView({
  currentAdminUid,
  initialTab = 'users',
}: AdminUsersViewProps) {
  const [activeTab, setActiveTab] = useState<'users' | 'sockpuppets'>(initialTab);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [articles, setArticles] = useState<WikiArticle[]>([]);
  const [userPages, setUserPages] = useState<UserWikiPage[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfile | null>(null);

  // Estado do Modal de Verificação de Conta & Fantoches
  const [verifyTargetUser, setVerifyTargetUser] = useState<UserProfile | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<AccountVerificationStatus>('unverified');
  const [verifyMasterUid, setVerifyMasterUid] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifySuspend, setVerifySuspend] = useState(false);
  const [verifySaving, setVerifySaving] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const refreshUsersOnly = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadAllUsersAndAdmins();
      setUsers(data.users);
      setAdmins(data.admins);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAudit = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadSockpuppetAuditData();
      setUsers(data.users);
      setAdmins(data.admins);
      setArticles(data.articles);
      setUserPages(data.userPages);
      setAuditLoaded(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshCurrent = useCallback(async () => {
    if (activeTab === 'sockpuppets' || auditLoaded) {
      await refreshAudit();
    } else {
      await refreshUsersOnly();
    }
  }, [activeTab, auditLoaded, refreshAudit, refreshUsersOnly]);

  useEffect(() => {
    if (activeTab === 'sockpuppets' && !auditLoaded) {
      void refreshAudit();
    } else if (users.length === 0 && !auditLoaded) {
      void refreshUsersOnly();
    }
  }, [activeTab, auditLoaded, users.length, refreshAudit, refreshUsersOnly]);

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const isUserAdmin = useCallback(
    (u: UserProfile) =>
      u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() || adminUidSet.has(u.uid),
    [adminUidSet]
  );

  const isBootstrapped = (u: UserProfile) =>
    u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const sockpuppetReport = useMemo(() => {
    if (!auditLoaded) return null;
    return analyzeSockpuppets(users, articles, userPages);
  }, [auditLoaded, users, articles, userPages]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && u.status !== 'active') return false;
      if (filter === 'suspended' && u.status !== 'suspended') return false;
      if (filter === 'admins' && !isUserAdmin(u)) return false;
      if (
        filter === 'sockpuppet-alert' &&
        u.verificationStatus !== 'suspect' &&
        u.verificationStatus !== 'sockpuppet'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, filter, searchQuery, isUserAdmin]);

  const filteredPairs = useMemo(() => {
    if (!sockpuppetReport) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sockpuppetReport.pairs;
    return sockpuppetReport.pairs.filter(
      (p) =>
        p.userA.displayName.toLowerCase().includes(q) ||
        p.userA.email.toLowerCase().includes(q) ||
        p.userB.displayName.toLowerCase().includes(q) ||
        p.userB.email.toLowerCase().includes(q) ||
        p.signals.some((s) => s.label.toLowerCase().includes(q))
    );
  }, [sockpuppetReport, searchQuery]);

  const sortedAuditUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter((u) => {
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
    if (!sockpuppetReport) return list;
    return [...list].sort((a, b) => {
      const scoreA = sockpuppetReport.byUid[a.uid]?.riskScore || 0;
      const scoreB = sockpuppetReport.byUid[b.uid]?.riskScore || 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.displayName.localeCompare(b.displayName, 'pt-BR');
    });
  }, [users, searchQuery, sockpuppetReport]);

  const openVerificationModal = (
    target: UserProfile,
    preset?: { status?: AccountVerificationStatus; masterUid?: string }
  ) => {
    setVerifyTargetUser(target);
    const nextStatus = preset?.status || target.verificationStatus || 'unverified';
    setVerifyStatus(nextStatus);
    setVerifyMasterUid(preset?.masterUid ?? target.sockpuppetMasterUid ?? '');
    setVerifyNote(target.verificationNote || '');
    setVerifySuspend(
      target.status === 'suspended' ||
        (preset?.status === 'sockpuppet' &&
          !isBootstrapped(target) &&
          target.uid !== currentAdminUid)
    );
    setVerifyError(null);
  };

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTargetUser) return;
    setVerifySaving(true);
    setVerifyError(null);

    const canChangeSuspension =
      !isBootstrapped(verifyTargetUser) && verifyTargetUser.uid !== currentAdminUid;

    try {
      await updateUserVerification({
        targetUid: verifyTargetUser.uid,
        adminUid: currentAdminUid,
        verificationStatus: verifyStatus,
        sockpuppetMasterUid:
          verifyStatus === 'suspect' || verifyStatus === 'sockpuppet'
            ? verifyMasterUid
            : undefined,
        verificationNote: verifyNote,
        suspendAccount: canChangeSuspension ? verifySuspend : undefined,
      });
      setVerifyTargetUser(null);
      await refreshCurrent();
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Erro ao salvar verificação da conta.'
      );
    } finally {
      setVerifySaving(false);
    }
  };

  const handleToggleAdmin = async (target: UserProfile) => {
    if (isBootstrapped(target)) return;
    setBusyUid(target.uid);
    try {
      if (adminUidSet.has(target.uid)) {
        await revokeAdminAccess(target.uid);
      } else {
        await grantAdminAccess(target, currentAdminUid);
      }
      await refreshCurrent();
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStatus = async (target: UserProfile) => {
    if (isBootstrapped(target) || target.uid === currentAdminUid) return;
    setBusyUid(target.uid);
    try {
      await updateUserStatus(target.uid, target.status === 'active' ? 'suspended' : 'active');
      await refreshCurrent();
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    const target = confirmDeleteUser;
    setConfirmDeleteUser(null);
    setBusyUid(target.uid);
    try {
      if (adminUidSet.has(target.uid)) {
        await revokeAdminAccess(target.uid);
      }
      await deleteUserProfileDoc(target.uid);
      await refreshCurrent();
    } finally {
      setBusyUid(null);
    }
  };

  const flaggedCount = users.filter(
    (u) => u.verificationStatus === 'suspect' || u.verificationStatus === 'sockpuppet'
  ).length;
  const verifiedCount = users.filter((u) => u.verificationStatus === 'verified').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Header & Controls */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              {activeTab === 'sockpuppets' ? (
                <ScanSearch className="w-5 h-5 text-[#0067C0]" />
              ) : (
                <Users className="w-5 h-5 text-[#0067C0]" />
              )}
              <h1 className="font-display text-lg font-semibold text-slate-900">
                {activeTab === 'sockpuppets'
                  ? 'Verificação de Contas e Fantoches'
                  : 'Gerenciamento de Usuários'}
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {users.length} contas registradas · {users.filter((u) => isUserAdmin(u)).length}{' '}
              administradores · {flaggedCount} suspeitas/fantoches ·{' '}
              {users.filter((u) => u.status === 'suspended').length} suspensos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nome, e-mail ou UID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded focus:outline-none focus:border-[#0067C0] focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={refreshCurrent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                activeTab === 'users'
                  ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Contas Registradas</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sockpuppets')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                activeTab === 'sockpuppets'
                  ? 'bg-[#E5F1FB] border-[#99C7EC] text-[#004E98]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>Verificação de Fantoches</span>
            </button>
          </div>

          {activeTab === 'users' && (
            <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-0.5 rounded">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'active', label: 'Ativos' },
                  { id: 'suspended', label: 'Suspensos' },
                  { id: 'admins', label: 'Admins' },
                  { id: 'sockpuppet-alert', label: 'Suspeitas / Fantoches' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    filter === tab.id ? 'bg-white text-slate-900' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      {activeTab === 'users' ? (
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Carregando usuários do Firebase...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Nenhum usuário encontrado para o filtro selecionado.
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs font-medium text-slate-500">
                <tr>
                  <th className="py-2.5 pl-6 pr-3 font-medium">Usuário</th>
                  <th className="py-2.5 px-3 font-medium">E-mail Google</th>
                  <th className="py-2.5 px-3 font-medium">Perfil</th>
                  <th className="py-2.5 px-3 font-medium">Verificação</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium hidden md:table-cell">Cadastro</th>
                  <th className="py-2.5 pl-2 pr-6 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.map((u) => {
                  const isAdm = isUserAdmin(u);
                  const isRootAdm = isBootstrapped(u);
                  const isBusy = busyUid === u.uid;
                  const masterUser = u.sockpuppetMasterUid
                    ? userMap.get(u.sockpuppetMasterUid)
                    : undefined;
                  return (
                    <tr key={u.uid} className="h-12 hover:bg-slate-50">
                      <td className="py-2 pl-6 pr-3">
                        <div className="flex items-center gap-2.5">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.displayName}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full border border-slate-200 object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-[#EFF6FC] border border-[#CFE4F7] text-[#0067C0] text-xs font-semibold flex items-center justify-center shrink-0">
                              {u.displayName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900 truncate block max-w-[180px]">
                              {u.displayName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 truncate block max-w-[180px]">
                              {u.uid}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600">{u.email}</td>
                      <td className="py-2 px-3 text-xs font-medium">
                        {isRootAdm ? (
                          <span className="text-[#0067C0]">Admin Principal</span>
                        ) : isAdm ? (
                          <span className="text-[#0067C0]">Administrador</span>
                        ) : (
                          <span className="text-slate-600">Usuário</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <VerificationLabel
                          status={u.verificationStatus}
                          masterName={masterUser?.displayName || u.sockpuppetMasterUid}
                        />
                      </td>
                      <td className="py-2 px-3 text-xs">
                        {u.status === 'suspended' ? (
                          <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                            <Ban className="w-3.5 h-3.5" />
                            <span>Suspenso</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ativo</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-500 font-mono tabular-nums hidden md:table-cell">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-2 pl-2 pr-6 text-right whitespace-nowrap">
                        {isRootAdm ? (
                          <span className="text-[11px] text-slate-400">Protegido</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openVerificationModal(u)}
                              title="Verificar conta e checar fantoches"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#004E98] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E5F1FB] rounded cursor-pointer disabled:opacity-50"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Verificar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleAdmin(u)}
                              title={isAdm ? 'Remover Administrador' : 'Promover a Administrador'}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer disabled:opacity-50"
                            >
                              {isAdm ? (
                                <>
                                  <ShieldOff className="w-3.5 h-3.5 text-amber-700" />
                                  <span>Remover Admin</span>
                                </>
                              ) : (
                                <>
                                  <Shield className="w-3.5 h-3.5 text-[#0067C0]" />
                                  <span>Tornar Admin</span>
                                </>
                              )}
                            </button>

                            {u.uid !== currentAdminUid && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleStatus(u)}
                                  className={`px-2.5 py-1 text-xs font-medium border rounded cursor-pointer disabled:opacity-50 ${
                                    u.status === 'active'
                                      ? 'text-amber-800 border-amber-200 bg-amber-50 hover:bg-amber-100'
                                      : 'text-emerald-800 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                                  }`}
                                >
                                  {u.status === 'active' ? 'Suspender' : 'Reativar'}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteUser(u)}
                                  title="Excluir registro do usuário"
                                  className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* Aba de Verificação de Fantoches */
        <div className="flex-1 overflow-auto p-6 space-y-6 bg-[#F8FAFC]">
          {loading || !sockpuppetReport ? (
            <div className="text-xs text-slate-500">
              Analisando contas, e-mails canônicos, datas de cadastro e conteúdo na Wiki...
            </div>
          ) : (
            <>
              {/* Métricas da Auditoria */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded p-3.5">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                    Contas Analisadas
                  </div>
                  <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {users.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded p-3.5">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                    Pares com Indícios
                  </div>
                  <div className="text-xl font-semibold text-amber-700 mt-1 tabular-nums">
                    {sockpuppetReport.pairs.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded p-3.5">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                    Suspeitas / Fantoches
                  </div>
                  <div className="text-xl font-semibold text-red-700 mt-1 tabular-nums">
                    {flaggedCount}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded p-3.5">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                    Contas Verificadas
                  </div>
                  <div className="text-xl font-semibold text-emerald-700 mt-1 tabular-nums">
                    {verifiedCount}
                  </div>
                </div>
              </div>

              {/* Pares Correlacionados */}
              <section className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-[#F3F5F8] flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Pares Correlacionados (Indícios de Fantoches)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cruzamento de e-mail canônico Google (+alias/pontos), avatar idêntico, nomes correlatos, janela de criação e sobreposição textual.
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0">
                    {filteredPairs.length} {filteredPairs.length === 1 ? 'par' : 'pares'}
                  </span>
                </div>

                {filteredPairs.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">
                    Nenhuma correlação suspeita automática detectada entre as contas registradas.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {filteredPairs.map((pair) => {
                      const aProtected = isBootstrapped(pair.userA);
                      const bProtected = isBootstrapped(pair.userB);
                      return (
                        <div key={pair.id} className="p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex flex-wrap items-center gap-3">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {pair.userA.displayName}
                                </span>
                                <span className="text-xs text-slate-500">{pair.userA.email}</span>
                              </div>
                              <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {pair.userB.displayName}
                                </span>
                                <span className="text-xs text-slate-500">{pair.userB.email}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <span
                                  className={`text-xs font-semibold tabular-nums ${
                                    pair.score >= 60
                                      ? 'text-red-700'
                                      : pair.score >= 35
                                      ? 'text-amber-700'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  Correlação {pair.score}%
                                </span>
                              </div>

                              {!aProtected && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openVerificationModal(pair.userA, {
                                      status: pair.score >= 60 ? 'sockpuppet' : 'suspect',
                                      masterUid: pair.userB.uid,
                                    })
                                  }
                                  className="px-2.5 py-1 text-xs font-medium text-[#004E98] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E5F1FB] rounded cursor-pointer"
                                >
                                  Marcar {pair.userA.displayName.split(' ')[0]}
                                </button>
                              )}
                              {!bProtected && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openVerificationModal(pair.userB, {
                                      status: pair.score >= 60 ? 'sockpuppet' : 'suspect',
                                      masterUid: pair.userA.uid,
                                    })
                                  }
                                  className="px-2.5 py-1 text-xs font-medium text-[#004E98] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E5F1FB] rounded cursor-pointer"
                                >
                                  Marcar {pair.userB.displayName.split(' ')[0]}
                                </button>
                              )}
                            </div>
                          </div>

                          <ul className="space-y-1 pl-1">
                            {pair.signals.map((sig, idx) => (
                              <li
                                key={`${pair.id}-${sig.code}-${idx}`}
                                className="text-xs text-slate-600 flex items-start gap-2"
                              >
                                <span
                                  className={`font-semibold shrink-0 ${
                                    sig.severity === 'high'
                                      ? 'text-red-700'
                                      : sig.severity === 'medium'
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  • {sig.label}:
                                </span>
                                <span>{sig.detail}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Avaliação por Conta */}
              <section className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-[#F3F5F8] flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Avaliação Individual por Conta
                  </h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {sortedAuditUsers.length} contas
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-white">
                      <tr>
                        <th className="py-2.5 pl-4 pr-3 font-medium">Conta</th>
                        <th className="py-2.5 px-3 font-medium">Produção na Wiki</th>
                        <th className="py-2.5 px-3 font-medium">Índice / Sinais</th>
                        <th className="py-2.5 px-3 font-medium">Verificação</th>
                        <th className="py-2.5 px-3 font-medium">Observação Admin</th>
                        <th className="py-2.5 pl-2 pr-4 font-medium text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {sortedAuditUsers.map((u) => {
                        const summary = sockpuppetReport.byUid[u.uid];
                        const risk = summary?.riskScore || 0;
                        const masterUser = u.sockpuppetMasterUid
                          ? userMap.get(u.sockpuppetMasterUid)
                          : undefined;
                        return (
                          <tr key={`audit-${u.uid}`} className="hover:bg-slate-50">
                            <td className="py-2.5 pl-4 pr-3">
                              <div className="font-medium text-slate-900">{u.displayName}</div>
                              <div className="text-[11px] text-slate-500">{u.email}</div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                              {summary?.articleCount || 0} artigos · {summary?.userPageCount || 0} páginas
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-semibold tabular-nums ${
                                    risk >= 60
                                      ? 'text-red-700'
                                      : risk >= 30
                                      ? 'text-amber-700'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  {risk}%
                                </span>
                                <span className="text-slate-500 truncate max-w-[240px]">
                                  {summary && summary.topSignals.length > 0
                                    ? summary.topSignals.join(' · ')
                                    : 'Sem indícios cruzados'}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <VerificationLabel
                                status={u.verificationStatus}
                                masterName={masterUser?.displayName || u.sockpuppetMasterUid}
                              />
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 max-w-[220px] truncate">
                              {u.verificationNote || '—'}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                              {isBootstrapped(u) ? (
                                <span className="text-[11px] text-slate-400">Protegido</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openVerificationModal(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#004E98] bg-[#EFF6FC] border border-[#CFE4F7] hover:bg-[#E5F1FB] rounded cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Verificar</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* Modal de Verificação de Conta & Fantoches */}
      {verifyTargetUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveVerification}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Verificar Conta &amp; Fantoches
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {verifyTargetUser.displayName} ({verifyTargetUser.email})
              </p>
            </div>

            {verifyError && (
              <div className="p-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded">
                {verifyError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Classificação da Verificação
              </label>
              <select
                value={verifyStatus}
                onChange={(e) =>
                  setVerifyStatus(e.target.value as AccountVerificationStatus)
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
              >
                <option value="unverified">Não verificada</option>
                <option value="verified">Conta Verificada (Legítima)</option>
                <option value="suspect">Suspeita de Fantoche</option>
                <option value="sockpuppet">Fantoche Confirmado</option>
              </select>
            </div>

            {(verifyStatus === 'suspect' || verifyStatus === 'sockpuppet') && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Conta Principal Associada (opcional)
                </label>
                <select
                  value={verifyMasterUid}
                  onChange={(e) => setVerifyMasterUid(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
                >
                  <option value="">Sem vínculo específico</option>
                  {users
                    .filter((candidate) => candidate.uid !== verifyTargetUser.uid)
                    .map((candidate) => (
                      <option key={candidate.uid} value={candidate.uid}>
                        {candidate.displayName} ({candidate.email})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700">
                  Nota Administrativa da Verificação
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {verifyNote.length}/{MAX_VERIFICATION_NOTE_LEN}
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={MAX_VERIFICATION_NOTE_LEN}
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Ex.: Mesmo padrão de e-mail +alias e textos duplicados..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-[#0067C0] resize-none"
              />
            </div>

            {!isBootstrapped(verifyTargetUser) &&
              verifyTargetUser.uid !== currentAdminUid && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={verifySuspend}
                    onChange={(e) => setVerifySuspend(e.target.checked)}
                    className="rounded border-slate-300 text-[#0067C0] focus:ring-[#0067C0]"
                  />
                  <span>Suspender acesso desta conta na Wiki</span>
                </label>
              )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={verifySaving}
                onClick={() => setVerifyTargetUser(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={verifySaving}
                className="px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0055A0] rounded cursor-pointer disabled:opacity-50"
              >
                {verifySaving ? 'Salvando...' : 'Salvar Verificação'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation */}
      {confirmDeleteUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
              Excluir registro de usuário?
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              Deseja remover o perfil de{' '}
              <span className="font-semibold">{confirmDeleteUser.displayName}</span> (
              {confirmDeleteUser.email}) do banco de usuários?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                className="px-4 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer"
              >
                Excluir registro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
