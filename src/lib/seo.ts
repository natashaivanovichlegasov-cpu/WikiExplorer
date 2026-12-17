export const DEFAULT_SEO_TITLE = 'WikiExplorer – Wiki em Pastas e Sintaxe Wikidot';
export const DEFAULT_SEO_DESCRIPTION =
  'Organize artigos com sintaxe Wikidot em pastas estilo Explorador de Arquivos. Crie, revise e gerencie sua wiki pessoal online no WikiExplorer.';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function syncPageSeo(options?: {
  title?: string;
  description?: string;
}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const title = options?.title?.trim() || DEFAULT_SEO_TITLE;
  const description = options?.description?.trim() || DEFAULT_SEO_DESCRIPTION;
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  const absoluteImageUrl = `${window.location.origin}/assets/aistudio/image_2db96198.png`;

  document.title = title;
  upsertLink('canonical', canonicalUrl);
  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:image', absoluteImageUrl);
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', absoluteImageUrl);
}
