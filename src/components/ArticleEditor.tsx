import { useDeferredValue, useRef, useState } from 'react';
import {
  AlignCenter,
  Bold,
  Bot,
  Code,
  Columns2,
  Eye,
  Heading1,
  Heading2,
  Image as ImageIcon,
  Info,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  Save,
  Table,
  Tag,
  X,
} from 'lucide-react';
import {
  applyBotPredefinicao,
  verifyArticleWithBot,
  type BotVerificationResult,
} from '../lib/articleBot';
import {
  WIKI_TEMPLATE_PRESETS,
  type TemplateScope,
} from '../lib/wikiTemplates';
import {
  MAX_CONTENT_LEN,
  MAX_SLUG_LEN,
  MAX_SUMMARY_LEN,
  MAX_TITLE_LEN,
  sanitizeTags,
  slugify,
  type WikiArticle,
  type WikiFolder,
} from '../types/wiki';
import { WikidotRenderer } from './WikidotRenderer';

interface ArticleEditorProps {
  mode: 'create' | 'edit';
  initialTitle?: string;
  initialSlug?: string;
  initialFolderId: string;
  initialContent?: string;
  initialTags?: string[];
  folders: WikiFolder[];
  articles: WikiArticle[];
  onSave: (payload: {
    title: string;
    slug: string;
    folderId: string;
    content: string;
    tags: string[];
    summary: string;
  }) => Promise<void>;
  onCancel: () => void;
}

export function ArticleEditor({
  mode,
  initialTitle = '',
  initialSlug = '',
  initialFolderId,
  initialContent = '',
  initialTags = [],
  folders,
  articles,
  onSave,
  onCancel,
}: ArticleEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState(initialSlug);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(mode === 'edit' || Boolean(initialSlug));
  const [folderId, setFolderId] = useState(initialFolderId);
  const [tagsInput, setTagsInput] = useState(initialTags.join(', '));
  const [content, setContent] = useState(initialContent);
  const deferredContent = useDeferredValue(content);
  const [summary, setSummary] = useState('');
  const [previewMode, setPreviewMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<'all' | TemplateScope>('all');
  const [autoBotCheck, setAutoBotCheck] = useState(true);
  const [botDraftReport, setBotDraftReport] = useState<BotVerificationResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleTitleChange = (val: string) => {
    setTitle(val.slice(0, MAX_TITLE_LEN));
    if (!slugManuallyEdited) {
      setSlug(slugify(val));
    }
  };

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${before}${placeholder}${after}`.slice(0, MAX_CONTENT_LEN));
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const updated = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(updated.slice(0, MAX_CONTENT_LEN));
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleRunDraftBot = () => {
    const cleanSlug = slugify(slug.trim() || title.trim() || 'pagina');
    const parsedTags = sanitizeTags(tagsInput.split(','));
    const report = verifyArticleWithBot(
      { title: title.trim(), slug: cleanSlug, content, tags: parsedTags },
      articles
    );
    setBotDraftReport(report);
  };

  const handleApplyDraftPredefinicao = () => {
    const cleanSlug = slugify(slug.trim() || title.trim() || 'pagina');
    const parsedTags = sanitizeTags(tagsInput.split(','));
    const report = verifyArticleWithBot(
      { title: title.trim(), slug: cleanSlug, content, tags: parsedTags },
      articles
    );
    const applied = applyBotPredefinicao(content, report);
    setContent(applied.nextContent.slice(0, MAX_CONTENT_LEN));
    setBotDraftReport(report);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Informe o título do artigo.');
      return;
    }
    const cleanSlug = slugify(slug.trim() || cleanTitle);
    const parsedTags = sanitizeTags(tagsInput.split(','));

    let finalContent = content;
    let finalSummary = summary.trim();

    if (autoBotCheck) {
      const botResult = verifyArticleWithBot(
        { title: cleanTitle, slug: cleanSlug, content, tags: parsedTags },
        articles
      );
      const applied = applyBotPredefinicao(content, botResult);
      finalContent = applied.nextContent.slice(0, MAX_CONTENT_LEN);
      if (applied.inserted && !finalSummary) {
        finalSummary = `Edição com predefinição WikiBot (${botResult.issues.length} pendência(s))`;
      }
    }

    setSaving(true);
    try {
      await onSave({
        title: cleanTitle,
        slug: cleanSlug,
        folderId,
        content: finalContent,
        tags: parsedTags,
        summary: finalSummary,
      });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao salvar artigo.');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Editor Header */}
      <div className="px-5 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 whitespace-nowrap">
            {mode === 'create' ? 'Novo Artigo Wiki' : 'Editando Artigo'}
          </h2>
          <span className="text-xs text-slate-400 font-mono truncate">
            [[[{slug || 'slug'}]]]
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded mr-2">
            <button
              type="button"
              onClick={() => setPreviewMode('edit')}
              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                previewMode === 'edit' ? 'bg-white text-slate-900' : 'text-slate-600'
              }`}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('split')}
              className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                previewMode === 'split' ? 'bg-white text-slate-900' : 'text-slate-600'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Dividido</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                previewMode === 'preview' ? 'bg-white text-slate-900' : 'text-slate-600'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Prévia</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancelar</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] disabled:opacity-60 rounded cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Salvando...' : 'Salvar Artigo'}</span>
          </button>
        </div>
      </div>

      {/* Metadata fields */}
      <div className="px-5 py-3 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 bg-white">
        <div className="md:col-span-5">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Título do Artigo
          </label>
          <input
            type="text"
            required
            maxLength={MAX_TITLE_LEN}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Ex: Guia de Configuração"
            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Identificador (Slug)
          </label>
          <input
            type="text"
            maxLength={MAX_SLUG_LEN}
            value={slug}
            onChange={(e) => {
              setSlugManuallyEdited(true);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
            }}
            placeholder="guia-de-configuracao"
            className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
          />
        </div>

        {mode === 'create' && (
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Pasta
            </label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-[#0067C0]"
            >
              <option value="root">Wiki (Raiz)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={mode === 'create' ? 'md:col-span-2' : 'md:col-span-4'}>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Tags / Categorias (vírgula)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="guia, referencia"
            className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
          />
        </div>
      </div>

      {/* Wikidot + WikiMinimo formatting bar */}
      {previewMode !== 'preview' && (
        <div className="px-5 py-1.5 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center gap-1 relative">
          <button
            type="button"
            onClick={() => insertSnippet('+ ', '', 'Título')}
            title="Título (+ )"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Heading1 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('++ ', '', 'Subtítulo')}
            title="Subtítulo (++ )"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 mx-1" />
          <button
            type="button"
            onClick={() => insertSnippet('**', '**', 'negrito')}
            title="Negrito (**texto**)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('//', '//', 'itálico')}
            title="Itálico (//texto//)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('{{', '}}', 'código')}
            title="Código inline ({{código}})"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Code className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('[centro] ', '', 'Texto centralizado')}
            title="Centralizar bloco ([centro])"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 mx-1" />
          <button
            type="button"
            onClick={() => insertSnippet('[[[', ']]]', 'nome-da-pagina|Texto do Link')}
            title="Link Interno Wikidot ([[[slug|Texto]]])"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Link Interno</span>
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('![', '](https://exemplo.com/imagem.png)', 'Legenda da imagem')}
            title="Inserir imagem externa segura"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Imagem</span>
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('[[Categoria:', ']]\n', 'Geral')}
            title="Inserir categoria ([[Categoria:Nome]])"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Categoria</span>
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('* ', '', 'Item da lista')}
            title="Lista com marcadores"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              insertSnippet('\n||~ Coluna 1 ||~ Coluna 2 ||\n|| Valor A || Valor B ||\n')
            }
            title="Inserir tabela Wikidot"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Table className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('\n[[note]]\n', '\n[[/note]]\n', 'Observação importante.')}
            title="Inserir caixa de nota"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertSnippet('[[toc]]\n')}
            title="Inserir índice automático"
            className="px-2 py-1 text-[11px] font-mono rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            [[toc]]
          </button>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleRunDraftBot}
              title="Executar extensão de verificação por bot (WikiBot)"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Verificar (Bot)</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTemplatesOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-[#0067C0]" />
                <span>Predefinições &amp; Infobox</span>
              </button>
              {templatesOpen && (
                <div className="absolute right-0 mt-1 w-80 bg-white border border-slate-200 rounded shadow-lg z-30 overflow-hidden">
                  <div className="p-1.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center gap-1 text-[11px]">
                    {(
                      [
                        { id: 'all', label: 'Todas' },
                        { id: 'infobox', label: 'Infobox' },
                        { id: 'editorial', label: 'Editoriais' },
                        { id: 'admin', label: 'Admin' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTemplateFilter(tab.id)}
                        className={`px-2 py-1 rounded font-medium cursor-pointer ${
                          templateFilter === tab.id
                            ? 'bg-white text-[#0067C0] border border-slate-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                    {WIKI_TEMPLATE_PRESETS.filter(
                      (p) => templateFilter === 'all' || p.scope === templateFilter
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          insertSnippet(preset.snippet);
                          setTemplatesOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#E5F1FB]/60 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-900">{preset.label}</span>
                          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400 shrink-0">
                            {preset.scope === 'admin'
                              ? 'Admin'
                              : preset.scope === 'infobox'
                              ? 'Infobox'
                              : preset.scope === 'editorial'
                              ? 'Editorial'
                              : 'Formato'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">{preset.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {botDraftReport && (
        <div className="px-5 py-2.5 bg-amber-50/70 border-b border-amber-200 text-xs text-slate-800 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
              <Bot className="w-3.5 h-3.5 text-amber-700" />
              <span>{botDraftReport.summaryLine}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApplyDraftPredefinicao}
                className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
              >
                {botDraftReport.issues.length > 0
                  ? 'Inserir Predefinição no Texto'
                  : 'Limpar Predefinição'}
              </button>
              <button
                type="button"
                onClick={() => setBotDraftReport(null)}
                className="text-slate-600 hover:underline cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
          {botDraftReport.issues.length > 0 && (
            <ul className="pl-5 list-disc space-y-0.5 text-amber-950">
              {botDraftReport.issues.map((issue) => (
                <li key={issue.id}>
                  <strong className="font-semibold">{issue.title}:</strong> {issue.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Editor + Deferred Preview split */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {previewMode !== 'preview' && (
          <div
            className={`flex flex-col min-h-0 ${
              previewMode === 'split' ? 'w-1/2 border-r border-slate-200' : 'w-full'
            }`}
          >
            <textarea
              ref={textareaRef}
              value={content}
              maxLength={MAX_CONTENT_LEN}
              onChange={(e) => setContent(e.target.value)}
              placeholder={`Escreva usando sintaxe simples do Wikidot...\n\n+ Título da Seção\nTexto com **negrito**, //itálico// e [[[outro-artigo|links internos]]].`}
              className="flex-1 w-full p-5 resize-none font-mono text-[13px] leading-relaxed text-slate-800 focus:outline-none"
            />
          </div>
        )}

        {previewMode !== 'edit' && (
          <div
            className={`overflow-y-auto p-6 bg-white ${
              previewMode === 'split' ? 'w-1/2' : 'w-full'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400 mb-3">
              Pré-visualização
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 pb-3 border-b border-slate-200 mb-4">
              {title || 'Sem título'}
            </h1>
            <WikidotRenderer
              content={deferredContent}
              articles={articles}
              onOpenArticle={() => {}}
            />
          </div>
        )}
      </div>

      {/* Footer edit summary */}
      <div className="px-5 py-2.5 border-t border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[220px] flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Resumo da edição:
          </label>
          <input
            type="text"
            maxLength={MAX_SUMMARY_LEN}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={
              mode === 'create'
                ? 'Criação inicial do artigo'
                : 'Descreva brevemente o que foi alterado...'
            }
            className="flex-1 px-3 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoBotCheck}
              onChange={(e) => setAutoBotCheck(e.target.checked)}
              className="rounded border-slate-300 text-[#0067C0]"
            />
            <span>WikiBot automático ao salvar</span>
          </label>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            {content.length.toLocaleString('pt-BR')} / {MAX_CONTENT_LEN.toLocaleString('pt-BR')} caracteres
          </span>
        </div>
      </div>
    </form>
  );
}
