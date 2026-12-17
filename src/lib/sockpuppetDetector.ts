import type { UserProfile, UserWikiPage, WikiArticle } from '../types/wiki';

export interface SockpuppetSignal {
  code:
    | 'email-canonico'
    | 'email-local'
    | 'avatar-identico'
    | 'nome-similar'
    | 'criacao-proxima'
    | 'conteudo-similar'
    | 'vinculo-manual';
  severity: 'high' | 'medium' | 'low';
  label: string;
  detail: string;
  weight: number;
}

export interface SockpuppetPairMatch {
  id: string;
  userA: UserProfile;
  userB: UserProfile;
  score: number;
  signals: SockpuppetSignal[];
}

export interface AccountCheckSummary {
  uid: string;
  articleCount: number;
  userPageCount: number;
  riskScore: number;
  matchedUids: string[];
  topSignals: string[];
}

export interface SockpuppetAnalysisReport {
  pairs: SockpuppetPairMatch[];
  byUid: Record<string, AccountCheckSummary>;
}

function normalizeCanonicalEmail(rawEmail: string): {
  canonical: string;
  localClean: string;
  domain: string;
} {
  const lower = rawEmail.trim().toLowerCase();
  const atIdx = lower.indexOf('@');
  if (atIdx === -1) return { canonical: lower, localClean: lower, domain: '' };
  const local = lower.slice(0, atIdx);
  let domain = lower.slice(atIdx + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  const plusIdx = local.indexOf('+');
  const withoutPlus = plusIdx !== -1 ? local.slice(0, plusIdx) : local;
  const localClean = domain === 'gmail.com' ? withoutPlus.replace(/\./g, '') : withoutPlus;
  return {
    canonical: `${localClean}@${domain}`,
    localClean,
    domain,
  };
}

function normalizeNameBase(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(?:alt|clone|fantoche|bot|test|teste|oficial|\d+)$/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      matches += 1;
    }
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

function buildShingles(texts: string[]): Set<string> {
  const joined = texts
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ');
  const words = joined.split(/\s+/).filter((w) => w.length >= 3);
  const shingles = new Set<string>();
  for (let i = 0; i <= words.length - 3; i += 1) {
    shingles.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return shingles;
}

function extractExternalDomains(texts: string[]): Set<string> {
  const domains = new Set<string>();
  const rx = /https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi;
  for (const t of texts) {
    let m: RegExpExecArray | null;
    while ((m = rx.exec(t)) !== null) {
      const host = m[1].toLowerCase().replace(/^www\./, '');
      if (host !== 'exemplo.com') domains.add(host);
    }
  }
  return domains;
}

function getCreatedMs(u: UserProfile): number | null {
  if (u.createdAt && typeof u.createdAt.toMillis === 'function') {
    return u.createdAt.toMillis();
  }
  return null;
}

export function analyzeSockpuppets(
  users: UserProfile[],
  articles: WikiArticle[],
  userPages: UserWikiPage[]
): SockpuppetAnalysisReport {
  const articlesByUid = new Map<string, WikiArticle[]>();
  for (const a of articles) {
    const list = articlesByUid.get(a.ownerId) || [];
    list.push(a);
    articlesByUid.set(a.ownerId, list);
  }

  const pagesByUid = new Map<string, UserWikiPage[]>();
  for (const p of userPages) {
    const list = pagesByUid.get(p.ownerId) || [];
    list.push(p);
    pagesByUid.set(p.ownerId, list);
  }

  const shinglesByUid = new Map<string, Set<string>>();
  const domainsByUid = new Map<string, Set<string>>();
  const emailInfoByUid = new Map<string, ReturnType<typeof normalizeCanonicalEmail>>();

  for (const u of users) {
    emailInfoByUid.set(u.uid, normalizeCanonicalEmail(u.email));
    const userTexts = [
      ...(articlesByUid.get(u.uid) || []).map((a) => `${a.title} ${a.content}`),
      ...(pagesByUid.get(u.uid) || []).map((p) => p.content),
    ];
    shinglesByUid.set(u.uid, buildShingles(userTexts));
    domainsByUid.set(u.uid, extractExternalDomains(userTexts));
  }

  const pairs: SockpuppetPairMatch[] = [];
  const byUid: Record<string, AccountCheckSummary> = {};

  for (const u of users) {
    byUid[u.uid] = {
      uid: u.uid,
      articleCount: (articlesByUid.get(u.uid) || []).length,
      userPageCount: (pagesByUid.get(u.uid) || []).length,
      riskScore:
        u.verificationStatus === 'sockpuppet'
          ? 100
          : u.verificationStatus === 'suspect'
          ? 65
          : 0,
      matchedUids: [],
      topSignals: [],
    };
  }

  for (let i = 0; i < users.length; i += 1) {
    for (let j = i + 1; j < users.length; j += 1) {
      const a = users[i];
      const b = users[j];
      const signals: SockpuppetSignal[] = [];

      // 1. Vínculo manual administrativo
      if (a.sockpuppetMasterUid === b.uid || b.sockpuppetMasterUid === a.uid) {
        signals.push({
          code: 'vinculo-manual',
          severity: 'high',
          label: 'Vínculo administrativo registrado',
          detail: 'Conta vinculada manualmente pela administração como possível fantoche.',
          weight: 70,
        });
      }

      // 2. E-mail canônico Google (+alias / pontos)
      const mailA = emailInfoByUid.get(a.uid)!;
      const mailB = emailInfoByUid.get(b.uid)!;
      if (mailA.canonical && mailA.canonical === mailB.canonical) {
        signals.push({
          code: 'email-canonico',
          severity: 'high',
          label: 'Mesmo endereço canônico Google',
          detail: `Ambos os e-mails resolvem para ${mailA.canonical} (variação de pontos ou +alias).`,
          weight: 60,
        });
      } else if (
        mailA.localClean.length >= 4 &&
        (mailA.localClean === mailB.localClean || diceSimilarity(mailA.localClean, mailB.localClean) >= 0.85)
      ) {
        signals.push({
          code: 'email-local',
          severity: 'medium',
          label: 'Prefixo de e-mail muito semelhante',
          detail: `Identificadores próximos: "${mailA.localClean}" e "${mailB.localClean}".`,
          weight: 32,
        });
      }

      // 3. Mesma foto de perfil
      if (a.photoURL && b.photoURL && a.photoURL === b.photoURL) {
        signals.push({
          code: 'avatar-identico',
          severity: 'high',
          label: 'Foto de perfil idêntica',
          detail: 'As duas contas utilizam exatamente a mesma URL de avatar Google.',
          weight: 45,
        });
      }

      // 4. Nome semelhante ou padrão numerado
      const baseA = normalizeNameBase(a.displayName);
      const baseB = normalizeNameBase(b.displayName);
      if (
        baseA.length >= 3 &&
        baseB.length >= 3 &&
        (baseA === baseB || diceSimilarity(baseA, baseB) >= 0.8)
      ) {
        signals.push({
          code: 'nome-similar',
          severity: 'medium',
          label: 'Nomes de exibição correlatos',
          detail: `Padrão de nome semelhante entre "${a.displayName}" e "${b.displayName}".`,
          weight: 28,
        });
      }

      // 5. Proximidade temporal de criação
      const msA = getCreatedMs(a);
      const msB = getCreatedMs(b);
      if (msA !== null && msB !== null) {
        const diffMin = Math.abs(msA - msB) / 60000;
        if (diffMin <= 60) {
          signals.push({
            code: 'criacao-proxima',
            severity: 'medium',
            label: 'Cadastro em janela simultânea',
            detail: `Contas registradas com apenas ${Math.max(1, Math.round(diffMin))} min de diferença.`,
            weight: 25,
          });
        } else if (diffMin <= 1440) {
          signals.push({
            code: 'criacao-proxima',
            severity: 'low',
            label: 'Cadastro no mesmo período (24h)',
            detail: `Contas criadas com ${Math.round(diffMin / 60)}h de intervalo.`,
            weight: 12,
          });
        }
      }

      // 6. Conteúdo ou domínios externos duplicados nos artigos/páginas
      const shA = shinglesByUid.get(a.uid)!;
      const shB = shinglesByUid.get(b.uid)!;
      if (shA.size >= 8 && shB.size >= 8) {
        let intersect = 0;
        for (const s of shA) {
          if (shB.has(s)) intersect += 1;
        }
        const union = shA.size + shB.size - intersect;
        const jaccard = union > 0 ? intersect / union : 0;
        if (jaccard >= 0.35) {
          signals.push({
            code: 'conteudo-similar',
            severity: 'high',
            label: 'Texto altamente coincidente',
            detail: `${Math.round(jaccard * 100)}% de sobreposição textual entre artigos/páginas das duas contas.`,
            weight: 38,
          });
        }
      }

      const domA = domainsByUid.get(a.uid)!;
      const domB = domainsByUid.get(b.uid)!;
      if (domA.size > 0 && domB.size > 0) {
        const sharedDomains: string[] = [];
        for (const d of domA) {
          if (domB.has(d)) sharedDomains.push(d);
        }
        if (sharedDomains.length > 0) {
          signals.push({
            code: 'conteudo-similar',
            severity: 'low',
            label: 'Domínios externos em comum',
            detail: `Ambas citam os mesmos domínios: ${sharedDomains.slice(0, 3).join(', ')}.`,
            weight: 14,
          });
        }
      }

      if (signals.length > 0) {
        const score = Math.min(
          100,
          signals.reduce((acc, s) => acc + s.weight, 0)
        );
        // Ignore ultra-low single-signal coincidences unless score >= 20
        if (score >= 20) {
          pairs.push({
            id: `${a.uid}__${b.uid}`,
            userA: a,
            userB: b,
            score,
            signals,
          });

          for (const [selfUid, otherUid] of [
            [a.uid, b.uid],
            [b.uid, a.uid],
          ] as const) {
            const summary = byUid[selfUid];
            summary.riskScore = Math.max(summary.riskScore, score);
            if (!summary.matchedUids.includes(otherUid)) {
              summary.matchedUids.push(otherUid);
            }
            for (const sig of signals) {
              if (!summary.topSignals.includes(sig.label) && summary.topSignals.length < 3) {
                summary.topSignals.push(sig.label);
              }
            }
          }
        }
      }
    }
  }

  pairs.sort((x, y) => y.score - x.score);
  return { pairs, byUid };
}
