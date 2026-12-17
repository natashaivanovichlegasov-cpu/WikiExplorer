import { slugify, type WikiArticle } from '../types/wiki';
import { extractInlineCategories } from './wikiTemplates';

export type BotIssueSeverity = 'erro' | 'aviso' | 'info';

export interface BotIssue {
  id: string;
  code: string;
  severity: BotIssueSeverity;
  title: string;
  detail: string;
}

export interface BotRuleConfig {
  minWords: number;
  minWordsForSources: number;
  checkBrokenLinks: boolean;
  checkInsecureLinks: boolean;
  checkCategories: boolean;
  checkHeadings: boolean;
  checkInfobox: boolean;
  checkUnclosedSyntax: boolean;
  checkQualityAndPlaceholders: boolean;
}

export const DEFAULT_BOT_CONFIG: BotRuleConfig = {
  minWords: 25,
  minWordsForSources: 40,
  checkBrokenLinks: true,
  checkInsecureLinks: true,
  checkCategories: true,
  checkHeadings: true,
  checkInfobox: true,
  checkUnclosedSyntax: true,
  checkQualityAndPlaceholders: true,
};

export interface BotVerificationResult {
  botName: string;
  checkedAtLabel: string;
  issues: BotIssue[];
  hasErrors: boolean;
  summaryLine: string;
}

const BOT_BLOCK_REGEX =
  /^\s*\[\[\s*predefini[cç][aã]o\b[^\]]*\bbot\s*=\s*"WikiBot"[^\]]*\]\][\s\S]*?\[\[\s*\/\s*predefini[cç][aã]o\s*\]\]\s*/i;

const BOT_BLOCK_ANYWHERE_REGEX =
  /\[\[\s*predefini[cç][aã]o\b[^\]]*\bbot\s*=\s*"WikiBot"[^\]]*\]\][\s\S]*?\[\[\s*\/\s*predefini[cç][aã]o\s*\]\]\s*/gi;

export function hasBotPredefinicao(content: string): boolean {
  return /\[\[\s*predefini[cç][aã]o\b[^\]]*\bbot\s*=\s*"WikiBot"[^\]]*\]\]/i.test(content);
}

export function stripBotPredefinicao(content: string): string {
  const withoutTop = content.replace(BOT_BLOCK_REGEX, '');
  const withoutAny = withoutTop.replace(BOT_BLOCK_ANYWHERE_REGEX, '');
  return withoutAny.replace(/^\n+/, '');
}

function formatBotDate(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

export function verifyArticleWithBot(
  input: {
    title: string;
    slug?: string;
    content: string;
    tags: string[];
  },
  allArticles: WikiArticle[],
  customConfig?: Partial<BotRuleConfig>
): BotVerificationResult {
  const cfg: BotRuleConfig = { ...DEFAULT_BOT_CONFIG, ...customConfig };
  const cleanContent = stripBotPredefinicao(input.content).trim();
  const issues: BotIssue[] = [];

  const words = cleanContent ? cleanContent.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  // 1. Título muito curto ou genérico
  const cleanTitle = input.title.trim();
  if (cleanTitle.length < 3 || /^(sem\s*t[ií]tulo|teste|novo\s*artigo)$/i.test(cleanTitle)) {
    issues.push({
      id: 'titulo-generico',
      code: 'TITULO_INVALIDO',
      severity: 'erro',
      title: 'Título genérico ou curto demais',
      detail: 'Defina um título descritivo e específico para identificar corretamente o artigo.',
    });
  }

  const isDisambiguationOrArchive = /\[\[\s*predefini[cç][aã]o\b[^\]]*\btipo\s*=\s*"(?:desambiguacao|arquivo)"/i.test(
    cleanContent
  );

  // 2. Conteúdo vazio ou esboço
  if (wordCount === 0) {
    issues.push({
      id: 'artigo-vazio',
      code: 'CONTEUDO_VAZIO',
      severity: 'erro',
      title: 'Artigo sem conteúdo',
      detail: 'O corpo do artigo está vazio. Adicione uma introdução e informações sobre o tema.',
    });
  } else if (wordCount < cfg.minWords && !isDisambiguationOrArchive) {
    issues.push({
      id: 'artigo-esboco',
      code: 'ESBOCO',
      severity: 'aviso',
      title: 'Artigo muito curto (Esboço)',
      detail: `Possui apenas ${wordCount} palavra(s) (mínimo recomendado: ${cfg.minWords}). Expanda o texto com mais contexto.`,
    });
  }

  // 3. Sem fontes ou referências em artigos informativos
  const hasExternalHttps = /https:\/\/[^\s\]\)]+/i.test(cleanContent);
  const hasReferenceSection = /^\s*(?:\+{1,3}|#{1,3})\s*(?:refer[eê]ncias|fontes|bibliografia|links\s+externos)\b/im.test(
    cleanContent
  );
  if (
    !isDisambiguationOrArchive &&
    wordCount >= cfg.minWordsForSources &&
    !hasExternalHttps &&
    !hasReferenceSection
  ) {
    issues.push({
      id: 'sem-fontes',
      code: 'SEM_FONTES',
      severity: 'aviso',
      title: 'Artigo sem fontes ou referências',
      detail:
        'Adicione links externos confiáveis ([https://...]) ou uma seção de Referências para comprovar as informações.',
    });
  }

  // 4. Links internos quebrados ([[[slug]]] ou [[slug]])
  if (cfg.checkBrokenLinks && cleanContent.length > 0) {
    const existingSlugs = new Set(allArticles.map((a) => a.slug.toLowerCase()));
    const existingTitles = new Set(allArticles.map((a) => a.title.toLowerCase()));
    if (input.slug) existingSlugs.add(slugify(input.slug));
    if (cleanTitle) existingTitles.add(cleanTitle.toLowerCase());

    const brokenTargets: string[] = [];
    const seenBroken = new Set<string>();

    const checkTarget = (rawTarget: string) => {
      const target = rawTarget.trim();
      if (!target) return;
      const norm = slugify(target);
      if (
        !existingSlugs.has(target.toLowerCase()) &&
        !existingSlugs.has(norm) &&
        !existingTitles.has(target.toLowerCase())
      ) {
        if (!seenBroken.has(target.toLowerCase())) {
          seenBroken.add(target.toLowerCase());
          brokenTargets.push(target);
        }
      }
    };

    const wikidotLinks = cleanContent.matchAll(/\[\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]\]/g);
    for (const m of wikidotLinks) checkTarget(m[1]);

    // Also inspect MediaWiki style [[target]] outside [[[...]]]
    const withoutTriple = cleanContent.replace(/\[\[\[[^\]]*\]\]\]/g, '');
    const mwLinks = withoutTriple.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/g);
    for (const m of mwLinks) {
      const inner = m[1].trim();
      if (
        inner &&
        !/^(?:toc|code|\/code|note|\/note|warning|\/warning|predefini[cç][aã]o|\/predefini[cç][aã]o|categoria:|category:)/i.test(
          inner
        )
      ) {
        checkTarget(inner);
      }
    }

    if (brokenTargets.length > 0) {
      issues.push({
        id: 'links-quebrados',
        code: 'LINKS_QUEBRADOS',
        severity: 'erro',
        title: `${brokenTargets.length} link(s) interno(s) quebrado(s)`,
        detail: `Páginas referenciadas ainda não existem na Wiki: ${brokenTargets
          .slice(0, 5)
          .join(', ')}.`,
      });
    }
  }

  // 5. Links HTTP inseguros
  if (cfg.checkInsecureLinks && /\bhttp:\/\/[^\s\]\)]+/i.test(cleanContent)) {
    issues.push({
      id: 'links-inseguros',
      code: 'LINK_HTTP_INSEGURO',
      severity: 'aviso',
      title: 'Link HTTP sem criptografia',
      detail: 'Substitua URLs http:// por https:// para garantir segurança e compatibilidade.',
    });
  }

  // 6. Sintaxe Wikidot incompleta / blocos não fechados
  if (cfg.checkUnclosedSyntax && cleanContent.length > 0) {
    const syntaxIssues: string[] = [];
    const pairs: [RegExp, RegExp, string][] = [
      [/\[\[note\]\]/gi, /\[\[\/note\]\]/gi, '[[note]]'],
      [/\[\[warning\]\]/gi, /\[\[\/warning\]\]/gi, '[[warning]]'],
      [/\[\[code(?:\s+[^\]]+)?\]\]/gi, /\[\[\/code\]\]/gi, '[[code]]'],
    ];
    for (const [openRx, closeRx, label] of pairs) {
      const opens = (cleanContent.match(openRx) || []).length;
      const closes = (cleanContent.match(closeRx) || []).length;
      if (opens !== closes) {
        syntaxIssues.push(`${label} sem fechamento correspondente`);
      }
    }
    const openTriple = (cleanContent.match(/\[\[\[/g) || []).length;
    const closeTriple = (cleanContent.match(/\]\]\]/g) || []).length;
    if (openTriple !== closeTriple) {
      syntaxIssues.push('colchetes de link interno [[[...]]] desbalanceados');
    }

    if (syntaxIssues.length > 0) {
      issues.push({
        id: 'sintaxe-incompleta',
        code: 'SINTAXE_INCOMPLETA',
        severity: 'erro',
        title: 'Erro de sintaxe Wikidot',
        detail: `Corrija os seguintes blocos: ${syntaxIssues.join('; ')}.`,
      });
    }
  }

  // 7. Categorização
  if (cfg.checkCategories) {
    const inlineCats = extractInlineCategories(cleanContent);
    if (input.tags.length === 0 && inlineCats.length === 0) {
      issues.push({
        id: 'sem-categoria',
        code: 'SEM_CATEGORIA',
        severity: 'info',
        title: 'Artigo sem categorias ou tags',
        detail: 'Adicione tags nos metadados ou use [[Categoria:Nome]] para facilitar a busca.',
      });
    }
  }

  // 8. Estrutura de seções em textos longos
  if (cfg.checkHeadings && wordCount > 120) {
    const hasHeading = /^(\+{1,3}|#{1,3})\s+/m.test(cleanContent);
    if (!hasHeading) {
      issues.push({
        id: 'sem-subtitulos',
        code: 'SEM_ESTRUTURA',
        severity: 'info',
        title: 'Texto longo sem subtítulos',
        detail: 'Divida o conteúdo em seções usando + ou ++ para melhorar a leitura.',
      });
    }
  }

  // 8b. Sugestão de Infobox ausente em artigos descritivos
  if (cfg.checkInfobox && !isDisambiguationOrArchive && wordCount >= 60) {
    const hasInfobox = /\[\[\s*infobox\b/i.test(cleanContent) || /\|\|~/.test(cleanContent);
    if (!hasInfobox) {
      issues.push({
        id: 'sem-infobox',
        code: 'INFOBOX_AUSENTE',
        severity: 'info',
        title: 'Infobox ausente',
        detail:
          'Considere inserir um bloco [[infobox]] no topo para resumir os dados principais do artigo.',
      });
    }
  }

  // 9. Placeholders / abuso de caixa alta
  if (cfg.checkQualityAndPlaceholders && cleanContent.length > 0) {
    if (/\b(?:lorem\s+ipsum|teste123|asdf+|qwerty)\b/i.test(cleanContent)) {
      issues.push({
        id: 'texto-placeholder',
        code: 'TEXTO_PLACEHOLDER',
        severity: 'erro',
        title: 'Texto de teste detectado',
        detail: 'Foram encontrados trechos temporários (ex: Lorem Ipsum ou texto de teste).',
      });
    }

    const lettersOnly = cleanContent.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
    if (lettersOnly.length >= 40) {
      const upperCount = (lettersOnly.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length;
      if (upperCount / lettersOnly.length > 0.65) {
        issues.push({
          id: 'caixa-alta',
          code: 'CAIXA_ALTA_EXCESSIVA',
          severity: 'aviso',
          title: 'Uso excessivo de letras maiúsculas',
          detail: 'Reescreva os parágrafos em capitalização normal para manter o padrão editorial.',
        });
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'erro');
  const checkedAtLabel = formatBotDate();
  const summaryLine =
    issues.length === 0
      ? 'Nenhum problema encontrado pelo WikiBot.'
      : `${issues.length} problema(s) detectado(s) pelo WikiBot.`;

  return {
    botName: 'WikiBot',
    checkedAtLabel,
    issues,
    hasErrors,
    summaryLine,
  };
}

export function buildBotPredefinicao(result: BotVerificationResult): string {
  if (result.issues.length === 0) return '';

  const tipo = result.hasErrors ? 'erro' : 'revisao';
  const severityTag = (s: BotIssueSeverity) =>
    s === 'erro' ? '[Erro]' : s === 'aviso' ? '[Aviso]' : '[Sugestão]';

  const lines = [
    `[[predefinicao bot="WikiBot" tipo="${tipo}" data="${result.checkedAtLabel}"]]`,
    `**Verificação Automática (${result.botName}):** Este artigo necessita de revisão pelos seguintes motivos:`,
    ...result.issues.map(
      (issue) => `* **${severityTag(issue.severity)} ${issue.title}:** ${issue.detail}`
    ),
    `[[/predefinicao]]`,
  ];

  return lines.join('\n');
}

export function applyBotPredefinicao(
  content: string,
  result: BotVerificationResult
): {
  nextContent: string;
  changed: boolean;
  inserted: boolean;
  removed: boolean;
} {
  const cleaned = stripBotPredefinicao(content);
  const hadPrevious = hasBotPredefinicao(content);

  if (result.issues.length === 0) {
    return {
      nextContent: cleaned,
      changed: cleaned.trim() !== content.trim(),
      inserted: false,
      removed: hadPrevious,
    };
  }

  const banner = buildBotPredefinicao(result);
  const nextContent = cleaned.trim().length > 0 ? `${banner}\n\n${cleaned}` : banner;

  return {
    nextContent,
    changed: nextContent.trim() !== content.trim(),
    inserted: true,
    removed: false,
  };
}
