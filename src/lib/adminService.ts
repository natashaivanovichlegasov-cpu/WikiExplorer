import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  generateSafeId,
  ID_REGEX,
  MAX_CONTENT_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_EXT_DESC_LEN,
  MAX_EXT_FOLDER_LEN,
  MAX_EXT_NAME_LEN,
  MAX_EXT_VERSION_LEN,
  SYSTEM_EXTENSIONS_BASE_PATH,
  type AdminRecord,
  type ExtensionLanguage,
  type SystemExtension,
  type UserProfile,
  type UserStatus,
} from '../types/wiki';

export interface FirestoreJsonDoc {
  id: string;
  collectionPath: string;
  data: Record<string, unknown>;
  updatedAtMs: number;
  sizeBytes: number;
}

export function serializeFirestoreValue(val: unknown): unknown {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializeFirestoreValue);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function getUpdatedAtMillis(data: Record<string, unknown>): number {
  const candidate = data.updatedAt || data.createdAt;
  if (candidate instanceof Timestamp) {
    return candidate.toMillis();
  }
  return Date.now();
}

export async function listCollectionJsonDocs(collectionPath: string): Promise<FirestoreJsonDoc[]> {
  const segments = collectionPath.split('/').filter(Boolean);
  if (segments.length % 2 === 0) {
    throw new Error('Caminho de coleção inválido.');
  }

  try {
    const colRef =
      segments.length === 1
        ? collection(db, segments[0])
        : collection(db, segments[0], segments[1], segments[2]);

    const snap = await getDocs(query(colRef, limit(200)));
    const docs: FirestoreJsonDoc[] = snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const serialized = serializeFirestoreValue(raw) as Record<string, unknown>;
      const jsonText = JSON.stringify(serialized, null, 2);
      return {
        id: d.id,
        collectionPath,
        data: serialized,
        updatedAtMs: getUpdatedAtMillis(raw),
        sizeBytes: new TextEncoder().encode(jsonText).length,
      };
    });
    docs.sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'));
    return docs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionPath);
  }
}

export async function saveJsonDocument(
  collectionPath: string,
  docId: string,
  rawJson: string,
  isNew: boolean
): Promise<void> {
  const cleanId = docId.trim();
  if (!ID_REGEX.test(cleanId) || cleanId.length === 0 || cleanId.length > 128) {
    throw new Error('O ID do documento deve conter apenas letras, números, "_" ou "-".');
  }

  let parsed: Record<string, unknown>;
  try {
    const val = JSON.parse(rawJson);
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      throw new Error('O conteúdo JSON deve ser um objeto válido.');
    }
    parsed = val as Record<string, unknown>;
  } catch (err) {
    throw new Error(
      err instanceof Error ? `JSON inválido: ${err.message}` : 'JSON inválido.'
    );
  }

  const segments = collectionPath.split('/').filter(Boolean);
  const fullPath = `${collectionPath}/${cleanId}`;
  const docRef =
    segments.length === 1
      ? doc(db, segments[0], cleanId)
      : doc(db, segments[0], segments[1], segments[2], cleanId);

  const payload: Record<string, unknown> = { ...parsed };
  delete payload.createdAt;
  delete payload.updatedAt;

  if (segments[0] === 'users') payload.uid = cleanId;
  else if (segments[0] === 'admins') payload.uid = cleanId;
  else payload.id = cleanId;

  if (segments.length === 3 && segments[2] === 'revisions') {
    payload.articleId = segments[1];
  }

  try {
    if (isNew) {
      payload.createdAt = serverTimestamp();
      if (segments[0] !== 'admins' && segments[2] !== 'revisions') {
        payload.updatedAt = serverTimestamp();
      }
      await setDoc(docRef, payload);
    } else {
      if (segments[0] !== 'admins' && segments[2] !== 'revisions') {
        payload.updatedAt = serverTimestamp();
      }
      await updateDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, fullPath);
  }
}

export async function deleteJsonDocument(collectionPath: string, docId: string): Promise<void> {
  const segments = collectionPath.split('/').filter(Boolean);
  const fullPath = `${collectionPath}/${docId}`;
  const docRef =
    segments.length === 1
      ? doc(db, segments[0], docId)
      : doc(db, segments[0], segments[1], segments[2], docId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, fullPath);
  }
}

// ------------------------------------------------------------------
// Gerenciamento de Usuários
// ------------------------------------------------------------------
export async function loadAllUsersAndAdmins(): Promise<{
  users: UserProfile[];
  admins: AdminRecord[];
}> {
  try {
    const [usersSnap, adminsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'admins'), limit(100))),
    ]);
    const users = usersSnap.docs.map((d) => {
      const data = d.data() as UserProfile;
      return { ...data, status: data.status || 'active' };
    });
    users.sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));

    const admins = adminsSnap.docs.map((d) => d.data() as AdminRecord);
    return { users, admins };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserStatus(uid: string, status: UserStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function grantAdminAccess(target: UserProfile, grantedByUid: string): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', target.uid), {
      uid: target.uid,
      email: target.email,
      displayName: target.displayName.slice(0, MAX_DISPLAY_NAME_LEN),
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${target.uid}`);
  }
}

export async function revokeAdminAccess(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

export async function deleteUserProfileDoc(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

// ------------------------------------------------------------------
// Sistema / Extensões (Arquivos de Aplicações Editáveis)
// ------------------------------------------------------------------
function normalizeExtensionFolderPath(path: string): string {
  const cleaned = path.trim().replace(/^\/+|\/+$/g, '').slice(0, MAX_EXT_FOLDER_LEN);
  if (cleaned === SYSTEM_EXTENSIONS_BASE_PATH || cleaned.startsWith(`${SYSTEM_EXTENSIONS_BASE_PATH}/`)) {
    return cleaned;
  }
  return SYSTEM_EXTENSIONS_BASE_PATH;
}

export async function loadSystemExtensions(): Promise<SystemExtension[]> {
  try {
    const snap = await getDocs(query(collection(db, 'extensions'), limit(200)));
    const list = snap.docs.map((d) => d.data() as SystemExtension);
    list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'extensions');
  }
}

export async function createSystemExtension(
  authorName: string,
  input: {
    name: string;
    folderPath: string;
    description: string;
    language: ExtensionLanguage;
    code: string;
    enabled: boolean;
    version: string;
  }
): Promise<SystemExtension> {
  const id = generateSafeId('ext');
  const cleanName = input.name.trim().slice(0, MAX_EXT_NAME_LEN);
  if (!cleanName) throw new Error('Informe o nome da extensão.');
  const cleanPath = normalizeExtensionFolderPath(input.folderPath);
  const cleanDesc = input.description.trim().slice(0, MAX_EXT_DESC_LEN);
  const cleanCode = input.code.slice(0, MAX_CONTENT_LEN);
  const cleanVersion = (input.version.trim() || '1.0.0').slice(0, MAX_EXT_VERSION_LEN);
  const cleanAuthor = (authorName || 'Admin').trim().slice(0, MAX_DISPLAY_NAME_LEN);

  const payload = {
    id,
    name: cleanName,
    folderPath: cleanPath,
    description: cleanDesc,
    language: input.language,
    code: cleanCode,
    enabled: Boolean(input.enabled),
    version: cleanVersion,
    updatedBy: cleanAuthor,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'extensions', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `extensions/${id}`);
  }

  return {
    id,
    name: cleanName,
    folderPath: cleanPath,
    description: cleanDesc,
    language: input.language,
    code: cleanCode,
    enabled: Boolean(input.enabled),
    version: cleanVersion,
    updatedBy: cleanAuthor,
  };
}

export async function updateSystemExtension(
  extensionId: string,
  authorName: string,
  updates: {
    name: string;
    folderPath: string;
    description: string;
    language: ExtensionLanguage;
    code: string;
    enabled: boolean;
    version: string;
  }
): Promise<void> {
  const cleanName = updates.name.trim().slice(0, MAX_EXT_NAME_LEN);
  if (!cleanName) throw new Error('Informe o nome da extensão.');
  const cleanPath = normalizeExtensionFolderPath(updates.folderPath);
  const cleanDesc = updates.description.trim().slice(0, MAX_EXT_DESC_LEN);
  const cleanCode = updates.code.slice(0, MAX_CONTENT_LEN);
  const cleanVersion = (updates.version.trim() || '1.0.0').slice(0, MAX_EXT_VERSION_LEN);
  const cleanAuthor = (authorName || 'Admin').trim().slice(0, MAX_DISPLAY_NAME_LEN);

  try {
    await updateDoc(doc(db, 'extensions', extensionId), {
      name: cleanName,
      folderPath: cleanPath,
      description: cleanDesc,
      language: updates.language,
      code: cleanCode,
      enabled: Boolean(updates.enabled),
      version: cleanVersion,
      updatedBy: cleanAuthor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `extensions/${extensionId}`);
  }
}

export async function deleteSystemExtension(extensionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'extensions', extensionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `extensions/${extensionId}`);
  }
}

export async function seedStarterExtensions(authorName: string): Promise<void> {
  const cleanAuthor = (authorName || 'Admin').trim().slice(0, MAX_DISPLAY_NAME_LEN);
  const batch = writeBatch(db);

  const items: Omit<SystemExtension, 'createdAt' | 'updatedAt'>[] = [
    {
      id: generateSafeId('ext'),
      name: 'atalhos-wikidot.app.ts',
      folderPath: SYSTEM_EXTENSIONS_BASE_PATH,
      description: 'Extensão de atalhos de teclado e inserção rápida de macros Wikidot.',
      language: 'typescript',
      enabled: true,
      version: '1.2.0',
      updatedBy: cleanAuthor,
      code: `export interface WikidotShortcut {
  keys: string;
  macro: string;
  description: string;
}

export const defaultShortcuts: WikidotShortcut[] = [
  { keys: 'Ctrl+K', macro: '[[[slug|Texto]]]', description: 'Inserir link interno da Wiki' },
  { keys: 'Ctrl+Shift+T', macro: '[[toc]]', description: 'Inserir índice automático' },
  { keys: 'Ctrl+Shift+N', macro: '[[note]]\\n\\n[[/note]]', description: 'Inserir bloco de nota' },
];`,
    },
    {
      id: generateSafeId('ext'),
      name: 'verificador-links.app.ts',
      folderPath: SYSTEM_EXTENSIONS_BASE_PATH,
      description: 'Aplicação editável para auditoria de links internos quebrados entre artigos.',
      language: 'typescript',
      enabled: true,
      version: '1.0.4',
      updatedBy: cleanAuthor,
      code: `export function auditBrokenWikiLinks(
  knownSlugs: Set<string>,
  content: string
): string[] {
  const matches = content.matchAll(/\\[\\[\\[([^|\\]]+)/g);
  const missing: string[] = [];
  for (const m of matches) {
    const slug = m[1].trim().toLowerCase();
    if (!knownSlugs.has(slug)) {
      missing.push(slug);
    }
  }
  return missing;
}`,
    },
    {
      id: generateSafeId('ext'),
      name: 'exportador-json.app.json',
      folderPath: SYSTEM_EXTENSIONS_BASE_PATH,
      description: 'Configuração de manifesto para exportação estruturada da Wiki.',
      language: 'json',
      enabled: false,
      version: '0.9.0',
      updatedBy: cleanAuthor,
      code: `{
  "appId": "exportador-json",
  "displayName": "Exportador JSON da Wiki",
  "includeRevisions": true,
  "prettyPrint": true,
  "encoding": "utf-8"
}`,
    },
  ];

  for (const item of items) {
    batch.set(doc(db, 'extensions', item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'extensions');
  }
}
