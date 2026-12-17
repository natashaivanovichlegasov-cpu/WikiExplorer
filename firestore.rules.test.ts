/**
 * Verification specification for the "Dirty Dozen" adversarial payloads
 * against firestore.rules. Every case below is designed to receive PERMISSION_DENIED.
 */
export interface AdversarialPayloadCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  description: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 'DD-01',
    collection: 'folders',
    operation: 'create',
    description: 'Identity Spoofing: non-admin ownerId does not match request.auth.uid',
    payload: { id: 'f1', ownerId: 'victim_uid', name: 'Hack', parentId: 'root' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    collection: 'articles',
    operation: 'create',
    description: 'Shadow Field Injection: unexpected isAdmin field',
    payload: { id: 'a1', ownerId: 'attacker_uid', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    collection: 'admins',
    operation: 'create',
    description: 'Unverified Email Admin Spoof: email_verified is false',
    payload: { uid: 'spoof', email: 'natashaivanovichlegasov@gmail.com' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    collection: 'users',
    operation: 'list',
    description: 'PII Blanket List: non-admin listing all user profiles',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    collection: 'admins',
    operation: 'create',
    description: 'Privilege Escalation: non-admin attempting self-promotion in /admins',
    payload: { uid: 'attacker_uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    collection: 'users',
    operation: 'update',
    description: 'Self-Status Mutation: non-admin trying to modify status field',
    payload: { status: 'active' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    collection: 'extensions',
    operation: 'list',
    description: 'Unauthorized System Access: non-admin reading system extensions',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    collection: 'articles',
    operation: 'create',
    description: 'ID Poisoning: document ID exceeds 128 chars or contains invalid characters',
    payload: { id: '../invalid_id' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    collection: 'articles',
    operation: 'create',
    description: 'Array Overflow / Type Poisoning: 11 tags or numeric element in tags',
    payload: { tags: [123] },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    collection: 'extensions',
    operation: 'create',
    description: 'Temporal Spoofing: client-supplied createdAt timestamp instead of request.time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    collection: 'articles',
    operation: 'update',
    description: 'Immortal Field Mutation: trying to change createdAt on update',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    collection: 'articles/a1/revisions',
    operation: 'update',
    description: 'Revision Tampering: attempting to mutate an immutable revision record',
    payload: { content: 'tampered' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
