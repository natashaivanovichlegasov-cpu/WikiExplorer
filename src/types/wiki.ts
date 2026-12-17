import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'natashaivanovichlegasov@gmail.com';
export const SYSTEM_EXTENSIONS_BASE_PATH = 'Sistema/Extensões/Extensões';
export const LGPD_POLICY_VERSION = '2026-01';
export const LGPD_DPO_NAME = 'Natasha Ivanovich Legasov';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const REF_ID_REGEX = /^(root|[a-zA-Z0-9_-]+)$/;
export const SLUG_REGEX = /^[a-z0-9-]+$/;

export const MAX_ID_LEN = 128;
export const MAX_DISPLAY_NAME_LEN = 100;
export const MAX_EMAIL_LEN = 254;
export const MAX_FOLDER_NAME_LEN = 120;
export const MAX_SLUG_LEN = 140;
export const MAX_TITLE_LEN = 180;
export const MAX_CONTENT_LEN = 100000;
export const MAX_TAGS_COUNT = 10;
export const MAX_TAG_LEN = 32;
export const MAX_SUMMARY_LEN = 200;

export const MAX_EXT_NAME_LEN = 120;
export const MAX_EXT_FOLDER_LEN = 200;
export const MAX_EXT_DESC_LEN = 500;
export const MAX_EXT_VERSION_LEN = 32;
export const MAX_MESSAGE_LEN = 4000;
export const MAX_VERIFICATION_NOTE_LEN = 300;

export type UserStatus = 'active' | 'suspended';
export type AccountVerificationStatus = 'unverified' | 'verified' | 'suspect' | 'sockpuppet';
export type UserPageType = 'personal' | 'talk';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  status: UserStatus;
  verificationStatus?: AccountVerificationStatus;
  sockpuppetMasterUid?: string;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: Timestamp;
  lgpdConsentAccepted?: boolean;
  lgpdConsentVersion?: string;
  lgpdConsentAt?: Timestamp;
  lgpdConsentRevokedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserWikiPage {
  id: string;
  ownerId: string;
  ownerName: string;
  pageType: UserPageType;
  title: string;
  content: string;
  isPublic: boolean;
  revision: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DiscussionMessage {
  id: string;
  pageId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt?: Timestamp;
}

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  grantedBy: string;
  createdAt?: Timestamp;
}

export type ExtensionLanguage = 'typescript' | 'javascript' | 'json';

export interface SystemExtension {
  id: string;
  name: string;
  folderPath: string;
  description: string;
  language: ExtensionLanguage;
  code: string;
  enabled: boolean;
  version: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WikiFolder {
  id: string;
  ownerId: string;
  name: string;
  parentId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WikiArticle {
  id: string;
  ownerId: string;
  authorName: string;
  folderId: string;
  slug: string;
  title: string;
  content: string;
  tags: string[];
  revision: number;
  isPinned: boolean;
  isLocked?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WikiRevision {
  id: string;
  articleId: string;
  ownerId: string;
  authorName: string;
  title: string;
  content: string;
  summary: string;
  revision: number;
  createdAt?: Timestamp;
}

export type ExplorerLocation =
  | { kind: 'folder'; folderId: string }
  | { kind: 'article'; articleId: string }
  | { kind: 'search'; query: string };

export type FolderViewMode = 'details' | 'tiles';

export type WorkspaceSection =
  | 'wiki'
  | 'recent-changes'
  | 'categories'
  | 'user-personal'
  | 'user-talk'
  | 'user-directory'
  | 'admin-db'
  | 'admin-extensions'
  | 'admin-users'
  | 'admin-sockpuppets';

export function slugify(input: string): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LEN);
  return cleaned || 'pagina';
}

export function generateSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, MAX_ID_LEN);
}

export function sanitizeTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const tag of rawTags) {
    const trimmed = tag.trim().slice(0, MAX_TAG_LEN);
    if (trimmed.length > 0 && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      output.push(trimmed);
      if (output.length >= MAX_TAGS_COUNT) {
        break;
      }
    }
  }
  return output;
}
