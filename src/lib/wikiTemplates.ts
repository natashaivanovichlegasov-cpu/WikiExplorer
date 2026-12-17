import { slugify, type WikiArticle } from '../types/wiki';

export interface WikiTemplatePreset {
  id: string;
  label: string;
  description: string;
  snippet: string;
}

export const WIKI_TEMPLATE_PRESETS: WikiTemplatePreset[] = [
  {
    id: 'predefinicao-revisao',
    label: 'Predefinição de Revisão',
    description: 'Banner estruturado apontando pendências ou erros no artigo.',
    snippet: `[[predefinicao tipo="revisao"]]
**Predefinição de Revisão:** Este artigo precisa de ajustes antes da versão final:
* **Motivo:** Descreva o que precisa ser corrigido ou complementado.
[[/predefinicao]]
`,
  },
  {
    id: 'infobox',
    label: 'Ficha Técnica (Infobox)',
    description: 'Tabela estruturada de resumo no topo do artigo.',
    snippet: `||~ Campo ||~ Informação ||
|| Categoria || Documentação ||
|| Status || Ativo ||
|| Versão || 1.0 ||
`,
  },
  {
    id: 'esboco',
    label: 'Aviso de Esboço',
    description: 'Marca o artigo como em desenvolvimento.',
    snippet: `[[note]]
**Esboço:** Este artigo está em expansão. Adicione novas seções e referências conforme evoluir.
[[/note]]
`,
  },
  {
    id: 'fontes',
    label: 'Aviso de Fontes',
    description: 'Indica necessidade de citações ou referências.',
    snippet: `[[warning]]
**Verificar fontes:** Adicione referências ou links externos confiáveis para sustentar as afirmações desta página.
[[/warning]]
`,
  },
  {
    id: 'categoria',
    label: 'Diretiva de Categoria',
    description: 'Classifica o artigo em uma categoria navegável.',
    snippet: `[[Categoria:Referência]]
`,
  },
  {
    id: 'imagem',
    label: 'Imagem Externa',
    description: 'Insere uma imagem via URL HTTPS segura.',
    snippet: `![Descrição da imagem](https://exemplo.com/imagem.png)
`,
  },
  {
    id: 'centro',
    label: 'Texto Centralizado',
    description: 'Bloco com alinhamento centralizado.',
    snippet: `[centro] Texto ou legenda centralizada aqui.
`,
  },
];

export interface ArticleAuditFinding {
  id: string;
  severity: 'info' | 'warning';
  title: string;
  detail: string;
}

export function extractInlineCategories(content: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = /\[\[\s*(?:Categoria|Category)\s*:\s*([^\]\n]+?)\s*\]\]/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const clean = match[1].trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      found.push(clean);
    }
  }
  return found;
}

export function getArticleAllCategories(article: WikiArticle): string[] {
  const combined: string[] = [];
  const seen = new Set<string>();
  for (const tag of [...article.tags, ...extractInlineCategories(article.content)]) {
    const clean = tag.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      combined.push(clean);
    }
  }
  return combined;
}

// Lightweight client-side quality checker inspired by WikiMinimo's MinimoBot
export function auditArticleQuality(
  article: WikiArticle,
  allArticles: WikiArticle[]
): ArticleAuditFinding[] {
  const findings: ArticleAuditFinding[] = [];
  const text = article.content.trim();
  const wordCount = text ? text.split(/\s+/).length : 0;

  if (wordCount < 25) {
    findings.push({
      id: 'short-article',
      severity: 'warning',
      title: 'Artigo muito curto (esboço)',
      detail: `Contém apenas ${wordCount} palavras. Considere expandir com contexto e seções.`,
    });
  }

  const hasHeading = /^(\+{1,3}|#{1,3})\s+/m.test(text);
  if (wordCount > 120 && !hasHeading) {
    findings.push({
      id: 'missing-headings',
      severity: 'info',
      title: 'Sem subtítulos estruturais',
      detail: 'Artigos longos ficam mais leves de ler quando divididos com + ou ++.',
    });
  }

  if (getArticleAllCategories(article).length === 0) {
    findings.push({
      id: 'missing-category',
      severity: 'info',
      title: 'Sem tags ou categorias',
      detail: 'Adicione tags ou [[Categoria:Nome]] para indexar no diretório de categorias.',
    });
  }

  // Check broken internal [[[slug]]] links
  const existingSlugs = new Set(allArticles.map((a) => a.slug.toLowerCase()));
  const existingTitles = new Set(allArticles.map((a) => a.title.toLowerCase()));
  const linkRegex = /\[\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]\]/g;
  const brokenTargets: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(text)) !== null) {
    const raw = m[1].trim();
    const norm = slugify(raw);
    if (
      !existingSlugs.has(raw.toLowerCase()) &&
      !existingSlugs.has(norm) &&
      !existingTitles.has(raw.toLowerCase())
    ) {
      brokenTargets.push(raw);
    }
  }
  if (brokenTargets.length > 0) {
    const uniqueBroken = Array.from(new Set(brokenTargets));
    findings.push({
      id: 'broken-links',
      severity: 'warning',
      title: `${uniqueBroken.length} link(s) interno(s) pendente(s)`,
      detail: `Páginas ainda não criadas: ${uniqueBroken.slice(0, 4).join(', ')}.`,
    });
  }

  return findings;
}
