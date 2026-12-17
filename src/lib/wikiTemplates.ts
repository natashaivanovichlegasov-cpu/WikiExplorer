import { slugify, type WikiArticle } from '../types/wiki';

export type TemplateScope = 'infobox' | 'editorial' | 'admin' | 'format';

export interface WikiTemplatePreset {
  id: string;
  label: string;
  scope: TemplateScope;
  description: string;
  snippet: string;
}

export const WIKI_TEMPLATE_PRESETS: WikiTemplatePreset[] = [
  // ------------------------------------------------------------------
  // Infoboxes
  // ------------------------------------------------------------------
  {
    id: 'infobox-geral',
    label: 'Infobox Geral (Artigo)',
    scope: 'infobox',
    description: 'Caixa informativa lateral com imagem opcional e ficha técnica.',
    snippet: `[[infobox titulo="Nome do Assunto" subtitulo="Classificação ou subtítulo"]]
Categoria | Geral
Status | Ativo
Origem | WikiExplorer
Atualização | 2026
[[/infobox]]
`,
  },
  {
    id: 'infobox-biografia',
    label: 'Infobox Biografia / Pessoa',
    scope: 'infobox',
    description: 'Ficha lateral para pessoas, autores ou figuras históricas.',
    snippet: `[[infobox titulo="Nome Completo" subtitulo="Ocupação / Área"]]
Nascimento | Data e local
Nacionalidade | Brasileira
Área de atuação | Tecnologia / Literatura
Obras notáveis | Título principal
[[/infobox]]
`,
  },
  {
    id: 'infobox-projeto',
    label: 'Infobox Projeto / Software',
    scope: 'infobox',
    description: 'Ficha lateral para sistemas, plataformas, wikis ou bibliotecas.',
    snippet: `[[infobox titulo="Nome do Projeto" subtitulo="Versão 1.0"]]
Autor | Nome do mantenedor
Licença | Open Source
Tecnologia | TypeScript / Web
Repositório | [https://github.com/exemplo/projeto GitHub]
[[/infobox]]
`,
  },

  // ------------------------------------------------------------------
  // Predefinições Editoriais (Não-Administrativas)
  // ------------------------------------------------------------------
  {
    id: 'pred-esboco',
    label: 'Predefinição: Esboço',
    scope: 'editorial',
    description: 'Indica que o artigo está curto e aberto à expansão pela comunidade.',
    snippet: `[[predefinicao tipo="esboco"]]
**Esboço:** Este artigo ainda contém informações iniciais. Você pode ajudar expandindo as seções e acrescentando detalhes.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-fontes',
    label: 'Predefinição: Carece de Fontes',
    scope: 'editorial',
    description: 'Solicita referências confiáveis para validar o conteúdo.',
    snippet: `[[predefinicao tipo="fontes"]]
**Fontes e referências necessárias:** Este artigo cita fatos sem referências verificáveis. Adicione links externos ou bibliografia ao final da página.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-atualizar',
    label: 'Predefinição: Desatualizado',
    scope: 'editorial',
    description: 'Sinaliza que as informações precisam de revisão temporal.',
    snippet: `[[predefinicao tipo="atualizar"]]
**Conteúdo desatualizado:** Partes deste artigo podem refletir versões antigas e precisam de atualização.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-em-obras',
    label: 'Predefinição: Em Construção',
    scope: 'editorial',
    description: 'Avisa leitores que o artigo está em redação ativa.',
    snippet: `[[predefinicao tipo="em-obras"]]
**Em construção:** Este artigo está sendo estruturado ativamente. Algumas seções podem mudar nas próximas revisões.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-desambiguacao',
    label: 'Predefinição: Desambiguação',
    scope: 'editorial',
    description: 'Marca página que lista diferentes significados de um mesmo termo.',
    snippet: `[[predefinicao tipo="desambiguacao"]]
**Desambiguação:** Esta página lista artigos relacionados que compartilham um título semelhante. Escolha o destino desejado abaixo.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-parcialidade',
    label: 'Predefinição: Revisão Editorial',
    scope: 'editorial',
    description: 'Aponta necessidade de clareza, neutralidade ou revisão de texto.',
    snippet: `[[predefinicao tipo="parcialidade"]]
**Revisão editorial sugerida:** O texto pode conter opiniões ou estrutura confusa. Considere revisar para um tom enciclopédico neutro.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-spoiler',
    label: 'Predefinição: Aviso de Spoiler',
    scope: 'editorial',
    description: 'Alerta leitores antes de revelações de enredo ou conteúdo sensível.',
    snippet: `[[predefinicao tipo="spoiler"]]
**Aviso de conteúdo:** As seções a seguir revelam detalhes importantes do enredo ou desfecho da obra.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-artigo-principal',
    label: 'Predefinição: Artigo Principal',
    scope: 'editorial',
    description: 'Direciona para o artigo aprofundado sobre o tópico.',
    snippet: `[[predefinicao tipo="artigo-principal"]]
//Artigo principal:// [[[slug-do-artigo|Título do Artigo Completo]]]
[[/predefinicao]]
`,
  },
  {
    id: 'pred-citacao',
    label: 'Predefinição: Citação Destacada',
    scope: 'editorial',
    description: 'Bloco para destacar uma frase, epígrafe ou trecho citado.',
    snippet: `[[predefinicao tipo="citacao"]]
//"Texto da citação relevante ao tema do artigo."//
— **Autor da citação**
[[/predefinicao]]
`,
  },

  // ------------------------------------------------------------------
  // Predefinições Administrativas
  // ------------------------------------------------------------------
  {
    id: 'pred-admin-protegido',
    label: 'Admin: Página Protegida',
    scope: 'admin',
    description: 'Informa que o artigo possui proteção administrativa contra edições.',
    snippet: `[[predefinicao tipo="protegido" admin="true"]]
**Página Protegida (Administração):** Este artigo foi protegido pela administração para preservar conteúdo estável ou sensível. Solicite alterações na página de discussão.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-admin-oficial',
    label: 'Admin: Diretriz Oficial',
    scope: 'admin',
    description: 'Identifica norma, política interna ou guia oficial da Wiki.',
    snippet: `[[predefinicao tipo="oficial" admin="true"]]
**Política / Diretriz Oficial:** Este documento estabelece normas oficiais do projeto WikiExplorer e deve ser seguido por todos os colaboradores.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-admin-eliminacao',
    label: 'Admin: Proposta de Eliminação',
    scope: 'admin',
    description: 'Marca artigo candidato a remoção ou limpeza administrativa.',
    snippet: `[[predefinicao tipo="eliminacao" admin="true"]]
**Proposta de Eliminação (Administração):** Este artigo foi marcado para avaliação de remoção.
* **Motivo:** Descreva o critério (duplicidade, fora de escopo ou conteúdo inválido).
[[/predefinicao]]
`,
  },
  {
    id: 'pred-admin-fusao',
    label: 'Admin: Fusão Sugerida',
    scope: 'admin',
    description: 'Propõe unir este conteúdo com outro artigo existente.',
    snippet: `[[predefinicao tipo="fusao" admin="true"]]
**Fusão Sugerida:** A administração recomenda fundir este artigo com [[[artigo-destino|Artigo Destino]]] para evitar duplicidade.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-admin-arquivo',
    label: 'Admin: Documento Arquivado',
    scope: 'admin',
    description: 'Marca registro histórico mantido apenas para consulta.',
    snippet: `[[predefinicao tipo="arquivo" admin="true"]]
**Arquivo Histórico:** Esta página encontra-se arquivada pela administração para preservação de histórico e não recebe novas atualizações.
[[/predefinicao]]
`,
  },
  {
    id: 'pred-admin-bloqueio',
    label: 'Admin: Aviso de Moderação',
    scope: 'admin',
    description: 'Notificação administrativa sobre conformidade e conduta.',
    snippet: `[[predefinicao tipo="bloqueio" admin="true"]]
**Aviso Administrativo de Moderação:** O histórico desta página passou por revisão administrativa por violação às diretrizes editoriais.
[[/predefinicao]]
`,
  },

  // ------------------------------------------------------------------
  // Formatação & Utilitários
  // ------------------------------------------------------------------
  {
    id: 'categoria',
    label: 'Diretiva de Categoria',
    scope: 'format',
    description: 'Classifica o artigo em uma categoria navegável.',
    snippet: `[[Categoria:Referência]]
`,
  },
  {
    id: 'imagem',
    label: 'Imagem Externa',
    scope: 'format',
    description: 'Insere uma imagem via URL HTTPS segura.',
    snippet: `![Descrição da imagem](https://exemplo.com/imagem.png)
`,
  },
  {
    id: 'centro',
    label: 'Texto Centralizado',
    scope: 'format',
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
