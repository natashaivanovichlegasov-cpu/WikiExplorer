export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type WikiInlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: WikiInlineNode[] }
  | { type: 'italic'; children: WikiInlineNode[] }
  | { type: 'underline'; children: WikiInlineNode[] }
  | { type: 'strike'; children: WikiInlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'wikilink'; target: string; label: string }
  | { type: 'extlink'; url: string; label: string }
  | { type: 'image'; url: string; alt: string };

export interface WikiHeading {
  level: 1 | 2 | 3;
  id: string;
  text: string;
}

export type WikiBlockNode =
  | {
      type: 'heading';
      level: 1 | 2 | 3;
      id: string;
      inlines: WikiInlineNode[];
      rawText: string;
      align?: TextAlign;
    }
  | { type: 'paragraph'; inlines: WikiInlineNode[]; align?: TextAlign }
  | { type: 'image'; url: string; alt: string; align?: TextAlign }
  | { type: 'list'; ordered: boolean; items: WikiInlineNode[][] }
  | { type: 'code'; language: string; code: string }
  | { type: 'callout'; variant: 'note' | 'warning'; lines: WikiInlineNode[][] }
  | {
      type: 'template';
      attrs: Record<string, string>;
      items: WikiInlineNode[][];
      lines: WikiInlineNode[][];
    }
  | {
      type: 'infobox';
      title: string;
      subtitle?: string;
      imageUrl?: string;
      imageCaption?: string;
      rows: { label: string; value: WikiInlineNode[] }[];
    }
  | { type: 'table'; rows: { isHeader: boolean; cells: WikiInlineNode[][] }[] }
  | { type: 'hr' }
  | { type: 'toc' };

export interface ParsedWikiDocument {
  blocks: WikiBlockNode[];
  headings: WikiHeading[];
  categories: string[];
}

function makeHeadingId(text: string, index: number): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base ? `${base}-${index}` : `sec-${index}`;
}

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function normalizeAlignToken(token: string): TextAlign | undefined {
  const t = token.toLowerCase();
  if (t === 'centro' || t === 'center') return 'center';
  if (t === 'direita' || t === 'right') return 'right';
  if (t === 'justificado' || t === 'justify') return 'justify';
  if (t === 'esquerda' || t === 'left') return 'left';
  return undefined;
}

function extractBlockAlignment(rawText: string): { align?: TextAlign; text: string } {
  const bracketMatch =
    /^\[(esquerda|left|centro|center|direita|right|justificado|justify)\]\s*([\s\S]*)$/i.exec(
      rawText.trim()
    );
  if (bracketMatch) {
    return {
      align: normalizeAlignToken(bracketMatch[1]),
      text: bracketMatch[2].trim(),
    };
  }
  return { text: rawText };
}

export function parseInlines(input: string): WikiInlineNode[] {
  const nodes: WikiInlineNode[] = [];
  let i = 0;
  let textBuffer = '';

  const flushText = () => {
    if (textBuffer.length > 0) {
      nodes.push({ type: 'text', value: textBuffer });
      textBuffer = '';
    }
  };

  while (i < input.length) {
    // External image: ![alt](https://...)
    if (input.startsWith('![', i)) {
      const imgMatch = /^!\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)/i.exec(input.slice(i));
      if (imgMatch) {
        const safeUrl = sanitizeExternalUrl(imgMatch[2]);
        if (safeUrl) {
          flushText();
          nodes.push({ type: 'image', url: safeUrl, alt: imgMatch[1].trim() });
          i += imgMatch[0].length;
          continue;
        }
      }
    }

    // Internal wiki link: [[[target|label]]] or [[[target]]]
    if (input.startsWith('[[[', i)) {
      const close = input.indexOf(']]]', i + 3);
      if (close !== -1) {
        flushText();
        const inner = input.slice(i + 3, close).trim();
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx !== -1) {
          const target = inner.slice(0, pipeIdx).trim();
          const label = inner.slice(pipeIdx + 1).trim() || target;
          nodes.push({ type: 'wikilink', target, label });
        } else {
          nodes.push({ type: 'wikilink', target: inner, label: inner });
        }
        i = close + 3;
        continue;
      }
    }

    // Compatibility with MediaWiki [[target|label]] or [[target]] (excluding [[toc]], [[note]], [[Categoria:...]])
    if (input.startsWith('[[', i) && !input.startsWith('[[[', i)) {
      const close = input.indexOf(']]', i + 2);
      if (close !== -1) {
        const inner = input.slice(i + 2, close).trim();
        if (
          inner &&
          !/^(?:toc|code|\/code|note|\/note|warning|\/warning|infobox|\/infobox|predefini[cç][aã]o|\/predefini[cç][aã]o|categoria:|category:)/i.test(
            inner
          )
        ) {
          flushText();
          const pipeIdx = inner.indexOf('|');
          if (pipeIdx !== -1) {
            const target = inner.slice(0, pipeIdx).trim();
            const label = inner.slice(pipeIdx + 1).trim() || target;
            nodes.push({ type: 'wikilink', target, label });
          } else {
            nodes.push({ type: 'wikilink', target: inner, label: inner });
          }
          i = close + 2;
          continue;
        }
      }
    }

    // Inline code: {{...}} or `...`
    if (input.startsWith('{{', i)) {
      const close = input.indexOf('}}', i + 2);
      if (close !== -1) {
        flushText();
        nodes.push({ type: 'code', value: input.slice(i + 2, close) });
        i = close + 2;
        continue;
      }
    }
    if (input[i] === '`') {
      const close = input.indexOf('`', i + 1);
      if (close !== -1) {
        flushText();
        nodes.push({ type: 'code', value: input.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }

    // Bold: **...**
    if (input.startsWith('**', i)) {
      const close = input.indexOf('**', i + 2);
      if (close !== -1 && close > i + 2) {
        flushText();
        nodes.push({ type: 'bold', children: parseInlines(input.slice(i + 2, close)) });
        i = close + 2;
        continue;
      }
    }

    // Italic (Wikidot //text//)
    if (
      input.startsWith('//', i) &&
      !input.slice(Math.max(0, i - 6), i).endsWith('http:') &&
      !input.slice(Math.max(0, i - 7), i).endsWith('https:')
    ) {
      const close = input.indexOf('//', i + 2);
      if (close !== -1 && close > i + 2) {
        flushText();
        nodes.push({ type: 'italic', children: parseInlines(input.slice(i + 2, close)) });
        i = close + 2;
        continue;
      }
    }

    // Underline: __...__
    if (input.startsWith('__', i)) {
      const close = input.indexOf('__', i + 2);
      if (close !== -1 && close > i + 2) {
        flushText();
        nodes.push({ type: 'underline', children: parseInlines(input.slice(i + 2, close)) });
        i = close + 2;
        continue;
      }
    }

    // Strikethrough: --...--
    if (input.startsWith('--', i)) {
      const close = input.indexOf('--', i + 2);
      if (close !== -1 && close > i + 2) {
        flushText();
        nodes.push({ type: 'strike', children: parseInlines(input.slice(i + 2, close)) });
        i = close + 2;
        continue;
      }
    }

    // External link: [https://... label] or [https://...]
    if (input[i] === '[' && !input.startsWith('[[', i)) {
      const close = input.indexOf(']', i + 1);
      if (close !== -1) {
        const inner = input.slice(i + 1, close).trim();
        const spaceIdx = inner.search(/\s+/);
        const rawUrl = spaceIdx === -1 ? inner : inner.slice(0, spaceIdx);
        const safeUrl = sanitizeExternalUrl(rawUrl);
        if (safeUrl) {
          flushText();
          const label = spaceIdx === -1 ? safeUrl : inner.slice(spaceIdx).trim() || safeUrl;
          nodes.push({ type: 'extlink', url: safeUrl, label });
          i = close + 1;
          continue;
        }
      }
    }

    textBuffer += input[i];
    i += 1;
  }

  flushText();
  return nodes;
}

export function parseWikidot(source: string): ParsedWikiDocument {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: WikiBlockNode[] = [];
  const headings: WikiHeading[] = [];
  const categories: string[] = [];
  const seenCat = new Set<string>();
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (trimmed === '') {
      idx += 1;
      continue;
    }

    // Standalone [[Categoria:Nome]] or [[Category:Nome]]
    const catMatch = /^\[\[\s*(?:Categoria|Category)\s*:\s*([^\]\n]+?)\s*\]\]$/i.exec(trimmed);
    if (catMatch) {
      const cleanCat = catMatch[1].trim();
      if (cleanCat && !seenCat.has(cleanCat.toLowerCase())) {
        seenCat.add(cleanCat.toLowerCase());
        categories.push(cleanCat);
      }
      idx += 1;
      continue;
    }

    // [[toc]]
    if (/^\[\[toc\]\]$/i.test(trimmed)) {
      blocks.push({ type: 'toc' });
      idx += 1;
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      idx += 1;
      continue;
    }

    // Standalone image block with optional alignment: [centro] ![alt](https://...)
    const { align: imgAlign, text: maybeImg } = extractBlockAlignment(trimmed);
    const imgBlockMatch = /^!\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)$/i.exec(maybeImg);
    if (imgBlockMatch) {
      const safeUrl = sanitizeExternalUrl(imgBlockMatch[2]);
      if (safeUrl) {
        blocks.push({
          type: 'image',
          url: safeUrl,
          alt: imgBlockMatch[1].trim(),
          align: imgAlign,
        });
        idx += 1;
        continue;
      }
    }

    // Wikidot [[code]] block
    const codeOpenMatch = trimmed.match(/^\[\[code(?:\s+type="([^"]+)")?\]\]$/i);
    if (codeOpenMatch) {
      const language = codeOpenMatch[1] || 'texto';
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !/^\[\[\/code\]\]$/i.test(lines[idx].trim())) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Fenced markdown code block ```
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || 'texto';
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !lines[idx].trim().startsWith('```')) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Wikidot [[note]] or [[warning]]
    const calloutMatch = trimmed.match(/^\[\[(note|warning)\]\]$/i);
    if (calloutMatch) {
      const variant = calloutMatch[1].toLowerCase() as 'note' | 'warning';
      const endTag = `[[/${variant}]]`;
      const calloutLines: WikiInlineNode[][] = [];
      idx += 1;
      while (idx < lines.length && lines[idx].trim().toLowerCase() !== endTag) {
        const inner = lines[idx].trim();
        if (inner.length > 0) {
          calloutLines.push(parseInlines(inner));
        }
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      blocks.push({ type: 'callout', variant, lines: calloutLines });
      continue;
    }

    // Wikidot [[predefinicao ...]]...[[/predefinicao]] (also [[predefinição ...]])
    const templateOpenMatch = /^\[\[\s*predefini[cç][aã]o(?:\s+([^\]]+))?\]\]$/i.exec(trimmed);
    if (templateOpenMatch) {
      const attrs: Record<string, string> = {};
      const attrRaw = templateOpenMatch[1] || '';
      const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(attrRaw)) !== null) {
        attrs[attrMatch[1].toLowerCase()] = attrMatch[2].trim();
      }

      const tplLines: WikiInlineNode[][] = [];
      const tplItems: WikiInlineNode[][] = [];
      idx += 1;
      while (
        idx < lines.length &&
        !/^\[\[\s*\/\s*predefini[cç][aã]o\s*\]\]$/i.test(lines[idx].trim())
      ) {
        const inner = lines[idx].trim();
        if (inner.length > 0) {
          if (/^(\*|-)\s+/.test(inner)) {
            tplItems.push(parseInlines(inner.replace(/^(\*|-)\s+/, '')));
          } else {
            tplLines.push(parseInlines(inner));
          }
        }
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      blocks.push({ type: 'template', attrs, items: tplItems, lines: tplLines });
      continue;
    }

    // Wikidot [[infobox ...]]...[[/infobox]]
    const infoboxOpenMatch = /^\[\[\s*infobox(?:\s+([^\]]+))?\]\]$/i.exec(trimmed);
    if (infoboxOpenMatch) {
      const attrs: Record<string, string> = {};
      const attrRaw = infoboxOpenMatch[1] || '';
      const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(attrRaw)) !== null) {
        attrs[attrMatch[1].toLowerCase()] = attrMatch[2].trim();
      }

      let title = attrs.titulo || attrs.title || 'Ficha Informativa';
      let subtitle = attrs.subtitulo || attrs.subtitle || undefined;
      let imageUrl = attrs.imagem || attrs.image ? sanitizeExternalUrl(attrs.imagem || attrs.image) || undefined : undefined;
      let imageCaption = attrs.legenda || attrs.caption || undefined;
      const rows: { label: string; value: WikiInlineNode[] }[] = [];

      idx += 1;
      while (idx < lines.length && !/^\[\[\s*\/\s*infobox\s*\]\]$/i.test(lines[idx].trim())) {
        const rawInner = lines[idx].trim();
        if (rawInner.length > 0) {
          const inner = rawInner.replace(/^\*\s+/, '');
          const pipeIdx = inner.indexOf('|');
          let rawLabel = '';
          let rawVal = '';
          if (pipeIdx !== -1) {
            rawLabel = inner.slice(0, pipeIdx).trim();
            rawVal = inner.slice(pipeIdx + 1).trim();
          } else {
            const colonIdx = inner.indexOf(':');
            if (colonIdx > 0 && !/^https?$/i.test(inner.slice(0, colonIdx).trim())) {
              rawLabel = inner.slice(0, colonIdx).trim();
              rawVal = inner.slice(colonIdx + 1).trim();
            }
          }

          if (rawLabel) {
            const lowerLabel = rawLabel.toLowerCase();
            if (lowerLabel === 'titulo' || lowerLabel === 'título') {
              if (rawVal) title = rawVal;
            } else if (lowerLabel === 'subtitulo' || lowerLabel === 'subtítulo') {
              if (rawVal) subtitle = rawVal;
            } else if (lowerLabel === 'imagem' || lowerLabel === 'image') {
              const safe = sanitizeExternalUrl(rawVal);
              if (safe) imageUrl = safe;
            } else if (lowerLabel === 'legenda' || lowerLabel === 'caption') {
              if (rawVal) imageCaption = rawVal;
            } else {
              rows.push({ label: rawLabel, value: parseInlines(rawVal || '—') });
            }
          }
        }
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      blocks.push({
        type: 'infobox',
        title,
        subtitle,
        imageUrl,
        imageCaption,
        rows,
      });
      continue;
    }

    // Blockquote > ...
    if (trimmed.startsWith('>')) {
      const quoteLines: WikiInlineNode[][] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('>')) {
        const content = lines[idx].trim().replace(/^>\s?/, '');
        if (content.length > 0) {
          quoteLines.push(parseInlines(content));
        }
        idx += 1;
      }
      blocks.push({ type: 'callout', variant: 'note', lines: quoteLines });
      continue;
    }

    // Headings (+ / ++ / +++ or # / ## / ###)
    const { align: headingAlign, text: maybeHeading } = extractBlockAlignment(trimmed);
    const headingMatch = maybeHeading.match(/^(\+{1,3}|#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      const rawText = headingMatch[2].trim();
      const id = makeHeadingId(rawText, headings.length + 1);
      headings.push({ level, id, text: rawText });
      blocks.push({
        type: 'heading',
        level,
        id,
        rawText,
        inlines: parseInlines(rawText),
        align: headingAlign,
      });
      idx += 1;
      continue;
    }

    // Wikidot table || ... ||
    if (trimmed.startsWith('||')) {
      const rows: { isHeader: boolean; cells: WikiInlineNode[][] }[] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('||')) {
        const rowLine = lines[idx].trim();
        const isHeader = rowLine.includes('||~');
        const stripped = rowLine.replace(/^\|\|~?/, '').replace(/\|\|$/, '');
        const rawCells = stripped.split(/\|\|~?/).map((c) => c.trim());
        rows.push({
          isHeader,
          cells: rawCells.map((cell) => parseInlines(cell)),
        });
        idx += 1;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }

    // Unordered list (* or -)
    if (/^(\*|-)\s+/.test(trimmed)) {
      const items: WikiInlineNode[][] = [];
      while (idx < lines.length && /^(\*|-)\s+/.test(lines[idx].trim())) {
        const text = lines[idx].trim().replace(/^(\*|-)\s+/, '');
        items.push(parseInlines(text));
        idx += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (# or 1.)
    if (/^(#|\d+\.)\s+/.test(trimmed)) {
      const items: WikiInlineNode[][] = [];
      while (idx < lines.length && /^(#|\d+\.)\s+/.test(lines[idx].trim())) {
        const text = lines[idx].trim().replace(/^(#|\d+\.)\s+/, '');
        items.push(parseInlines(text));
        idx += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (combine consecutive plain lines)
    const paraLines: string[] = [];
    while (idx < lines.length) {
      const curr = lines[idx].trim();
      if (
        curr === '' ||
        /^(\+{1,3}|#{1,3})\s+/.test(curr) ||
        /^(\*|-)\s+/.test(curr) ||
        /^(#|\d+\.)\s+/.test(curr) ||
        curr.startsWith('||') ||
        curr.startsWith('>') ||
        curr.startsWith('```') ||
        /^-{3,}$/.test(curr) ||
        /^\[\[(toc|code|note|warning|infobox|predefini[cç][aã]o|categoria:|category:)/i.test(curr) ||
        /^!\[[^\]\n]*\]\(https?:\/\/[^\s)]+\)$/i.test(curr)
      ) {
        break;
      }
      paraLines.push(curr);
      idx += 1;
    }
    if (paraLines.length > 0) {
      const { align, text } = extractBlockAlignment(paraLines.join(' '));
      blocks.push({ type: 'paragraph', inlines: parseInlines(text), align });
    }
  }

  return { blocks, headings, categories };
}
