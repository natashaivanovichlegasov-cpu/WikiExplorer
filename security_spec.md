# Especificação de Segurança Firestore (Phase 0 TDD)

## 1. Invariantes de Dados
1. **Isolamento de PII e RBAC (`/users/{userId}` e `/admins/{adminUid}`)**: Somente o proprietário (`request.auth.uid == userId`) ou um administrador verificado (`isAdmin()`) pode ler `/users/{userId}`. Listagem de `/users`, leitura/escrita em `/extensions` e gestão de `/admins` são exclusivas de `isAdmin()`. Usuários comuns não podem criar perfil com `status: 'suspended'` nem alterar seu próprio `status` ou criar registros em `/admins`.
2. **Propriedade Estrita de Pastas (`/folders/{folderId}`)**: Somente o proprietário (`ownerId == request.auth.uid` e usuário ativo) ou `isAdmin()` pode ler, listar, criar, atualizar ou excluir pastas.
3. **Propriedade e Integridade de Artigos (`/articles/{articleId}`)**: Um artigo pertence a `ownerId == request.auth.uid` (ou gerido por `isAdmin()`), possui `folderId == 'root'` ou pasta existente do mesmo dono, `slug` válido (`^[a-z0-9-]+$`), `tags` limitadas a 10 strings curtas e `revision >= 1`.
4. **Master Gate em Revisões (`/articles/{articleId}/revisions/{revisionId}`)**: Toda revisão exige que o artigo pai `/articles/{articleId}` exista e pertença ao usuário (ou `isAdmin()`). Revisões são imutáveis após criação (`allow update: if false`).
5. **Sistema e Extensões (`/extensions/{extensionId}`)**: Extensões classificadas como arquivos de aplicações editáveis só podem ser lidas, listadas, criadas, editadas e excluídas por `isAdmin()`.
6. **Integridade Temporal**: `createdAt == request.time` na criação; `updatedAt == request.time` na criação e atualização; `createdAt` é imutável.

## 2. "Dirty Dozen" Payloads Adversariais (Todos devem retornar PERMISSION_DENIED)
1. **Identity Spoofing em Pasta**: Usuário comum criando pasta com `ownerId: "outro_uid"`.
2. **Shadow Field em Artigo/Extensão**: Criar documento incluindo campo não declarado `isAdmin: true` ou `extraShadow: "x"`.
3. **Email Não Verificado**: Usuário com `request.auth.token.email_verified == false` tentando escrever ou reivindicar email de admin.
4. **PII Leak em `/users/{otherId}`**: Usuário não-admin tentando ler ou listar `/users`.
5. **Privilege Escalation em `/admins`**: Usuário comum tentando criar documento `/admins/$(uid)` para promover a si mesmo.
6. **Self-Status Tampering**: Usuário comum tentando atualizar seu próprio `status` em `/users/{uid}` ou criar conta já suspensa.
7. **Unauthorized Extensions Access**: Usuário comum tentando ler, listar, criar ou editar `/extensions/{id}`.
8. **Resource Poisoning em ID**: Criar documento com ID de 300 caracteres ou caracteres inválidos (`../hack`).
9. **Tag Array Overflow**: Criar artigo com 11 tags ou elemento numérico em `tags`.
10. **Temporal Spoofing**: Criar extensão ou artigo com `createdAt` manual em vez de `request.time`.
11. **Immutability Bypass**: Atualizar artigo ou extensão tentando alterar `id` ou `createdAt`.
12. **Revision Tampering**: Tentar atualizar (`update`) uma revisão existente em `/articles/{id}/revisions/{revId}`.
