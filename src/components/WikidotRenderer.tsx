import { memo, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Bot,
  Check,
  Copy,
  ExternalLink,
  GitMerge,
  ImageOff,
  Info,
  Lock,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  parseWikidot,
  type TextAlign,
  type WikiBlockNode,
  type WikiInlineNode,
} from '../lib/wikidotParser';
import { slugify, type WikiArticle } from '../types/wiki';

interface WikidotRendererProps {
  content: string;
  articles: WikiArticle[];
  onOpenArticle: (articleId: string) => void;
  onCreateMissingArticle?: (suggestedSlug: string, suggestedTitle: string) => void;
  onOpenCategory?: (category: string) => void;
}

function alignClass(align?: TextAlign): string {
  switch (align) {
    case 'center':
      return 'text-center';
    case 'right':
      return 'text-right';
    case 'justify':
      return 'text-justify';
    default:
      return '';
  }
}

function ExternalWikiImage({ url, alt, align }: { url: string; alt: string; align?: TextAlign }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <figure className="my-4 p-3 rounded border border-slate-200 bg-[#F8FAFC] text-xs text-slate-600 flex items-center gap-2">
        <ImageOff className="w-4 h-4 text-slate-400 shrink-0" />
        <div className="min-w-0">
          <span className="font-medium text-slate-700">{alt || 'Imagem externa'}: </span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0067C0] hover:underline break-all"
          >
            {url}
          </a>
        </div>
      </figure>
    );
  }

  return (
    <figure
      className={`my-4 flex flex-col ${
        align === 'center' ? 'items-center' : align === 'right' ? 'items-end' : 'items-start'
      }`}
    >
      <img
        src={url}
        alt={alt || 'Imagem do artigo'}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-w-full max-h-[420px] rounded border border-slate-200 object-contain bg-slate-50"
      />
      {alt && <figcaption className="mt-1.5 text-xs text-slate-500">{alt}</figcaption>}
    </figure>
  );
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-4 border border-slate-200 rounded bg-slate-50 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 bg-slate-100/80 text-xs text-slate-600">
        <span className="font-mono">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export const WikidotRenderer = memo(function WikidotRenderer({
  content,
  articles,
  onOpenArticle,
  onCreateMissingArticle,
  onOpenCategory,
}: WikidotRendererProps) {
  const { blocks, headings, categories } = useMemo(() => parseWikidot(content), [content]);

  const resolveWikiTarget = (rawTarget: string): WikiArticle | undefined => {
    const normalized = slugify(rawTarget);
    return articles.find(
      (a) =>
        a.slug.toLowerCase() === rawTarget.trim().toLowerCase() ||
        a.slug === normalized ||
        a.title.toLowerCase() === rawTarget.trim().toLowerCase()
    );
  };

  const renderInlines = (nodes: WikiInlineNode[], keyPrefix: string): ReactNode[] => {
    return nodes.map((node, index) => {
      const key = `${keyPrefix}-${index}`;
      switch (node.type) {
        case 'text':
          return <span key={key}>{node.value}</span>;
        case 'bold':
          return (
            <strong key={key} className="font-semibold text-slate-900">
              {renderInlines(node.children, key)}
            </strong>
          );
        case 'italic':
          return (
            <em key={key} className="italic">
              {renderInlines(node.children, key)}
            </em>
          );
        case 'underline':
          return (
            <span key={key} className="underline underline-offset-2">
              {renderInlines(node.children, key)}
            </span>
          );
        case 'strike':
          return (
            <del key={key} className="line-through text-slate-500">
              {renderInlines(node.children, key)}
            </del>
          );
        case 'code':
          return (
            <code
              key={key}
              className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800"
            >
              {node.value}
            </code>
          );
        case 'image':
          return <ExternalWikiImage key={key} url={node.url} alt={node.alt} />;
        case 'wikilink': {
          const matched = resolveWikiTarget(node.target);
          if (matched) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onOpenArticle(matched.id)}
                className="text-[#0067C0] hover:underline font-medium cursor-pointer inline"
                title={`Abrir artigo: ${matched.title}`}
              >
                {node.label}
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => onCreateMissingArticle?.(slugify(node.target), node.label)}
              className="text-red-700 border-b border-dashed border-red-400 hover:text-red-800 hover:border-red-700 cursor-pointer inline"
              title={`Artigo "${node.target}" ainda não existe. Clique para criar.`}
            >
              {node.label}
            </button>
          );
        }
        case 'extlink':
          return (
            <a
              key={key}
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="text-[#0067C0] hover:underline inline-flex items-center gap-1"
            >
              <span>{node.label}</span>
              <ExternalLink className="w-3 h-3 inline shrink-0" />
            </a>
          );
      }
    });
  };

  const renderBlock = (block: WikiBlockNode, index: number): ReactNode => {
    const key = `blk-${index}`;
    switch (block.type) {
      case 'toc':
        if (headings.length === 0) return null;
        return (
          <nav
            key={key}
            aria-label="Índice da página"
            className="my-5 p-4 bg-[#F3F5F8] border border-slate-200 rounded max-w-md"
          >
            <div className="text-xs font-semibold text-slate-700 mb-2 font-display">
              Índice do Artigo
            </div>
            <ul className="space-y-1 text-sm">
              {headings.map((h) => (
                <li key={h.id} style={{ paddingLeft: `${(h.level - 1) * 14}px` }}>
                  <a
                    href={`#${h.id}`}
                    className="text-[#0067C0] hover:underline text-xs leading-relaxed"
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        );
      case 'heading':
        if (block.level === 1) {
          return (
            <h1
              key={key}
              id={block.id}
              className={`font-display text-2xl font-bold text-slate-900 mt-7 mb-3 pb-2 border-b border-slate-200 scroll-mt-4 ${alignClass(block.align)}`}
            >
              {renderInlines(block.inlines, key)}
            </h1>
          );
        }
        if (block.level === 2) {
          return (
            <h2
              key={key}
              id={block.id}
              className={`font-display text-xl font-semibold text-slate-900 mt-6 mb-2.5 scroll-mt-4 ${alignClass(block.align)}`}
            >
              {renderInlines(block.inlines, key)}
            </h2>
          );
        }
        return (
          <h3
            key={key}
            id={block.id}
            className={`font-display text-base font-semibold text-slate-900 mt-5 mb-2 scroll-mt-4 ${alignClass(block.align)}`}
          >
            {renderInlines(block.inlines, key)}
          </h3>
        );
      case 'paragraph':
        return (
          <p
            key={key}
            className={`my-3 text-[15px] leading-[1.7] text-slate-700 ${alignClass(block.align)}`}
          >
            {renderInlines(block.inlines, key)}
          </p>
        );
      case 'image':
        return <ExternalWikiImage key={key} url={block.url} alt={block.alt} align={block.align} />;
      case 'list':
        if (block.ordered) {
          return (
            <ol key={key} className="my-3 pl-6 list-decimal space-y-1.5 text-[15px] leading-[1.65] text-slate-700">
              {block.items.map((item, i) => (
                <li key={`${key}-${i}`}>{renderInlines(item, `${key}-${i}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <ul key={key} className="my-3 pl-6 list-disc space-y-1.5 text-[15px] leading-[1.65] text-slate-700">
            {block.items.map((item, i) => (
              <li key={`${key}-${i}`}>{renderInlines(item, `${key}-${i}`)}</li>
            ))}
          </ul>
        );
      case 'code':
        return <CodeBlock key={key} language={block.language} code={block.code} />;
      case 'callout': {
        const isWarning = block.variant === 'warning';
        return (
          <div
            key={key}
            className={`my-4 p-4 rounded border flex items-start gap-3 text-sm leading-relaxed ${
              isWarning
                ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                : 'bg-[#EFF6FC]/70 border-[#CFE4F7] text-slate-800'
            }`}
          >
            {isWarning ? (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-[#0067C0] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1.5">
              {block.lines.map((line, i) => (
                <p key={`${key}-${i}`}>{renderInlines(line, `${key}-${i}`)}</p>
              ))}
            </div>
          </div>
        );
      }
      case 'template': {
        const tipo = (block.attrs.tipo || '').toLowerCase();
        const isAdminTemplate =
          block.attrs.admin === 'true' ||
          ['protegido', 'eliminacao', 'bloqueio', 'oficial', 'arquivo', 'fusao'].includes(tipo);
        const isBot = Boolean(block.attrs.bot);
        const dateLabel = block.attrs.data;

        const labelMap: Record<string, string> = {
          protegido: 'Página Protegida',
          eliminacao: 'Proposta de Eliminação',
          bloqueio: 'Aviso de Moderação',
          oficial: 'Diretriz Oficial',
          arquivo: 'Documento Arquivado',
          fusao: 'Fusão Sugerida',
          esboco: 'Esboço',
          fontes: 'Carece de Fontes',
          atualizar: 'Desatualizado',
          'em-obras': 'Em Construção',
          desambiguacao: 'Desambiguação',
          parcialidade: 'Revisão Editorial',
          spoiler: 'Aviso de Spoiler',
          'artigo-principal': 'Artigo Principal',
          citacao: 'Citação',
          revisao: 'Revisão',
          erro: 'Correção Necessária',
        };

        const friendlyType = labelMap[tipo] || block.attrs.tipo || 'Geral';

        const variantTone: 'red' | 'amber' | 'slate' | 'blue' =
          tipo === 'erro' || tipo === 'eliminacao' || tipo === 'bloqueio'
            ? 'red'
            : tipo === 'arquivo'
            ? 'slate'
            : isBot ||
              ['revisao', 'esboco', 'fontes', 'atualizar', 'em-obras', 'parcialidade', 'spoiler'].includes(
                tipo
              )
            ? 'amber'
            : 'blue';

        const boxClass =
          variantTone === 'red'
            ? 'border-red-200 bg-red-50/60 text-red-950'
            : variantTone === 'amber'
            ? 'border-amber-200 bg-amber-50/70 text-amber-950'
            : variantTone === 'slate'
            ? 'border-slate-300 bg-slate-100/80 text-slate-800'
            : 'border-[#CFE4F7] bg-[#EFF6FC]/75 text-slate-800';

        const headerClass =
          variantTone === 'red'
            ? 'border-red-200/80 bg-red-100/60 text-red-900'
            : variantTone === 'amber'
            ? 'border-amber-200/80 bg-amber-100/60 text-amber-900'
            : variantTone === 'slate'
            ? 'border-slate-300/80 bg-slate-200/70 text-slate-800'
            : 'border-[#CFE4F7] bg-[#E5F1FB]/85 text-[#004E98]';

        const TemplateIcon = isBot
          ? Bot
          : tipo === 'protegido'
          ? Lock
          : tipo === 'eliminacao'
          ? Trash2
          : tipo === 'bloqueio'
          ? ShieldAlert
          : tipo === 'oficial'
          ? ShieldCheck
          : tipo === 'arquivo'
          ? Archive
          : tipo === 'fusao'
          ? GitMerge
          : tipo === 'citacao'
          ? Quote
          : tipo === 'desambiguacao' || tipo === 'artigo-principal'
          ? BookOpen
          : variantTone === 'red' || variantTone === 'amber'
          ? AlertTriangle
          : Info;

        return (
          <aside
            key={key}
            aria-label={`Predefinição ${friendlyType}`}
            className={`my-4 rounded border overflow-hidden text-sm ${boxClass}`}
          >
            <div
              className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${headerClass}`}
            >
              <div className="flex items-center gap-1.5">
                <TemplateIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isBot
                    ? `Predefinição · Verificação por Bot (${block.attrs.bot})`
                    : isAdminTemplate
                    ? `Predefinição Administrativa · ${friendlyType}`
                    : `Predefinição · ${friendlyType}`}
                </span>
              </div>
              {dateLabel && (
                <span className="font-mono text-[11px] font-normal opacity-80 tabular-nums">
                  {dateLabel}
                </span>
              )}
            </div>
            <div className="px-4 py-3 space-y-2 text-[13px] leading-relaxed">
              {block.lines.map((line, i) => (
                <p key={`${key}-l-${i}`}>{renderInlines(line, `${key}-l-${i}`)}</p>
              ))}
              {block.items.length > 0 && (
                <ul className="pl-5 list-disc space-y-1">
                  {block.items.map((item, i) => (
                    <li key={`${key}-it-${i}`}>{renderInlines(item, `${key}-it-${i}`)}</li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        );
      }
      case 'infobox':
        return (
          <aside
            key={key}
            aria-label={`Infobox: ${block.title}`}
            className="w-full md:w-72 md:float-right md:ml-6 md:mb-4 my-4 border border-slate-200 rounded bg-[#F8FAFC] overflow-hidden text-xs"
          >
            <div className="bg-[#E5F1FB] border-b border-[#CFE4F7] px-3.5 py-2.5 text-center">
              <div className="font-display text-sm font-bold text-[#003E78]">{block.title}</div>
              {block.subtitle && (
                <div className="text-[11px] text-[#005A9E] mt-0.5">{block.subtitle}</div>
              )}
            </div>
            {block.imageUrl && (
              <div className="p-3 border-b border-slate-200 bg-white text-center">
                <img
                  src={block.imageUrl}
                  alt={block.imageCaption || block.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="max-h-44 mx-auto rounded object-contain"
                />
                {block.imageCaption && (
                  <p className="mt-1.5 text-[11px] text-slate-500">{block.imageCaption}</p>
                )}
              </div>
            )}
            {block.rows.length > 0 && (
              <table className="w-full border-collapse text-left">
                <tbody className="divide-y divide-slate-200/80">
                  {block.rows.map((row, rIdx) => (
                    <tr key={`${key}-ib-${rIdx}`} className="align-top">
                      <th className="py-2 pl-3 pr-2 font-semibold text-slate-700 bg-[#F3F5F8]/80 w-[38%]">
                        {row.label}
                      </th>
                      <td className="py-2 px-3 text-slate-800 bg-white">
                        {renderInlines(row.value, `${key}-ibv-${rIdx}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </aside>
        );
      case 'table':
        return (
          <div key={key} className="my-5 overflow-x-auto border border-slate-200 rounded">
            <table className="w-full border-collapse text-sm text-left">
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr
                    key={`${key}-r-${rIdx}`}
                    className={
                      row.isHeader
                        ? 'bg-[#F3F5F8] border-b border-slate-200 font-semibold text-slate-900'
                        : 'border-b border-slate-100 last:border-b-0 bg-white text-slate-700'
                    }
                  >
                    {row.cells.map((cell, cIdx) =>
                      row.isHeader ? (
                        <th key={`${key}-c-${cIdx}`} className="px-3.5 py-2 font-display text-xs">
                          {renderInlines(cell, `${key}-r${rIdx}-c${cIdx}`)}
                        </th>
                      ) : (
                        <td key={`${key}-c-${cIdx}`} className="px-3.5 py-2 text-sm">
                          {renderInlines(cell, `${key}-r${rIdx}-c${cIdx}`)}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'hr':
        return <hr key={key} className="my-6 border-slate-200" />;
    }
  };

  if (!content.trim()) {
    return (
      <p className="text-sm text-slate-500 italic py-4">
        Este artigo ainda está em branco. Clique em Editar para começar a escrever.
      </p>
    );
  }

  return (
    <div className="max-w-[74ch] flow-root">
      {blocks.map((blk, i) => renderBlock(blk, i))}
      {categories.length > 0 && (
        <div className="mt-6 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <Tag className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400">Categorias:</span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onOpenCategory?.(cat)}
              className="text-[#0067C0] hover:underline font-medium cursor-pointer"
            >
              {cat}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
