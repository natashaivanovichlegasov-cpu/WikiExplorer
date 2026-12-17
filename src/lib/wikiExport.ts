import type { Timestamp } from 'firebase/firestore';
import {
  LGPD_DPO_NAME,
  type DiscussionMessage,
  type UserProfile,
  type UserWikiPage,
  type WikiArticle,
  type WikiFolder,
} from '../types/wiki';

// Zero-dependency CRC32 table for lightweight client-side ZIP export
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // store (uncompressed, instant)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of localChunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  output.set(eocd, pos);
  return output;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function tsToIso(ts?: Timestamp): string | null {
  if (!ts || typeof ts.toDate !== 'function') return null;
  try {
    return ts.toDate().toISOString();
  } catch {
    return null;
  }
}

export function serializeArticleForExport(article: WikiArticle, folders: WikiFolder[]) {
  const folderName =
    article.folderId === 'root'
      ? 'Wiki (Raiz)'
      : folders.find((f) => f.id === article.folderId)?.name || article.folderId;

  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    folderId: article.folderId,
    folderName,
    content: article.content,
    tags: article.tags,
    authorId: article.ownerId,
    authorName: article.authorName,
    revision: article.revision,
    isPinned: article.isPinned,
    isLocked: Boolean(article.isLocked),
    createdAt: tsToIso(article.createdAt),
    updatedAt: tsToIso(article.updatedAt),
  };
}

export function downloadSingleArticleJson(article: WikiArticle, folders: WikiFolder[]): void {
  const payload = serializeArticleForExport(article, folders);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `${article.slug || 'artigo'}.json`);
}

export function downloadAllArticlesZip(
  articles: WikiArticle[],
  folders: WikiFolder[]
): { filename: string; count: number; byteSize: number } {
  const encoder = new TextEncoder();
  const sorted = [...articles].sort((a, b) => a.slug.localeCompare(b.slug, 'pt-BR'));
  const serialized = sorted.map((a) => serializeArticleForExport(a, folders));
  const usedNames = new Set<string>();
  const entries: { name: string; data: Uint8Array }[] = [];

  for (const item of serialized) {
    const safeBase = item.slug.replace(/[^a-zA-Z0-9_-]/g, '_') || 'artigo';
    let candidate = `pages/${safeBase}.json`;
    let suffix = 2;
    while (usedNames.has(candidate)) {
      candidate = `pages/${safeBase}_${suffix}.json`;
      suffix++;
    }
    usedNames.add(candidate);
    entries.push({
      name: candidate,
      data: encoder.encode(JSON.stringify(item, null, 2)),
    });
  }

  const exportedAt = new Date().toISOString();
  entries.push({
    name: 'wikiexplorer-todas-as-paginas.json',
    data: encoder.encode(
      JSON.stringify(
        {
          source: 'WikiExplorer',
          format: 'wikiexplorer-pages-json-v1',
          exportedAt,
          totalPages: serialized.length,
          folders: folders.map((f) => ({
            id: f.id,
            name: f.name,
            parentId: f.parentId,
          })),
          pages: serialized,
        },
        null,
        2
      )
    ),
  });

  const zipBytes = buildZipArchive(entries);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  const filename = `wikiexplorer-backup-${exportedAt.slice(0, 10)}.zip`;
  triggerDownload(new Blob([copy.buffer], { type: 'application/zip' }), filename);

  return {
    filename,
    count: serialized.length,
    byteSize: zipBytes.byteLength,
  };
}

export function downloadPersonalDataJson(params: {
  profile: UserProfile | null;
  personalPage: UserWikiPage | null;
  talkPage: UserWikiPage | null;
  talkMessages?: DiscussionMessage[];
  articles: WikiArticle[];
  folders: WikiFolder[];
}): void {
  const exportedAt = new Date().toISOString();
  const payload = {
    source: 'WikiExplorer',
    legalBasis: 'LGPD (Lei nº 13.709/2018 — Art. 18º V) / GDPR — Portabilidade de Dados Pessoais',
    controllerAndDpo: LGPD_DPO_NAME,
    exportedAt,
    profile: params.profile
      ? {
          uid: params.profile.uid,
          displayName: params.profile.displayName,
          email: params.profile.email,
          hasPhotoURL: Boolean(params.profile.photoURL),
          status: params.profile.status,
          lgpdConsent: {
            accepted: Boolean(params.profile.lgpdConsentAccepted),
            version: params.profile.lgpdConsentVersion || null,
            consentedAt: tsToIso(params.profile.lgpdConsentAt),
            revokedAt: tsToIso(params.profile.lgpdConsentRevokedAt),
          },
          createdAt: tsToIso(params.profile.createdAt),
          updatedAt: tsToIso(params.profile.updatedAt),
        }
      : null,
    userPages: [params.personalPage, params.talkPage]
      .filter((p): p is UserWikiPage => Boolean(p))
      .map((p) => ({
        id: p.id,
        pageType: p.pageType,
        title: p.title,
        isPublic: p.isPublic,
        revision: p.revision,
        content: p.content,
        updatedAt: tsToIso(p.updatedAt),
      })),
    talkMessages: (params.talkMessages || []).map((m) => ({
      id: m.id,
      authorId: m.authorId,
      authorName: m.authorName,
      body: m.body,
      createdAt: tsToIso(m.createdAt),
    })),
    folders: params.folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    articles: params.articles.map((a) => serializeArticleForExport(a, params.folders)),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `wikiexplorer-meus-dados-${exportedAt.slice(0, 10)}.json`);
}
