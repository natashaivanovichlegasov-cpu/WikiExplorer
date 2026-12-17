import { lazy, Suspense, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { BookOpen, FolderTree, FileText, History, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

const LegalModal = lazy(() =>
  import('./LegalModal').then((m) => ({ default: m.LegalModal }))
);

export function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user')) {
        setErrorMessage('O login foi cancelado antes de ser concluído.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMessage('O navegador bloqueou a janela de login. Permita pop-ups para continuar.');
      } else {
        setErrorMessage('Não foi possível entrar com a conta Google. Tente novamente.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F8] flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          WikiExplorer
        </span>
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
          Base de Conhecimento Pessoal
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#0067C0] mb-3">
                Simplicidade do Wikidot · Árvore estilo Explorador de Arquivos
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 mb-4 text-balance">
                Sua Wiki organizada em pastas, direto no navegador.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-8 max-w-[60ch]">
                Escreva artigos com a leveza da sintaxe Wikidot, conecte páginas com links internos e navegue por todo o seu acervo em uma estrutura familiar de pastas e arquivos sincronizada no Firebase.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
              <div>
                <FolderTree className="w-5 h-5 text-[#0067C0] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900 mb-1">Árvore de Pastas</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pastas aninhadas, Acesso Rápido e visualização em Detalhes ou Grade.
                </p>
              </div>
              <div>
                <FileText className="w-5 h-5 text-[#0067C0] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900 mb-1">Sintaxe Wikidot</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Títulos, tabelas, notas, código e links internos com colchetes triplos.
                </p>
              </div>
              <div>
                <History className="w-5 h-5 text-[#0067C0] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900 mb-1">Histórico Seguro</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cada edição salva uma revisão restaurável e comparável no banco Firestore.
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-8 flex flex-col justify-center">
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FC] border border-[#CFE4F7] flex items-center justify-center text-[#0067C0] mb-5">
              <BookOpen className="w-5 h-5" />
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
              Entrar na sua Wiki
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Autentique-se exclusivamente com sua conta Google para acessar ou criar suas pastas e artigos no Firebase.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="mb-5 p-3 rounded border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] disabled:opacity-60 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0067C0]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>

            <p className="mt-5 text-xs text-slate-500 leading-relaxed">
              Seus artigos e pastas ficam protegidos por regras de segurança vinculadas ao seu usuário autenticado.
            </p>
          </section>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-slate-200 bg-white text-xs text-slate-600 leading-relaxed">
        <p className="max-w-5xl mx-auto text-center">
          WikiExplorer é um projeto realizado por &quot;Natasha Ivanovich Legasov&quot; para protótipos de Wikis alternativas a MediaWiki, com parceria ao ecossistema WazzimaGiygg. Projeto com aprimorament contínuo, confira as atualizações no GitHub e também em plataformas como Vercel. Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!
          {' · '}
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="text-[#0067C0] hover:underline font-medium cursor-pointer"
          >
            Privacidade &amp; LGPD
          </button>
        </p>
      </footer>

      {legalOpen && (
        <Suspense fallback={null}>
          <LegalModal onClose={() => setLegalOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
