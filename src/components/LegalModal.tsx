import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';

export type LegalTab = 'privacy' | 'terms' | 'cookies';

interface LegalModalProps {
  initialTab?: LegalTab;
  onClose: () => void;
}

export function LegalModal({ initialTab = 'privacy', onClose }: LegalModalProps) {
  const [tab, setTab] = useState<LegalTab>(initialTab);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Informações Legais e Privacidade"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0067C0]" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Privacidade, LGPD &amp; Termos de Uso
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela legal"
            className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2 border-b border-slate-200 bg-white flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'privacy' ? 'bg-[#EFF6FC] text-[#004E98]' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Privacidade (LGPD / GDPR)
          </button>
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'terms' ? 'bg-[#EFF6FC] text-[#004E98]' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Termos de Uso
          </button>
          <button
            type="button"
            onClick={() => setTab('cookies')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'cookies' ? 'bg-[#EFF6FC] text-[#004E98]' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Sessão &amp; Armazenamento
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-sm text-slate-700 leading-relaxed space-y-4">
          {tab === 'privacy' && (
            <>
              <p>
                O <strong>WikiExplorer</strong> utiliza exclusivamente autenticação Google e armazena
                pastas, artigos, histórico de revisões e páginas de usuário no Firebase Firestore.
              </p>
              <p>
                Em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong>, o{' '}
                <strong>GDPR</strong> e o <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong>,
                você pode a qualquer momento:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Portabilidade:</strong> exportar seus dados pessoais, páginas e artigos em
                  formato JSON na sua Página Pessoal.
                </li>
                <li>
                  <strong>Eliminação de Conta:</strong> apagar seu registro de perfil privado e
                  encerrar sua conta diretamente nas configurações da sua Página Pessoal.
                </li>
              </ul>
            </>
          )}

          {tab === 'terms' && (
            <>
              <p>
                O WikiExplorer é um ambiente leve para organização de conhecimento em pastas no
                estilo Explorador de Arquivos com sintaxe Wikidot.
              </p>
              <p>
                Artigos protegidos por administradores não podem ser alterados ou removidos por
                usuários comuns. Cada edição gera um registro de revisão restaurável no histórico.
              </p>
            </>
          )}

          {tab === 'cookies' && (
            <>
              <p>
                O aplicativo não utiliza rastreadores de terceiros nem cookies publicitários. Apenas
                armazenamento essencial do Firebase Auth é utilizado para manter sua sessão Google
                autenticada com segurança.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
