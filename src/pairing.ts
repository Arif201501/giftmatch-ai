// GiftMatch draw engine — algorithm_version "giftmatch-draw-v1".
//
// Deterministic, transparent pairing. No LLM, no Math.random, no Date.now
// anywhere in the draw path: the seed is a pure function of the canonical
// group input, so anyone can re-run the exact same shuffle and check the
// result against the published receipt.
//
// Pipeline: canonicalise -> feasibility check -> seeded Fisher-Yates ->
// swap fix-point repair -> MRV backtracking fallback -> independent
// verification -> receipt (seed, input hash, per-pair commitments).

export const ALGORITHM_VERSION = 'giftmatch-draw-v1';

export interface DrawInput {
  groupId: string;
  /** Participant ids (names work; must be unique). Order does not matter. */
  participants: string[];
  /** Exclusion rules as [a, b] pairs. One rule blocks both directions. */
  exclusions: Array<[string, string]>;
  /** Last year's pairings as [giver, receiver] — forbidden to repeat. */
  priorPairings?: Array<[string, string]>;
  /** Redraw counter; part of the canonical input so a redraw differs. */
  redrawCount?: number;
  /** Avoid 2-cycles (A gives to B and B gives to A). */
  avoidMutual?: boolean;
}

export interface DrawReceipt {
  algorithmVersion: string;
  seedHex: string;
  inputHash: string;
  /** SHA-256 of "giver>receiver|salt" per pair, with a random per-pair salt.
   *  Without the salt (held only by that pair's giver) the list cannot be
   *  brute-forced even in a 5-person group. Sorted. */
  commitments: string[];
}

export type DrawResult =
  | {
      ok: true;
      pairing: Record<string, string>;
      receipt: DrawReceipt;
      /** PRIVATE: per-giver commitment salts. Give each giver only their own
       *  salt; never publish this map. */
      commitmentSalts: Record<string, string>;
    }
  | { ok: false; reason: string; blocked: string[] };

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Deterministic PRNG (sfc32) seeded from the SHA-256 seed bytes. */
function makeRng(seedHex: string): () => number {
  const bytes: number[] = [];
  for (let i = 0; i < seedHex.length; i += 2) bytes.push(parseInt(seedHex.slice(i, i + 2), 16));
  const word = (off: number) =>
    ((bytes[off % 32] << 24) | (bytes[(off + 1) % 32] << 16) | (bytes[(off + 2) % 32] << 8) | bytes[(off + 3) % 32]) >>> 0;
  let a = word(0), b = word(4), c = word(8), d = word(12);
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next(); // warm up
  return next;
}

function fisherYates<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function canonicalInput(input: DrawInput): {
  participants: string[];
  forbidden: Set<string>;
  canonical: string;
} {
  const participants = [...new Set(input.participants)].sort();
  const inGroup = new Set(participants);
  const forbidden = new Set<string>();
  const key = (g: string, r: string) => `${g}>${r}`;
  for (const p of participants) forbidden.add(key(p, p)); // no self-draw
  const exclusionPairs = new Set<string>();
  for (const [a, b] of input.exclusions) {
    if (!inGroup.has(a) || !inGroup.has(b) || a === b) continue;
    // Symmetrise: one rule blocks both directions.
    forbidden.add(key(a, b));
    forbidden.add(key(b, a));
    exclusionPairs.add(key(a, b));
    exclusionPairs.add(key(b, a));
  }
  const priorPairs = new Set<string>();
  for (const [g, r] of input.priorPairings ?? []) {
    if (!inGroup.has(g) || !inGroup.has(r) || g === r) continue;
    forbidden.add(key(g, r));
    priorPairs.add(key(g, r));
  }
  const canonical = [
    ALGORITHM_VERSION,
    input.groupId,
    participants.join(','),
    [...exclusionPairs].sort().join(','),
    [...priorPairs].sort().join(','),
    `redraw:${input.redrawCount ?? 0}`,
    `avoidMutual:${input.avoidMutual ? 1 : 0}`,
  ].join('|');
  return { participants, forbidden, canonical };
}

export async function runDraw(input: DrawInput): Promise<DrawResult> {
  const { participants: P, forbidden, canonical } = canonicalInput(input);
  const key = (g: string, r: string) => `${g}>${r}`;
  const allowed = (g: string) => P.filter((r) => !forbidden.has(key(g, r)));

  if (P.length < 2) {
    return { ok: false, reason: 'A draw needs at least 2 people.', blocked: [...P] };
  }
  // Feasibility: fail fast, naming who is blocked and why.
  const blocked = P.filter((g) => allowed(g).length === 0);
  if (blocked.length > 0) {
    const names = blocked.join(', ');
    return {
      ok: false,
      reason: `${names} cannot be paired: every other person in this group of ${P.length} is excluded for them. Remove an exclusion or add more people.`,
      blocked,
    };
  }

  const seedHex = await sha256Hex(canonical);
  const inputHash = seedHex; // seed IS the hash of the canonical input
  const rng = makeRng(seedHex);
  const avoidMutual = !!input.avoidMutual;

  const pairOk = (g: string, r: string, receivers: string[]) => {
    if (forbidden.has(key(g, r))) return false;
    if (avoidMutual) {
      const rIndex = P.indexOf(r);
      if (receivers[rIndex] === g) return false; // would form a 2-cycle
    }
    return true;
  };

  // Step 1: seeded shuffle.
  let receivers = fisherYates(P, rng);

  // Step 2: swap fix-point repair.
  let repaired = false;
  for (let iter = 0; iter < 1000; iter++) {
    const bad = P.map((g, i) => (pairOk(g, receivers[i], receivers) ? -1 : i)).filter((i) => i >= 0);
    if (bad.length === 0) { repaired = true; break; }
    let progressed = false;
    for (const i of bad) {
      // Try swap partners in seeded order for determinism.
      const order = fisherYates(P.map((_, j) => j).filter((j) => j !== i), rng);
      for (const j of order) {
        const trial = [...receivers];
        [trial[i], trial[j]] = [trial[j], trial[i]];
        if (pairOk(P[i], trial[i], trial) && pairOk(P[j], trial[j], trial)) {
          receivers = trial;
          progressed = true;
          break;
        }
      }
      if (progressed) break;
    }
    if (!progressed) break;
  }

  // Step 3: MRV backtracking fallback (dense exclusion graphs).
  if (!repaired) {
    const assignment = new Map<string, string>();
    const usedReceivers = new Set<string>();
    // Seeded receiver preference order per giver.
    const preference = new Map(P.map((g) => [g, fisherYates(allowed(g), rng)]));
    const search = (): boolean => {
      if (assignment.size === P.length) return true;
      // Minimum Remaining Values: most constrained unassigned giver first.
      let best: string | null = null;
      let bestOptions: string[] = [];
      for (const g of P) {
        if (assignment.has(g)) continue;
        const options = (preference.get(g) ?? []).filter(
          (r) => !usedReceivers.has(r) && !(avoidMutual && assignment.get(r) === g),
        );
        if (best === null || options.length < bestOptions.length) {
          best = g;
          bestOptions = options;
          if (options.length === 0) break;
        }
      }
      if (best === null || bestOptions.length === 0) return false;
      for (const r of bestOptions) {
        assignment.set(best, r);
        usedReceivers.add(r);
        if (search()) return true;
        assignment.delete(best);
        usedReceivers.delete(r);
      }
      return false;
    };
    if (!search()) {
      const mostConstrained = [...P].sort((x, y) => allowed(x).length - allowed(y).length)[0];
      return {
        ok: false,
        reason: `No valid pairing exists for this group. ${mostConstrained} has the fewest options (${allowed(mostConstrained).length} of ${P.length - 1} people). Remove an exclusion or add more people.`,
        blocked: [mostConstrained],
      };
    }
    receivers = P.map((g) => assignment.get(g)!);
  }

  // Step 4: independent verification — never trust construction.
  const pairing: Record<string, string> = {};
  P.forEach((g, i) => { pairing[g] = receivers[i]; });
  const check = verifyPairing(P, forbidden, pairing, avoidMutual);
  if (!check.ok) {
    return { ok: false, reason: `Internal verification failed: ${check.reason}`, blocked: [] };
  }

  // Step 5: receipt with salted per-pair commitments. The salt is random
  // (crypto.getRandomValues) and private to each giver, so the published
  // commitment list cannot be brute-forced over the <=380 possible pairs.
  // NOTE: the pairing itself stays deterministic; only salts differ per run.
  // Before real-group draws are enabled, the seed design must also be
  // resolved (server-secret seed or delayed commit-reveal) — a seed derived
  // purely from known group data lets anyone recompute the whole pairing.
  const commitmentSalts: Record<string, string> = {};
  for (const g of P) {
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    commitmentSalts[g] = [...saltBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const commitments = (
    await Promise.all(P.map((g) => sha256Hex(`${g}>${pairing[g]}|${commitmentSalts[g]}`)))
  ).sort();

  return {
    ok: true,
    pairing,
    receipt: { algorithmVersion: ALGORITHM_VERSION, seedHex, inputHash, commitments },
    commitmentSalts,
  };
}

export function verifyPairing(
  participants: string[],
  forbidden: Set<string>,
  pairing: Record<string, string>,
  avoidMutual = false,
): { ok: boolean; reason?: string } {
  const givers = Object.keys(pairing);
  const receivers = Object.values(pairing);
  if (givers.length !== participants.length) return { ok: false, reason: 'giver count mismatch' };
  if (new Set(givers).size !== participants.length) return { ok: false, reason: 'duplicate giver' };
  if (new Set(receivers).size !== participants.length) return { ok: false, reason: 'duplicate receiver' };
  for (const p of participants) {
    if (!(p in pairing)) return { ok: false, reason: `${p} has no receiver` };
    if (!participants.includes(pairing[p])) return { ok: false, reason: `${p} paired outside group` };
    if (pairing[p] === p) return { ok: false, reason: `${p} drew themselves` };
    if (forbidden.has(`${p}>${pairing[p]}`)) return { ok: false, reason: `${p} paired with an excluded person` };
    if (avoidMutual && pairing[pairing[p]] === p) return { ok: false, reason: `${p} is in a mutual pair` };
  }
  return { ok: true };
}
