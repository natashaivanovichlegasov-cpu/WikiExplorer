import { useState } from 'react';
import { LogOut, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  LGPD_DPO_NAME,
  LGPD_POLICY_VERSION,
  type UserProfile,
} from '../types/wiki';
import { deletePersonalAccountData, updateLgpdConsent } from '../lib/wikiService';

interface LgpdConsentModalProps {
  user: User;
  profile: UserProfile;
  onConsentAccepted: (updated: UserProfile) => void;
  onOpenLegal: (tab: 'privacy' | 'dpo') => void;
  onSignOut: () => void;
}

export function LgpdConsentModal({
  user,
  profile,
  onConsentAccepted,
  onOpenLegal,
  onSignOut,
}: LgpdConsentModalProps) {
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wasRevoked = Boolean(profile.lgpdConsentRevokedAt);

  const handleAccept = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await updateLgpdConsent(user.uid, true);
      onConsentAccepted(
        updated || {
          ...profile,
          lgpdConsentAccepted: true,
          lgpdConsentVersion: LGPD_POLICY_VERSION,
        }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao registrar consentimento LGPD.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deletePersonalAccountData(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir conta e dados.');
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Consentimento LGPD"
      className="fixed inset-0 z-40 bg-slate-900/45 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded bg-[#EFF6FC] border border-[#CFE4F7] flex items-center justify-center text-[#0067C0] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {wasRevoked
                ? 'Consentimento LGPD Revogado'
                : 'Termo de Consentimento — LGPD (Lei nº 13.709/2018)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Política versão {LGPD_POLICY_VERSION} · Controlador / DPO: {LGPD_DPO_NAME}
            </p>
          </div>
        </div>

        <div className="text-xs text-slate-700 leading-relaxed space-y-2.5 bg-[#F8FAFC] border border-slate-200 rounded p-3.5">
          <p>
            Para manter suas pastas, artigos e páginas pessoais no <strong>WikiExplorer</strong>,
            precisamos do seu consentimento expresso (Art. 7º, I e Art. 8º da LGPD) para tratar:
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li>
              <strong>Dados de identificação Google:</strong> nome ({profile.displayName}), e-mail (
              {profile.email}) e UID, além da foto opcional (que você pode remover a qualquer
              momento).
            </li>
            <li>
              <strong>Conteúdo autoral:</strong> artigos, pastas, revisões e mensagens de discussão
              armazenados exclusivamente sob suas permissões no Firestore.
            </li>
          </ul>
          <p className="text-slate-600">
            A qualquer momento você poderá acessar, retificar, exportar em JSON ou excluir
            integralmente sua conta em <em>Minha Página Pessoal</em>, ou contatar o DPO em{' '}
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>.
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="text-[#0067C0] hover:underline font-medium cursor-pointer"
            >
              Ler Política LGPD
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('dpo')}
              className="text-[#0067C0] hover:underline font-medium cursor-pointer"
            >
              Encarregado (DPO)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSignOut}
              disabled={saving || deleting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
            <button
              type="button"
              onClick={handleAccept}
              disabled={saving || deleting}
              className="px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0055A0] rounded cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Registrando...' : 'Aceitar e Continuar'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-[11px] text-red-700 hover:underline cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Não concordo e desejo excluir todos os meus dados da conta (Art. 18º, VI)</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-red-50 border border-red-200 rounded text-xs">
              <span className="text-red-900 font-medium">
                Apagar permanentemente conta, pastas, artigos e páginas?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-700 text-white rounded hover:bg-red-800 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{deleting ? 'Excluindo...' : 'Confirmar Exclusão'}</span>
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 text-slate-700 hover:underline cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
