import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Users,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import {
  deleteUserProfileDoc,
  grantAdminAccess,
  loadAllUsersAndAdmins,
  revokeAdminAccess,
  updateUserStatus,
} from '../lib/adminService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type AdminRecord,
  type UserProfile,
} from '../types/wiki';

interface AdminUsersViewProps {
  currentAdminUid: string;
}

type UserFilter = 'all' | 'active' | 'suspended' | 'admins';

function formatShortDate(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(ts.toDate());
}

export function AdminUsersView({ currentAdminUid }: AdminUsersViewProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfile | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadAllUsersAndAdmins();
      setUsers(data.users);
      setAdmins(data.admins);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const isUserAdmin = (u: UserProfile) =>
    u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() || adminUidSet.has(u.uid);

  const isBootstrapped = (u: UserProfile) =>
    u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && u.status !== 'active') return false;
      if (filter === 'suspended' && u.status !== 'suspended') return false;
      if (filter === 'admins' && !isUserAdmin(u)) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, filter, searchQuery, adminUidSet]);

  const handleToggleAdmin = async (target: UserProfile) => {
    if (isBootstrapped(target)) return;
    setBusyUid(target.uid);
    try {
      if (adminUidSet.has(target.uid)) {
        await revokeAdminAccess(target.uid);
      } else {
        await grantAdminAccess(target, currentAdminUid);
      }
      await refresh();
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStatus = async (target: UserProfile) => {
    if (isBootstrapped(target) || target.uid === currentAdminUid) return;
    setBusyUid(target.uid);
    try {
      await updateUserStatus(target.uid, target.status === 'active' ? 'suspended' : 'active');
      await refresh();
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
      await refresh();
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
      {/* Header & Controls */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0067C0]" />
            <h1 className="font-display text-lg font-semibold text-slate-900">
              Gerenciamento de Usuários
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {users.length} contas registradas · {users.filter((u) => isUserAdmin(u)).length}{' '}
            administradores · {users.filter((u) => u.status === 'suspended').length} suspensos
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

          <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'active', label: 'Ativos' },
                { id: 'suspended', label: 'Suspensos' },
                { id: 'admins', label: 'Admins' },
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

          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Users Table */}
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
                <th className="py-2.5 px-3 font-medium hidden lg:table-cell">UID</th>
                <th className="py-2.5 px-3 font-medium">Perfil</th>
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
                        <span className="font-medium text-slate-900 truncate max-w-[180px]">
                          {u.displayName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600">{u.email}</td>
                    <td className="py-2 px-3 text-[11px] font-mono text-slate-400 hidden lg:table-cell">
                      {u.uid}
                    </td>
                    <td className="py-2 px-3 text-xs font-medium">
                      {isRootAdm ? (
                        <span className="text-[#0067C0]">Admin Principal</span>
                      ) : isAdm ? (
                        <span className="text-[#0067C0]">Administrador</span>
                      ) : (
                        <span className="text-slate-600">Usuário</span>
                      )}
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
