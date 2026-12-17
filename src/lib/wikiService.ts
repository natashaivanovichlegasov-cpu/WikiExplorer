import {
  deleteUser,
  reauthenticateWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  generateSafeId,
  ID_REGEX,
  LGPD_POLICY_VERSION,
  MAX_CONTENT_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_EMAIL_LEN,
  MAX_FOLDER_NAME_LEN,
  MAX_MESSAGE_LEN,
  MAX_SLUG_LEN,
  MAX_SUMMARY_LEN,
  MAX_TITLE_LEN,
  REF_ID_REGEX,
  sanitizeTags,
  SLUG_REGEX,
  slugify,
  type DiscussionMessage,
  type UserPageType,
  type UserProfile,
  type UserWikiPage,
  type WikiArticle,
  type WikiFolder,
  type WikiRevision,
} from '../types/wiki';

function validateId(id: string, label: string): string {
  const clean = id.trim();
  if (!ID_REGEX.test(clean) || clean.length === 0 || clean.length > 128) {
    throw new Error(`${label} inválido.`);
  }
  return clean;
}

function validateRefId(id: string, label: string): string {
  const clean = id.trim();
  if (!REF_ID_REGEX.test(clean) || clean.length === 0 || clean.length > 128) {
    throw new Error(`${label} inválido.`);
  }
  return clean;
}

export async function ensureDefaultUserPages(
  uid: string,
  displayName: string
): Promise<void> {
  const cleanUid = validateId(uid, 'UID do usuário');
  const cleanName = (displayName || 'Usuário').trim().slice(0, MAX_DISPLAY_NAME_LEN);
  const personalId = `${cleanUid}_personal`;
  const talkId = `${cleanUid}_talk`;

  const personalRef = doc(db, 'userPages', personalId);
  const talkRef = doc(db, 'userPages', talkId);

  try {
    const [pSnap, tSnap] = await Promise.all([getDoc(personalRef), getDoc(talkRef)]);
    const batch = writeBatch(db);
    let needsCommit = false;

    if (!pSnap.exists()) {
      batch.set(personalRef, {
        id: personalId,
        ownerId: cleanUid,
        ownerName: cleanName,
        pageType: 'personal',
        title: `Página Pessoal de ${cleanName}`,
        content: `+ Olá, eu sou ${cleanName}\n\nBem-vindo à minha página pessoal no **WikiExplorer**.\n\n++ Sobre mim\n\nEdite esta página para apresentar seus interesses, projetos e links para seus artigos favoritos.`,
        isPublic: true,
        revision: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      needsCommit = true;
    }

    if (!tSnap.exists()) {
      batch.set(talkRef, {
        id: talkId,
        ownerId: cleanUid,
        ownerName: cleanName,
        pageType: 'talk',
        title: `Página de Discussão de ${cleanName}`,
        content: `+ Discussão de ${cleanName}\n\nUse o campo abaixo para deixar recados, dúvidas ou sugestões nesta página de discussão.`,
        isPublic: true,
        revision: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      needsCommit = true;
    }

    if (needsCommit) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userPages/${personalId}`);
  }
}

export async function syncUserProfile(
  user: User
): Promise<{ profile: UserProfile; isAdmin: boolean }> {
  const uid = validateId(user.uid, 'UID do usuário');
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Usuário')
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LEN);
  const email = (user.email || '').trim().slice(0, MAX_EMAIL_LEN);
  if (!email || email.length < 3) {
    throw new Error('Conta Google sem e-mail válido.');
  }

  let pendingConsent = false;
  try {
    pendingConsent =
      typeof window !== 'undefined' &&
      window.localStorage.getItem('wikiexplorer_pending_lgpd_consent') === LGPD_POLICY_VERSION;
  } catch {
    pendingConsent = false;
  }

  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    const photoURL = user.photoURL ? user.photoURL.slice(0, 500) : undefined;
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        displayName,
        email,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      if (pendingConsent) {
        payload.lgpdConsentAccepted = true;
        payload.lgpdConsentVersion = LGPD_POLICY_VERSION;
        payload.lgpdConsentAt = serverTimestamp();
      }
      await setDoc(userRef, payload);
      const freshSnap = await getDoc(userRef);
      profile = freshSnap.exists()
        ? (freshSnap.data() as UserProfile)
        : {
            uid,
            displayName,
            email,
            photoURL,
            status: 'active',
            lgpdConsentAccepted: pendingConsent || undefined,
            lgpdConsentVersion: pendingConsent ? LGPD_POLICY_VERSION : undefined,
          };
    } else {
      const existingData = snap.data() as Partial<UserProfile>;
      const updatePayload: Record<string, unknown> = {
        email,
        updatedAt: serverTimestamp(),
      };
      if (!existingData.displayName) {
        updatePayload.displayName = displayName;
      }
      if (!existingData.status) {
        updatePayload.status = 'active';
      }
      if (photoURL && existingData.photoURL) {
        updatePayload.photoURL = photoURL;
      }
      if (pendingConsent && !existingData.lgpdConsentAccepted) {
        updatePayload.lgpdConsentAccepted = true;
        updatePayload.lgpdConsentVersion = LGPD_POLICY_VERSION;
        updatePayload.lgpdConsentAt = serverTimestamp();
      }
      await updateDoc(userRef, updatePayload);
      const freshSnap = await getDoc(userRef);
      profile = freshSnap.exists()
        ? (freshSnap.data() as UserProfile)
        : {
            uid,
            displayName: existingData.displayName || displayName,
            email,
            photoURL: existingData.photoURL,
            status: existingData.status || 'active',
            lgpdConsentAccepted:
              pendingConsent || existingData.lgpdConsentAccepted || false,
            lgpdConsentVersion: pendingConsent
              ? LGPD_POLICY_VERSION
              : existingData.lgpdConsentVersion,
            lgpdConsentAt: existingData.lgpdConsentAt,
            lgpdConsentRevokedAt: existingData.lgpdConsentRevokedAt,
            createdAt: existingData.createdAt,
            updatedAt: existingData.updatedAt,
          };
    }
    if (pendingConsent) {
      try {
        window.localStorage.removeItem('wikiexplorer_pending_lgpd_consent');
      } catch {
        // ignore storage errors
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  await ensureDefaultUserPages(uid, profile.displayName || displayName);

  let isAdmin =
    Boolean(user.emailVerified) &&
    email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  if (!isAdmin && user.emailVerified) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      isAdmin = adminSnap.exists();
    } catch {
      isAdmin = false;
    }
  }

  return { profile, isAdmin };
}

export async function loadUserWikiPage(
  ownerId: string,
  pageType: UserPageType
): Promise<UserWikiPage | null> {
  const cleanUid = validateId(ownerId, 'UID do usuário');
  const pageId = `${cleanUid}_${pageType}`;
  try {
    const snap = await getDoc(doc(db, 'userPages', pageId));
    if (!snap.exists()) return null;
    return snap.data() as UserWikiPage;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `userPages/${pageId}`);
  }
}

export async function listPublicUserPages(): Promise<UserWikiPage[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'userPages'), where('isPublic', '==', true), limit(200))
    );
    const items = snap.docs.map((d) => d.data() as UserWikiPage);
    items.sort((a, b) => a.ownerName.localeCompare(b.ownerName, 'pt-BR'));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userPages');
  }
}

export async function saveUserWikiPage(
  page: UserWikiPage,
  updates: {
    title: string;
    content: string;
    isPublic: boolean;
    ownerName: string;
  }
): Promise<UserWikiPage> {
  const cleanTitle = updates.title.trim().slice(0, MAX_TITLE_LEN);
  if (!cleanTitle) throw new Error('O título da página é obrigatório.');
  const cleanContent = updates.content.slice(0, MAX_CONTENT_LEN);
  const cleanName = (updates.ownerName || page.ownerName).trim().slice(0, MAX_DISPLAY_NAME_LEN);
  const nextRevision = page.revision + 1;

  try {
    await updateDoc(doc(db, 'userPages', page.id), {
      ownerName: cleanName,
      title: cleanTitle,
      content: cleanContent,
      isPublic: Boolean(updates.isPublic),
      revision: nextRevision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userPages/${page.id}`);
  }

  return {
    ...page,
    ownerName: cleanName,
    title: cleanTitle,
    content: cleanContent,
    isPublic: Boolean(updates.isPublic),
    revision: nextRevision,
  };
}

export async function loadDiscussionMessages(pageId: string): Promise<DiscussionMessage[]> {
  const cleanPageId = validateId(pageId, 'ID da página');
  const path = `userPages/${cleanPageId}/messages`;
  try {
    const snap = await getDocs(query(collection(db, 'userPages', cleanPageId, 'messages'), limit(100)));
    const items = snap.docs.map((d) => d.data() as DiscussionMessage);
    items.sort((a, b) => {
      const aMs = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return aMs - bMs;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function postDiscussionMessage(
  pageId: string,
  authorId: string,
  authorName: string,
  body: string
): Promise<void> {
  const cleanPageId = validateId(pageId, 'ID da página');
  const cleanAuthorId = validateId(authorId, 'Autor');
  const cleanAuthorName = (authorName || 'Usuário').trim().slice(0, MAX_DISPLAY_NAME_LEN);
  const cleanBody = body.trim().slice(0, MAX_MESSAGE_LEN);
  if (!cleanBody) throw new Error('Escreva uma mensagem antes de enviar.');

  const msgId = generateSafeId('msg');
  try {
    await setDoc(doc(db, 'userPages', cleanPageId, 'messages', msgId), {
      id: msgId,
      pageId: cleanPageId,
      authorId: cleanAuthorId,
      authorName: cleanAuthorName,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `userPages/${cleanPageId}/messages/${msgId}`);
  }
}

export async function deleteDiscussionMessage(pageId: string, messageId: string): Promise<void> {
  const cleanPageId = validateId(pageId, 'ID da página');
  const cleanMsgId = validateId(messageId, 'ID da mensagem');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'userPages', cleanPageId, 'messages', cleanMsgId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `userPages/${cleanPageId}/messages/${cleanMsgId}`
    );
  }
}

export function subscribeUserWiki(
  uid: string,
  onFolders: (folders: WikiFolder[]) => void,
  onArticles: (articles: WikiArticle[]) => void
): () => void {
  const foldersQuery = query(
    collection(db, 'folders'),
    where('ownerId', '==', uid),
    limit(200)
  );
  const articlesQuery = query(
    collection(db, 'articles'),
    where('ownerId', '==', uid),
    limit(300)
  );

  const unsubFolders = onSnapshot(
    foldersQuery,
    (snapshot) => {
      const items: WikiFolder[] = snapshot.docs.map((d) => d.data() as WikiFolder);
      items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onFolders(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'folders');
    }
  );

  const unsubArticles = onSnapshot(
    articlesQuery,
    (snapshot) => {
      const items: WikiArticle[] = snapshot.docs.map((d) => d.data() as WikiArticle);
      items.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
      onArticles(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'articles');
    }
  );

  return () => {
    unsubFolders();
    unsubArticles();
  };
}

export async function createFolder(
  uid: string,
  name: string,
  parentId: string
): Promise<WikiFolder> {
  const cleanOwner = validateId(uid, 'Proprietário');
  const cleanParent = validateRefId(parentId, 'Pasta pai');
  const cleanName = name.trim().slice(0, MAX_FOLDER_NAME_LEN);
  if (!cleanName) {
    throw new Error('O nome da pasta não pode estar vazio.');
  }

  const folderId = generateSafeId('fld');
  const folderRef = doc(db, 'folders', folderId);
  const payload = {
    id: folderId,
    ownerId: cleanOwner,
    name: cleanName,
    parentId: cleanParent,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(folderRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `folders/${folderId}`);
  }

  return {
    id: folderId,
    ownerId: cleanOwner,
    name: cleanName,
    parentId: cleanParent,
  };
}

export async function renameFolder(folderId: string, newName: string): Promise<void> {
  const cleanId = validateId(folderId, 'ID da pasta');
  const cleanName = newName.trim().slice(0, MAX_FOLDER_NAME_LEN);
  if (!cleanName) {
    throw new Error('O nome da pasta não pode estar vazio.');
  }

  try {
    await updateDoc(doc(db, 'folders', cleanId), {
      name: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `folders/${cleanId}`);
  }
}

export async function moveFolder(
  folderId: string,
  newParentId: string,
  allFolders: WikiFolder[]
): Promise<void> {
  const cleanId = validateId(folderId, 'ID da pasta');
  const cleanParent = validateRefId(newParentId, 'Pasta destino');
  if (cleanId === cleanParent) {
    throw new Error('Uma pasta não pode ser movida para dentro dela mesma.');
  }

  // Prevent cycles
  let cursor = cleanParent;
  while (cursor !== 'root') {
    if (cursor === cleanId) {
      throw new Error('Não é possível mover uma pasta para uma de suas subpastas.');
    }
    const parent = allFolders.find((f) => f.id === cursor);
    cursor = parent ? parent.parentId : 'root';
  }

  try {
    await updateDoc(doc(db, 'folders', cleanId), {
      parentId: cleanParent,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `folders/${cleanId}`);
  }
}

export async function deleteFolderTree(
  uid: string,
  folderId: string,
  allFolders: WikiFolder[],
  allArticles: WikiArticle[]
): Promise<void> {
  const cleanId = validateId(folderId, 'ID da pasta');
  const folderIdsToDelete = new Set<string>([cleanId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const f of allFolders) {
      if (folderIdsToDelete.has(f.parentId) && !folderIdsToDelete.has(f.id)) {
        folderIdsToDelete.add(f.id);
        expanded = true;
      }
    }
  }

  const articlesToDelete = allArticles.filter((a) => folderIdsToDelete.has(a.folderId));
  const refsToDelete: ReturnType<typeof doc>[] = [];

  for (const article of articlesToDelete) {
    try {
      const revSnap = await getDocs(
        query(
          collection(db, 'articles', article.id, 'revisions'),
          where('ownerId', '==', uid),
          limit(100)
        )
      );
      for (const r of revSnap.docs) {
        refsToDelete.push(r.ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `articles/${article.id}/revisions`);
    }
    refsToDelete.push(doc(db, 'articles', article.id));
  }

  for (const fId of folderIdsToDelete) {
    refsToDelete.push(doc(db, 'folders', fId));
  }

  try {
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      const slice = refsToDelete.slice(i, i + 400);
      for (const ref of slice) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `folders/${cleanId}`);
  }
}

export async function createArticle(
  uid: string,
  authorName: string,
  input: {
    title: string;
    slug?: string;
    folderId: string;
    content: string;
    tags: string[];
    isPinned?: boolean;
    summary?: string;
  }
): Promise<WikiArticle> {
  const cleanOwner = validateId(uid, 'Proprietário');
  const cleanFolder = validateRefId(input.folderId, 'Pasta');
  const cleanTitle = input.title.trim().slice(0, MAX_TITLE_LEN);
  if (!cleanTitle) {
    throw new Error('O título do artigo é obrigatório.');
  }
  const cleanSlug = slugify(input.slug?.trim() ? input.slug : cleanTitle).slice(0, MAX_SLUG_LEN);
  if (!SLUG_REGEX.test(cleanSlug)) {
    throw new Error('O identificador (slug) deve conter apenas letras minúsculas, números e hifens.');
  }
  const cleanContent = input.content.slice(0, MAX_CONTENT_LEN);
  const cleanTags = sanitizeTags(input.tags);
  const cleanAuthor = (authorName || 'Usuário').trim().slice(0, MAX_DISPLAY_NAME_LEN) || 'Usuário';
  const cleanSummary = (input.summary || 'Criação inicial do artigo').trim().slice(0, MAX_SUMMARY_LEN);

  const articleId = generateSafeId('art');
  const revisionId = generateSafeId('rev');

  const articlePayload = {
    id: articleId,
    ownerId: cleanOwner,
    authorName: cleanAuthor,
    folderId: cleanFolder,
    slug: cleanSlug,
    title: cleanTitle,
    content: cleanContent,
    tags: cleanTags,
    revision: 1,
    isPinned: Boolean(input.isPinned),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const revisionPayload = {
    id: revisionId,
    articleId,
    ownerId: cleanOwner,
    authorName: cleanAuthor,
    title: cleanTitle,
    content: cleanContent,
    summary: cleanSummary,
    revision: 1,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'articles', articleId), articlePayload);
    batch.set(doc(db, 'articles', articleId, 'revisions', revisionId), revisionPayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `articles/${articleId}`);
  }

  return {
    id: articleId,
    ownerId: cleanOwner,
    authorName: cleanAuthor,
    folderId: cleanFolder,
    slug: cleanSlug,
    title: cleanTitle,
    content: cleanContent,
    tags: cleanTags,
    revision: 1,
    isPinned: Boolean(input.isPinned),
  };
}

export async function updateArticle(
  uid: string,
  authorName: string,
  article: WikiArticle,
  updates: {
    title: string;
    slug: string;
    content: string;
    tags: string[];
  },
  summary: string
): Promise<number> {
  const cleanOwner = validateId(uid, 'Proprietário');
  const cleanId = validateId(article.id, 'ID do artigo');
  const cleanTitle = updates.title.trim().slice(0, MAX_TITLE_LEN);
  if (!cleanTitle) {
    throw new Error('O título do artigo é obrigatório.');
  }
  const cleanSlug = slugify(updates.slug.trim() ? updates.slug : cleanTitle).slice(0, MAX_SLUG_LEN);
  if (!SLUG_REGEX.test(cleanSlug)) {
    throw new Error('O identificador (slug) deve conter apenas letras minúsculas, números e hifens.');
  }
  const cleanContent = updates.content.slice(0, MAX_CONTENT_LEN);
  const cleanTags = sanitizeTags(updates.tags);
  const cleanAuthor = (authorName || article.authorName || 'Usuário')
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LEN);
  const cleanSummary = (summary.trim() || `Atualização para revisão ${article.revision + 1}`).slice(
    0,
    MAX_SUMMARY_LEN
  );

  const nextRevision = article.revision + 1;
  const revisionId = generateSafeId('rev');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'articles', cleanId), {
      title: cleanTitle,
      slug: cleanSlug,
      content: cleanContent,
      tags: cleanTags,
      authorName: cleanAuthor,
      revision: nextRevision,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'articles', cleanId, 'revisions', revisionId), {
      id: revisionId,
      articleId: cleanId,
      ownerId: article.ownerId || cleanOwner,
      authorName: cleanAuthor,
      title: cleanTitle,
      content: cleanContent,
      summary: cleanSummary,
      revision: nextRevision,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `articles/${cleanId}`);
  }

  return nextRevision;
}

export async function moveArticle(articleId: string, newFolderId: string): Promise<void> {
  const cleanId = validateId(articleId, 'ID do artigo');
  const cleanFolder = validateRefId(newFolderId, 'Pasta destino');
  try {
    await updateDoc(doc(db, 'articles', cleanId), {
      folderId: cleanFolder,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `articles/${cleanId}`);
  }
}

export async function togglePinArticle(articleId: string, isPinned: boolean): Promise<void> {
  const cleanId = validateId(articleId, 'ID do artigo');
  try {
    await updateDoc(doc(db, 'articles', cleanId), {
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `articles/${cleanId}`);
  }
}

export async function toggleArticleLock(articleId: string, isLocked: boolean): Promise<void> {
  const cleanId = validateId(articleId, 'ID do artigo');
  try {
    await updateDoc(doc(db, 'articles', cleanId), {
      isLocked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `articles/${cleanId}`);
  }
}

export async function updateLgpdConsent(
  uid: string,
  accepted: boolean
): Promise<UserProfile | null> {
  const cleanUid = validateId(uid, 'UID do usuário');
  const userRef = doc(db, 'users', cleanUid);
  const payload: Record<string, unknown> = {
    lgpdConsentAccepted: accepted,
    lgpdConsentVersion: LGPD_POLICY_VERSION,
    updatedAt: serverTimestamp(),
  };

  if (accepted) {
    payload.lgpdConsentAt = serverTimestamp();
    payload.lgpdConsentRevokedAt = deleteField();
  } else {
    payload.lgpdConsentRevokedAt = serverTimestamp();
  }

  try {
    await updateDoc(userRef, payload);
    const snap = await getDoc(userRef);
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${cleanUid}`);
  }
}

export async function rectifyUserProfile(
  uid: string,
  input: { displayName: string; removePhoto?: boolean }
): Promise<UserProfile | null> {
  const cleanUid = validateId(uid, 'UID do usuário');
  const cleanName = input.displayName.trim().slice(0, MAX_DISPLAY_NAME_LEN);
  if (!cleanName) {
    throw new Error('O nome de exibição não pode ficar vazio.');
  }

  const userRef = doc(db, 'users', cleanUid);
  const payload: Record<string, unknown> = {
    displayName: cleanName,
    updatedAt: serverTimestamp(),
  };
  if (input.removePhoto) {
    payload.photoURL = deleteField();
  }

  try {
    await updateDoc(userRef, payload);

    for (const pageType of ['personal', 'talk'] as const) {
      const pageRef = doc(db, 'userPages', `${cleanUid}_${pageType}`);
      const pageSnap = await getDoc(pageRef);
      if (pageSnap.exists()) {
        const existingPage = pageSnap.data() as UserWikiPage;
        await updateDoc(pageRef, {
          ownerName: cleanName,
          revision: existingPage.revision + 1,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const updatedSnap = await getDoc(userRef);
    return updatedSnap.exists() ? (updatedSnap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${cleanUid}`);
  }
}

export async function deletePersonalAccountData(user: User): Promise<void> {
  const cleanUid = validateId(user.uid, 'UID do usuário');
  const refsToDelete: ReturnType<typeof doc>[] = [];

  try {
    // 1. Apagar artigos desbloqueados e respectivas revisões do titular
    const articlesSnap = await getDocs(
      query(collection(db, 'articles'), where('ownerId', '==', cleanUid), limit(300))
    );
    for (const artDoc of articlesSnap.docs) {
      const art = artDoc.data() as WikiArticle;
      if (art.isLocked) continue;
      const revSnap = await getDocs(
        query(
          collection(db, 'articles', artDoc.id, 'revisions'),
          where('ownerId', '==', cleanUid),
          limit(100)
        )
      );
      for (const r of revSnap.docs) {
        refsToDelete.push(r.ref);
      }
      refsToDelete.push(artDoc.ref);
    }

    // 2. Apagar pastas criadas pelo titular
    const foldersSnap = await getDocs(
      query(collection(db, 'folders'), where('ownerId', '==', cleanUid), limit(200))
    );
    for (const fDoc of foldersSnap.docs) {
      refsToDelete.push(fDoc.ref);
    }

    // 3. Apagar mensagens das páginas pessoais/discussão e depois as próprias páginas
    const pageDeleteRefs: ReturnType<typeof doc>[] = [];
    for (const pageType of ['personal', 'talk'] as const) {
      const pageId = `${cleanUid}_${pageType}`;
      const pageRef = doc(db, 'userPages', pageId);
      const pageSnap = await getDoc(pageRef);
      if (pageSnap.exists()) {
        const msgSnap = await getDocs(
          query(collection(db, 'userPages', pageId, 'messages'), limit(200))
        );
        for (const mDoc of msgSnap.docs) {
          refsToDelete.push(mDoc.ref);
        }
        pageDeleteRefs.push(pageRef);
      }
    }

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    if (pageDeleteRefs.length > 0) {
      const pageBatch = writeBatch(db);
      for (const ref of pageDeleteRefs) {
        pageBatch.delete(ref);
      }
      await pageBatch.commit();
    }

    // 4. Apagar o registro de perfil privado do titular
    await deleteDoc(doc(db, 'users', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${cleanUid}`);
  }

  try {
    await deleteUser(user);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/requires-recent-login') {
      try {
        await reauthenticateWithPopup(user, googleProvider);
        await deleteUser(user);
        return;
      } catch {
        await signOut(auth);
        return;
      }
    }
    await signOut(auth);
  }
}

export async function deleteArticle(uid: string, articleId: string): Promise<void> {
  const cleanId = validateId(articleId, 'ID do artigo');
  const refsToDelete: ReturnType<typeof doc>[] = [];

  try {
    const revSnap = await getDocs(
      query(
        collection(db, 'articles', cleanId, 'revisions'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    for (const r of revSnap.docs) {
      refsToDelete.push(r.ref);
    }
    refsToDelete.push(doc(db, 'articles', cleanId));

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      const slice = refsToDelete.slice(i, i + 400);
      for (const ref of slice) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `articles/${cleanId}`);
  }
}

export async function loadArticleRevisions(uid: string, articleId: string): Promise<WikiRevision[]> {
  const cleanId = validateId(articleId, 'ID do artigo');
  const path = `articles/${cleanId}/revisions`;
  try {
    const snap = await getDocs(
      query(collection(db, 'articles', cleanId, 'revisions'), where('ownerId', '==', uid), limit(30))
    );
    const items = snap.docs.map((d) => d.data() as WikiRevision);
    items.sort((a, b) => b.revision - a.revision);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedStarterWiki(uid: string, authorName: string): Promise<void> {
  const cleanOwner = validateId(uid, 'Proprietário');
  const cleanAuthor = (authorName || 'Usuário').trim().slice(0, MAX_DISPLAY_NAME_LEN) || 'Usuário';

  const docFolderId = generateSafeId('fld');
  const guidesFolderId = generateSafeId('fld');
  const notesFolderId = generateSafeId('fld');

  const homeId = generateSafeId('art');
  const syntaxId = generateSafeId('art');
  const foldersGuideId = generateSafeId('art');

  const batch = writeBatch(db);

  const folders = [
    { id: docFolderId, name: 'Documentação', parentId: 'root' },
    { id: guidesFolderId, name: 'Guias Rápidos', parentId: docFolderId },
    { id: notesFolderId, name: 'Notas e Projetos', parentId: 'root' },
  ];

  for (const f of folders) {
    batch.set(doc(db, 'folders', f.id), {
      id: f.id,
      ownerId: cleanOwner,
      name: f.name,
      parentId: f.parentId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterArticles = [
    {
      id: homeId,
      folderId: 'root',
      slug: 'inicio',
      title: 'Página Inicial da Wiki',
      isPinned: true,
      tags: ['inicio', 'bem-vindo'],
      content: `[[toc]]

+ Bem-vindo ao WikiExplorer

Esta é uma Wiki inspirada na simplicidade direta do **Wikidot**, organizada visualmente como o **Explorador de Arquivos do Windows**. Tudo o que você escreve é sincronizado com segurança no Firebase usando sua conta Google.

++ Como navegar

* Use a **árvore de pastas à esquerda** para expandir categorias e abrir artigos rapidamente.
* Clique duas vezes em qualquer pasta no painel principal para entrar nela, ou use a **barra de endereços** acima para voltar um nível.
* Crie links internos entre páginas usando colchetes triplos, por exemplo: [[[sintaxe-wikidot|Guia de Sintaxe Wikidot]]] ou [[[organizacao-pastas|Organização em Pastas]]].

[[note]]
Links internos em **azul** apontam para artigos existentes. Links em **vermelho tracejado** (como [[[nova-ideia|Criar Página Nova Ideia]]]) permitem criar o artigo na hora com apenas um clique.
[[/note]]

++ Recursos principais

||~ Recurso ||~ Como funciona ||
|| Árvore estilo Windows || Pastas aninhadas, Acesso Rápido, barra de endereços e modo Detalhes/Grade ||
|| Simplicidade Wikidot || Sintaxe leve, links internos \`[[[pagina]]]\`, tabelas e índice automático ||
|| Histórico de revisões || Cada edição gera um snapshot restaurável no Firebase ||`,
    },
    {
      id: syntaxId,
      folderId: guidesFolderId,
      slug: 'sintaxe-wikidot',
      title: 'Sintaxe do Wikidot',
      isPinned: true,
      tags: ['sintaxe', 'guia', 'wikidot'],
      content: `[[toc]]

+ Referência Rápida de Sintaxe

O WikiExplorer aceita tanto a sintaxe clássica do **Wikidot** quanto marcações comuns em **Markdown**.

++ Títulos e seções

* \`+ Título principal\` (ou \`# Título\`)
* \`++ Subtítulo\` (ou \`## Subtítulo\`)
* \`+++ Subseção\` (ou \`### Subseção\`)
* \`[[toc]]\` insere automaticamente o índice da página.

++ Formatação de texto

* **Negrito** usando \`**texto**\`
* //Itálico// usando \`//texto//\`
* __Sublinhado__ usando \`__texto__\`
* --Tachado-- usando \`--texto--\`
* Código inline com \`{{comando}}\` ou crases simples

++ Blocos de código e avisos

[[code type="typescript"]]
interface WikiArticle {
  slug: string;
  title: string;
  revision: number;
}
[[/code]]

[[warning]]
Lembre-se de informar um resumo curto ao salvar alterações importantes para facilitar a consulta no histórico de revisões.
[[/warning]]`,
    },
    {
      id: foldersGuideId,
      folderId: docFolderId,
      slug: 'organizacao-pastas',
      title: 'Organização em Pastas',
      isPinned: false,
      tags: ['pastas', 'arquitetura'],
      content: `+ Estrutura Estilo Explorador de Arquivos

Ao contrário de wikis planas onde dezenas de páginas ficam soltas, aqui você classifica os artigos dentro de uma hierarquia clara de pastas.

++ Boas práticas

# Crie pastas principais por tema (ex.: **Documentação**, **Projetos**, **Referências**).
# Use **Fixar no Acesso Rápido** nos artigos que você consulta todos os dias.
# Clique nos cabeçalhos da tabela no modo **Detalhes** para ordenar por nome, data de modificação ou tamanho.

Voltar para a [[[inicio|Página Inicial da Wiki]]].`,
    },
  ];

  for (const art of starterArticles) {
    const revId = generateSafeId('rev');
    batch.set(doc(db, 'articles', art.id), {
      id: art.id,
      ownerId: cleanOwner,
      authorName: cleanAuthor,
      folderId: art.folderId,
      slug: art.slug,
      title: art.title,
      content: art.content,
      tags: art.tags,
      revision: 1,
      isPinned: art.isPinned,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'articles', art.id, 'revisions', revId), {
      id: revId,
      articleId: art.id,
      ownerId: cleanOwner,
      authorName: cleanAuthor,
      title: art.title,
      content: art.content,
      summary: 'Wiki inicial criada',
      revision: 1,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'starter-wiki');
  }
}
