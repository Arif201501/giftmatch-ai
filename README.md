# GiftMatch AI

Secret Santa with a draw anyone can verify. One invite link, no accounts for
anyone, and gift ideas built from the recipient's own words — not an ad
catalogue.

Built during **Merry Shipmas** (NERDCONF hackathon, 12–19 Dec 2026), starting
12 Dec 2026 under the event's fresh-build rule. Live: https://arif201501.github.io/giftmatch-ai/

## Run it

```bash
npm install
npm run dev     # local dev server
npm test        # pairing-engine property tests (1,500 random groups)
npm run build   # production build into docs/ (served by GitHub Pages)
```

## Architecture

- **React 18 + TypeScript + Vite**, mobile-first SPA, hash routing.
- **Local-first foundation (Day 1):** groups live in `localStorage`; the invite
  link carries the group (minus organiser-only exclusions) in the URL hash, so
  participants on any device can open it and answer the 6-question survey with
  no account. Survey answers return to the organiser as a copyable code.
- **Pairing engine** (`src/pairing.ts`, `giftmatch-draw-v1`): canonicalised
  input → SHA-256 seed → seeded PRNG (no `Math.random`/`Date.now` in the draw
  path) → Fisher–Yates → swap fix-point repair → MRV backtracking fallback →
  independent verification (bijection, no self-draw, no forbidden pair) →
  receipt with salted per-pair commitments. Exclusions are symmetrised: one
  rule blocks both directions. Property-tested on 1,500 random groups
  (5–20 people, random exclusions/prior pairings): deterministic, never a
  self-draw or forbidden pair, clean UNSAT naming the blocked person.
- **Public verifier** (`#/verify`): re-runs the real engine on demo data in
  the browser and compares two runs byte for byte. It never accepts real
  group data.

## Status — Day 1 (12 Dec 2026)

Working: landing, create-group (budget/currency/date, 5–20 unique names,
two-way exclusions), copyable invite link, participant survey (6 questions,
chips + free text, autosave, return code), pairing engine + property tests,
public verifier demo, curated gift picks (hand-written, labelled "Curated
pick" — never claimed as AI), delete-my-data button.

Honest stubs / not yet:

- **Real-group draws are not switched on.** The engine is ready, but a seed
  derived purely from known group data would let anyone who knows the input
  recompute the whole pairing — that collides with organiser-blindness.
  Resolving the seed design (server-secret seed, or commit–reveal delayed
  until after the exchange) is **required before real draws are enabled**,
  together with the backend that keeps pairings hidden. Commitments already
  use random per-pair salts so the published list cannot be brute-forced.
- **No backend yet** (Supabase + AI gift ideas are next): no cross-device
  sync, organiser reads survey return codes in this version, invite links
  cannot be revoked. The UI says so wherever it matters.
- **AI gift ideas** (Nebius Llama 3.3 70B, fallback Gemini) arrive with the
  backend; until then only labelled curated picks are shown.
- No analytics, no third-party scripts, no API keys anywhere in this repo.

## Prior work / tools

React, Vite, TypeScript (open source). Concept, benchmark research and
architecture were prepared before the event; all code in this repo was
written during the event window starting 12 Dec 2026.
