import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  LGPD_DPO_NAME,
  LGPD_POLICY_VERSION,
} from '../types/wiki';

export type LegalTab = 'privacy' | 'dpo' | 'terms' | 'cookies';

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
      aria-label="Informações Legais e Privacidade LGPD"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0067C0]" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Privacidade, LGPD &amp; Termos de Uso
              </h2>
              <p className="text-[11px] text-slate-500">
                Política versão {LGPD_POLICY_VERSION} · Lei nº 13.709/2018 (LGPD)
              </p>
            </div>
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

        <div className="px-5 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'privacy'
                ? 'bg-[#EFF6FC] text-[#004E98]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Privacidade (LGPD)
          </button>
          <button
            type="button"
            onClick={() => setTab('dpo')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'dpo'
                ? 'bg-[#EFF6FC] text-[#004E98]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Controlador &amp; DPO (Art. 41º)
          </button>
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'terms'
                ? 'bg-[#EFF6FC] text-[#004E98]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Termos de Uso
          </button>
          <button
            type="button"
            onClick={() => setTab('cookies')}
            className={`px-3 py-1.5 rounded font-medium cursor-pointer ${
              tab === 'cookies'
                ? 'bg-[#EFF6FC] text-[#004E98]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Sessão &amp; Armazenamento
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-sm text-slate-700 leading-relaxed space-y-4">
          {tab === 'privacy' && (
            <>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  1. Dados Coletados e Princípio da Minimização (Art. 6º III)
                </h3>
                <p>
                  O <strong>WikiExplorer</strong> utiliza exclusivamente autenticação Google e trata
                  apenas os dados estritamente necessários ao funcionamento da Wiki: identificador
                  único da conta (UID), nome de exibição, endereço de e-mail Google, URL opcional de
                  foto de perfil, registro de consentimento LGPD e os conteúdos que você próprio
                  criar (pastas, artigos, revisões e páginas de usuário/discussão).
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  2. Finalidade e Bases Legais (Art. 7º da LGPD)
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong>Consentimento explícito (Art. 7º, I):</strong> autorização clara do
                    titular registrada com data e versão da política no primeiro acesso ou via painel
                    de privacidade.
                  </li>
                  <li>
                    <strong>Execução do serviço solicitado (Art. 7º, V):</strong> sincronização das
                    suas pastas, artigos, revisões e páginas no Firebase Firestore.
                  </li>
                  <li>
                    <strong>Segurança e prevenção a abusos (Art. 7º, II e IX):</strong> regras de
                    acesso vinculadas ao UID autenticado e auditoria administrativa contra contas
                    duplicadas/fantoches.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  3. Seus Direitos como Titular (Art. 18º da LGPD)
                </h3>
                <p className="mb-2">
                  Na sua <strong>Página Pessoal → Central de Privacidade LGPD</strong>, você pode
                  exercer diretamente e sem custos:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong>Confirmação e Acesso (Art. 18º, I e II):</strong> visualizar exatamente
                    quais dados cadastrais e conteúdos estão armazenados na sua conta.
                  </li>
                  <li>
                    <strong>Retificação e Minimização (Art. 18º, III e IV):</strong> corrigir seu
                    nome de exibição, remover a foto de perfil armazenada e definir se suas páginas
                    pessoal e de discussão são públicas ou privadas.
                  </li>
                  <li>
                    <strong>Portabilidade (Art. 18º, V):</strong> exportar todos os seus dados,
                    consentimento, páginas, mensagens, pastas e artigos em arquivo JSON estruturado.
                  </li>
                  <li>
                    <strong>Eliminação Completa (Art. 18º, VI):</strong> excluir seu perfil,
                    pastas, artigos desbloqueados, revisões, páginas e encerrar sua conta Firebase.
                  </li>
                  <li>
                    <strong>Revogação do Consentimento (Art. 18º, IX):</strong> revogar o
                    consentimento a qualquer momento, com orientação clara sobre a interrupção do
                    uso persistente da plataforma.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  4. Segurança e Não Compartilhamento Comercial (Art. 46º)
                </h3>
                <p>
                  Seus dados privados (e-mail, UID e status de consentimento) não são comercializados
                  nem compartilhados com anunciantes ou terceiros. O acesso ao banco Firebase é
                  protegido por regras de segurança vinculadas ao usuário autenticado.
                </p>
              </div>
            </>
          )}

          {tab === 'dpo' && (
            <>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  Controlador e Encarregado pelo Tratamento de Dados (DPO — Art. 41º)
                </h3>
                <p>
                  Em atendimento ao Art. 41º da Lei nº 13.709/2018 (LGPD), o controlador e canal do
                  Encarregado pelo Tratamento de Dados Pessoais (DPO) do projeto{' '}
                  <strong>WikiExplorer</strong> é:
                </p>
              </div>

              <div className="p-4 rounded border border-slate-200 bg-[#F8FAFC] space-y-1.5 text-xs">
                <p>
                  <strong>Encarregado (DPO):</strong> {LGPD_DPO_NAME}
                </p>
                <p>
                  <strong>E-mail de contato para solicitações LGPD:</strong>{' '}
                  <span className="font-mono text-slate-800">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
                </p>
                <p>
                  <strong>Canal interno na Wiki:</strong> Página de Discussão do administrador ou
                  seção <em>Páginas da Comunidade</em>.
                </p>
                <p>
                  <strong>Prazo de atendimento (Art. 19º LGPD):</strong> confirmação imediata pelo
                  painel de autoatendimento ou resposta completa em até 15 dias corridos.
                </p>
              </div>

              <p className="text-xs text-slate-600">
                Você também pode apresentar petição à Autoridade Nacional de Proteção de Dados (ANPD)
                caso entenda que alguma solicitação não foi atendida conforme a legislação vigente.
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <p>
                O <strong>WikiExplorer</strong> é um ambiente leve para organização de conhecimento em
                pastas no estilo Explorador de Arquivos com sintaxe Wikidot.
              </p>
              <p>
                Artigos protegidos por administradores não podem ser alterados ou removidos por
                usuários comuns. Cada edição gera um registro de revisão restaurável no histórico.
              </p>
              <p>
                O uso de contas múltiplas para manipulação ou evasão de bloqueios (fantoches) está
                sujeito à verificação administrativa e suspensão de acesso.
              </p>
            </>
          )}

          {tab === 'cookies' && (
            <>
              <p>
                O aplicativo <strong>não utiliza</strong> cookies publicitários, scripts de
                rastreamento comportamental ou serviços de analytics de terceiros.
              </p>
              <p>
                São utilizados apenas recursos técnicos estritamente necessários:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Firebase Auth (Armazenamento de Sessão):</strong> mantém sua autenticação
                  Google ativa e segura no navegador.
                </li>
                <li>
                  <strong>Preferência local técnica (`localStorage`):</strong> registra apenas se o
                  aviso informativo de armazenamento essencial foi dispensado neste navegador, sem
                  armazenar senhas ou perfis de rastreamento.
                </li>
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
