// Property tests for the GiftMatch draw engine.
// Run: npm test
import { runDraw, canonicalInput, verifyPairing } from '../src/pairing';

// Deterministic test RNG (mulberry32) so failures reproduce exactly.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let failures = 0;
const fail = (msg: string) => { failures++; console.error('FAIL:', msg); };

async function main() {
  const rng = mulberry32(20261212);
  const GROUPS = 1500;
  let solved = 0, unsat = 0;

  for (let t = 0; t < GROUPS; t++) {
    const n = 5 + Math.floor(rng() * 16); // 5..20
    const participants = Array.from({ length: n }, (_, i) => `P${i}`);
    // Random exclusions: each pair excluded with p=0.12
    const exclusions: Array<[string, string]> = [];
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        if (rng() < 0.12) exclusions.push([participants[i], participants[j]]);
    // Random prior pairings (a random derangement-ish set)
    const prior: Array<[string, string]> = [];
    if (rng() < 0.5) {
      const shuffled = [...participants].sort(() => rng() - 0.5);
      participants.forEach((g, i) => { if (shuffled[i] !== g) prior.push([g, shuffled[i]]); });
    }
    const avoidMutual = rng() < 0.3;
    const input = { groupId: `test-${t}`, participants, exclusions, priorPairings: prior, avoidMutual };

    const r1 = await runDraw(input);
    const r2 = await runDraw(input);
    // Pairing + seed must be byte-identical; commitment salts are random by design.
    const core = (r: typeof r1) => r.ok ? JSON.stringify({ pairing: r.pairing, seed: r.receipt.seedHex }) : r.reason;
    if (core(r1) !== core(r2)) fail(`group ${t}: non-deterministic pairing/seed`);

    if (r1.ok) {
      solved++;
      const { forbidden } = canonicalInput(input);
      const check = verifyPairing(participants, forbidden, r1.pairing, avoidMutual);
      if (!check.ok) fail(`group ${t} (n=${n}): ${check.reason}`);
      if (r1.receipt.commitments.length !== n) fail(`group ${t}: commitment count`);
      for (const g of participants) {
        if (!/^[0-9a-f]{32}$/.test(r1.commitmentSalts[g])) fail(`group ${t}: salt missing/short for ${g}`);
      }
      if (!/^[0-9a-f]{64}$/.test(r1.receipt.seedHex)) fail(`group ${t}: seed format`);
    } else {
      unsat++;
      if (!r1.reason || r1.blocked.length === 0) fail(`group ${t}: UNSAT without naming blocked person`);
    }
  }
  console.log(`random groups: ${GROUPS} run, ${solved} solved, ${unsat} UNSAT (clean)`);

  // Adversarial: one person excluded from everyone -> UNSAT naming them.
  const impossible = await runDraw({
    groupId: 'impossible',
    participants: ['Ana', 'Ben', 'Cleo', 'Dan', 'Eli'],
    exclusions: [['Ana', 'Ben'], ['Ana', 'Cleo'], ['Ana', 'Dan'], ['Ana', 'Eli']],
  });
  if (impossible.ok) fail('impossible group unexpectedly solved');
  else if (!impossible.blocked.includes('Ana')) fail('impossible UNSAT did not name Ana');
  else console.log('adversarial UNSAT: correctly names Ana —', impossible.reason);

  // Dense but solvable: 5 people, 2 couples excluded.
  const couples = await runDraw({
    groupId: 'couples',
    participants: ['Ana', 'Ben', 'Cleo', 'Dan', 'Eli'],
    exclusions: [['Ana', 'Ben'], ['Cleo', 'Dan']],
    avoidMutual: true,
  });
  if (!couples.ok) fail('couples group should be solvable: ' + couples.reason);
  else console.log('couples + avoidMutual: solved', JSON.stringify(couples.pairing));

  // Different exclusions -> different seed.
  const s1 = await runDraw({ groupId: 'g', participants: ['A', 'B', 'C', 'D', 'E'], exclusions: [] });
  const s2 = await runDraw({ groupId: 'g', participants: ['A', 'B', 'C', 'D', 'E'], exclusions: [['A', 'B']] });
  if (s1.ok && s2.ok && s1.receipt.seedHex === s2.receipt.seedHex) fail('seed did not change with exclusions');
  else console.log('seed sensitivity: OK');

  // Redraw changes the seed.
  const s3 = await runDraw({ groupId: 'g', participants: ['A', 'B', 'C', 'D', 'E'], exclusions: [], redrawCount: 1 });
  if (s1.ok && s3.ok && s1.receipt.seedHex === s3.receipt.seedHex) fail('redraw did not change seed');
  else console.log('redraw seed change: OK');

  // Commitment brute-force resistance: unsalted pair hashes must NOT appear.
  {
    const r = await runDraw({ groupId: 'bf', participants: ['A','B','C','D','E'], exclusions: [] });
    if (r.ok) {
      const { createHash } = await import('node:crypto');
      const unsalted = new Set<string>();
      for (const g of ['A','B','C','D','E']) for (const recv of ['A','B','C','D','E'])
        unsalted.add(createHash('sha256').update(`${g}>${recv}`).digest('hex'));
      const leaked = r.receipt.commitments.filter((c) => unsalted.has(c));
      if (leaked.length) fail('commitments are brute-forceable (unsalted hash present)');
      else console.log('commitment salt: unsalted brute-force finds nothing');
    }
  }

  if (failures > 0) { console.error(`\n${failures} FAILURE(S)`); process.exit(1); }
  console.log('\nALL PAIRING TESTS PASSED');
}

main();

// (appended checks run inside main via dynamic import guard below)
