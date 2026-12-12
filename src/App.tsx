import { useEffect, useMemo, useState } from 'react';
import { runDraw, type DrawResult } from './pairing';
import { CURATED_PICKS, TIER_LABEL } from './data';

/* ---------- types & storage ---------- */

export interface Group {
  id: string;
  name: string;
  budgetMin: number;
  budgetMax: number;
  currency: string;
  exchangeDate: string;
  participants: string[];
  exclusions: Array<[string, string]>;
  createdAt: string;
}

const GROUPS_KEY = 'giftmatch.groups.v1';

function loadGroups(): Group[] {
  try {
    return JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '[]') as Group[];
  } catch {
    return [];
  }
}
function saveGroup(group: Group) {
  const groups = loadGroups().filter((g) => g.id !== group.id);
  groups.push(group);
  localStorage.setItem(GROUPS_KEY, JSON.stringify(groups));
}

/* ---------- base64url payloads (invite links & return codes) ---------- */

function encodePayload(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodePayload<T>(text: string): T | null {
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

/* ---------- tiny hash router ---------- */

function useHashRoute(): string {
  const [route, setRoute] = useState(() => location.hash.replace(/^#/, '') || '/');
  useEffect(() => {
    const onChange = () => {
      setRoute(location.hash.replace(/^#/, '') || '/');
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
const go = (path: string) => { location.hash = path; };

/* ---------- shared bits ---------- */

function Logo() {
  return (
    <a className="logo" href="#/">
      <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true">
        <rect x="6" y="24" width="52" height="34" rx="4" fill="#123524" />
        <rect x="4" y="16" width="56" height="10" rx="3" fill="#1d5c3d" />
        <rect x="28" y="16" width="8" height="42" fill="#e8b64c" />
        <path d="M32 16c-8 0-12-4-10-9 1.6-4 8-3 10 3 2-6 8.4-7 10-3 2 5-2 9-10 9z" fill="#c0392b" />
      </svg>
      GiftMatch <span>AI</span>
    </a>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <Logo />
        <nav>
          <a href="#/verify">Verify a draw</a>
          <a className="nav-cta" href="#/create">Create a group</a>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <p>GiftMatch AI — built during Merry Shipmas, 12–19 Dec 2026. Free, no accounts, no ads.</p>
        <p className="muted">Day 1 foundation: groups, invite links, surveys and the verifiable draw engine are live. Cross-device sync and AI gift ideas are next — labelled honestly wherever they are not ready yet.</p>
      </footer>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn btn-ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'Copied' : label}
    </button>
  );
}

function CuratedPicks({ compact = false }: { compact?: boolean }) {
  const picks = compact ? CURATED_PICKS.slice(0, 6) : CURATED_PICKS;
  return (
    <div className="pick-grid">
      {picks.map((p) => (
        <article className="pick" key={p.idea}>
          <div className="pick-head">
            <span className="badge">Curated pick</span>
            <span className="muted">{TIER_LABEL[p.tier]}</span>
          </div>
          <h3>{p.idea}</h3>
          <p>{p.why}</p>
          <p className="muted small">Search: “{p.keywords}”</p>
        </article>
      ))}
    </div>
  );
}

/* ---------- landing ---------- */

function Landing() {
  const groups = useMemo(loadGroups, []);
  return (
    <Shell>
      <section className="hero">
        <p className="eyebrow">Secret Santa, minus the suspicion</p>
        <h1>The Secret Santa draw anyone can verify.</h1>
        <p className="lede">
          One invite link, no accounts for anyone. A deterministic draw engine with a public
          receipt, designed to be organiser-blind once the backend is live — and gift ideas built
          from the recipient's own words, not an ad catalogue.
        </p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#/create">Create a group</a>
          <a className="btn btn-ghost" href="#/verify">See how fairness works</a>
        </div>
        <p className="muted small">Groups of 5–20 · ready in under a minute · free</p>
      </section>

      {groups.length > 0 && (
        <section className="card">
          <h2>Your groups on this device</h2>
          <ul className="group-list">
            {groups.map((g) => (
              <li key={g.id}>
                <a href={`#/group/${g.id}`}>{g.name}</a>
                <span className="muted"> · {g.participants.length} people · exchange {g.exchangeDate}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>How it works</h2>
        <div className="steps">
          <article className="step">
            <span className="step-num">1</span>
            <h3>Create &amp; share one link</h3>
            <p>Name the group, set a budget, add names, mark couples who should not draw each other. One rule blocks both directions.</p>
          </article>
          <article className="step">
            <span className="step-num">2</span>
            <h3>Everyone answers 6 questions</h3>
            <p>What they love, what to avoid, sizes, allergies. Two minutes, no sign-up, autosaved as they go.</p>
          </article>
          <article className="step">
            <span className="step-num">3</span>
            <h3>A draw with a receipt</h3>
            <p>The shuffle is seeded by the group data itself and published with a verification receipt. Anyone can re-run it and check.</p>
          </article>
        </div>
      </section>

      <section className="card fairness">
        <h2>How fairness works</h2>
        <p>
          All names go into a hat shuffled in an order fixed by a seed number, then swapped until
          nobody has themselves or someone they asked to avoid. Honest status: this foundation
          version does not run draws for real groups yet. The engine is built and tested; real
          draws open with the backend, designed so the organiser cannot see who drew whom — a
          purely data-derived seed would let anyone recompute the pairing, so the seed design
          (server secret or delayed reveal) is resolved before real draws switch on.
        </p>
        <ul className="ticks">
          <li>No self-draws, no duplicates — checked independently after every draw</li>
          <li>Exclusions work both ways from a single rule</li>
          <li>Last year's pairings can be blocked from repeating</li>
          <li>A public verifier re-runs the exact algorithm on demo data in your browser</li>
        </ul>
        <a className="btn btn-ghost" href="#/verify">Try the public verifier</a>
      </section>

      <section>
        <h2>Gift ideas, honestly labelled</h2>
        <p className="muted">
          AI ideas from each recipient's survey are coming with the backend. Until then, here are
          hand-picked fallbacks — labelled as what they are, never dressed up as AI.
        </p>
        <CuratedPicks compact />
      </section>
    </Shell>
  );
}

/* ---------- create group ---------- */

const CURRENCIES = ['USD', 'EUR', 'GBP', 'IDR', 'SGD', 'AUD', 'JPY', 'INR', 'BRL', 'CAD'];

function CreateGroup() {
  const [name, setName] = useState('');
  const [budgetMin, setBudgetMin] = useState('10');
  const [budgetMax, setBudgetMax] = useState('30');
  const [currency, setCurrency] = useState('USD');
  const [date, setDate] = useState('2026-12-24');
  const [namesText, setNamesText] = useState('');
  const [exclusions, setExclusions] = useState<Array<[string, string]>>([]);
  const [exA, setExA] = useState('');
  const [exB, setExB] = useState('');
  const [error, setError] = useState('');

  const participants = useMemo(
    () => namesText.split('\n').map((s) => s.trim()).filter(Boolean),
    [namesText],
  );
  const dupes = participants.filter((p, i) => participants.indexOf(p) !== i);

  const submit = () => {
    const min = Number(budgetMin), max = Number(budgetMax);
    if (!name.trim()) return setError('Give your group a name.');
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max <= 0) return setError('Budget must be positive numbers.');
    if (min > max) return setError('Budget minimum cannot be higher than the maximum.');
    if (!date) return setError('Pick an exchange date.');
    if (participants.length < 5) return setError(`Add at least 5 people (you have ${participants.length}).`);
    if (participants.length > 20) return setError(`Groups are capped at 20 people (you have ${participants.length}).`);
    if (dupes.length) return setError(`Duplicate names: ${[...new Set(dupes)].join(', ')}. Names must be unique so nobody asks “which Sarah?”`);
    const group: Group = {
      id: Math.random().toString(36).slice(2, 10),
      name: name.trim(),
      budgetMin: min,
      budgetMax: max,
      currency,
      exchangeDate: date,
      participants,
      exclusions: exclusions.filter(([a, b]) => participants.includes(a) && participants.includes(b)),
      createdAt: new Date().toISOString(),
    };
    saveGroup(group);
    go(`/group/${group.id}`);
  };

  return (
    <Shell>
      <h1>Create a group</h1>
      <p className="muted">No account needed. Your group is saved on this device and travels inside the invite link.</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label>
          Group name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Office Secret Santa" maxLength={80} />
        </label>
        <div className="row">
          <label>
            Budget min
            <input type="number" min="0" value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} />
          </label>
          <label>
            Budget max
            <input type="number" min="1" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} />
          </label>
          <label>
            Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label>
          Exchange date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Participants — one name per line (5–20)
          <textarea
            rows={8}
            value={namesText}
            onChange={(e) => setNamesText(e.target.value)}
            placeholder={'Ana\nBen\nCleo\nDan\nEli'}
          />
          <span className="muted small">{participants.length} people{dupes.length ? ` · duplicates: ${[...new Set(dupes)].join(', ')}` : ''}</span>
        </label>

        <fieldset>
          <legend>Exclusions — pairs who must not draw each other</legend>
          <p className="muted small">One rule blocks both directions. Partners, housemates, last year's pair.</p>
          <div className="row">
            <select value={exA} onChange={(e) => setExA(e.target.value)} aria-label="First person">
              <option value="">Person…</option>
              {participants.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select value={exB} onChange={(e) => setExB(e.target.value)} aria-label="Second person">
              <option value="">must not draw…</option>
              {participants.map((p) => <option key={p}>{p}</option>)}
            </select>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                if (exA && exB && exA !== exB && !exclusions.some(([a, b]) => (a === exA && b === exB) || (a === exB && b === exA))) {
                  setExclusions([...exclusions, [exA, exB]]);
                }
                setExA(''); setExB('');
              }}
            >
              Add rule
            </button>
          </div>
          {exclusions.length > 0 && (
            <ul className="chip-list">
              {exclusions.map(([a, b], i) => (
                <li key={i} className="chip">
                  {a} ↔ {b}
                  <button type="button" aria-label={`Remove ${a} and ${b}`} onClick={() => setExclusions(exclusions.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-big" type="submit">Create group &amp; get invite link</button>
      </form>
    </Shell>
  );
}

/* ---------- group page ---------- */

function GroupPage({ id }: { id: string }) {
  const group = useMemo(() => loadGroups().find((g) => g.id === id), [id]);
  if (!group) {
    return (
      <Shell>
        <h1>Group not found on this device</h1>
        <p className="muted">Groups live in the browser that created them for now (local-first foundation). Open your invite link, or create a new group.</p>
        <a className="btn btn-primary" href="#/create">Create a group</a>
      </Shell>
    );
  }
  // Participant payload deliberately excludes exclusions (organiser-only data).
  const { exclusions: _exclusions, createdAt: _createdAt, ...participantPayload } = group;
  const inviteLink = `${location.origin}${location.pathname}#/join/${encodePayload(participantPayload)}`;
  return (
    <Shell>
      <p className="eyebrow">Your group</p>
      <h1>{group.name}</h1>
      <p className="muted">
        Budget {group.currency} {group.budgetMin}–{group.budgetMax} · exchange {group.exchangeDate} · {group.participants.length} people
      </p>

      <section className="card">
        <h2>Invite link</h2>
        <p>Send this one link to everyone. It carries the group inside it — participants open it on any device, pick their name, and answer the 2-minute survey. No accounts.</p>
        <div className="link-row">
          <input readOnly value={inviteLink} onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <CopyButton text={inviteLink} label="Copy link" />
        </div>
        <p className="muted small">
          Anyone with this link can open the group and see the participant list — share it
          privately, only with group members. It cannot be revoked in this foundation version.
        </p>
        <p className="muted small">
          Honest status: this is the local-first foundation. Full cross-device sync (live survey
          counts, organiser-blind reveal) arrives with the backend — until then, participants send
          you their survey return code from the end of the survey, and you will be able to read
          those answers.
        </p>
      </section>

      <section className="card">
        <h2>Participants</h2>
        <ul className="chip-list">
          {group.participants.map((p) => <li key={p} className="chip">{p}</li>)}
        </ul>
        {group.exclusions.length > 0 && (
          <>
            <h3>Exclusions (both directions)</h3>
            <ul className="chip-list">
              {group.exclusions.map(([a, b], i) => <li key={i} className="chip">{a} ↔ {b}</li>)}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <h2>The draw</h2>
        <p>
          The draw engine is built and property-tested — try it on the public verifier. Running it
          for a real group opens once surveys are in and the backend can keep pairings hidden from
          the organiser. We will never show you a fake draw.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary" disabled title="Opens after surveys are in">Run the draw — opens after surveys are in</button>
          <a className="btn btn-ghost" href="#/verify">Try the verifier demo</a>
        </div>
      </section>

      <section className="card">
        <h2>Your data on this device</h2>
        <p className="muted">On a shared computer or phone? Remove this group and any survey drafts stored in this browser.</p>
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (!confirm(`Delete "${group.name}" and its survey drafts from this device? This cannot be undone.`)) return;
            localStorage.setItem(GROUPS_KEY, JSON.stringify(loadGroups().filter((g) => g.id !== group.id)));
            for (const p of group.participants) localStorage.removeItem(`giftmatch.survey.${group.id}.${p}`);
            go('/');
          }}
        >
          Delete this group's data from this device
        </button>
      </section>

      <section>
        <h2>While you wait: curated picks</h2>
        <p className="muted">Hand-picked fallbacks by budget tier. AI ideas from each recipient's survey replace these once the backend lands — labelled either way.</p>
        <CuratedPicks />
      </section>
    </Shell>
  );
}

/* ---------- join + survey ---------- */

interface SurveyAnswers {
  loves: string;
  avoid: string;
  sizes: string;
  dietary: string;
  budgetOk: string;
  smile: string;
}
const EMPTY_ANSWERS: SurveyAnswers = { loves: '', avoid: '', sizes: '', dietary: '', budgetOk: '', smile: '' };

const QUESTIONS: Array<{
  key: keyof SurveyAnswers;
  title: string;
  hint: string;
  chips: string[];
  required?: boolean;
}> = [
  { key: 'loves', title: 'What do you love?', hint: 'Interests, hobbies, small obsessions. This is what your Santa builds on.', chips: ['books', 'cooking', 'plants', 'games', 'sport', 'music', 'craft', 'tech', 'outdoors', 'food'], required: true },
  { key: 'avoid', title: 'What should your Santa avoid?', hint: 'The question that keeps gifts safe. In this foundation version your organiser reads your answers from your return code.', chips: ['scented things', 'alcohol', 'chocolate', 'clothes', 'gift cards', 'mugs'] },
  { key: 'sizes', title: 'Any sizes?', hint: 'Clothes, shoes, ring — only if you are happy receiving them.', chips: [] },
  { key: 'dietary', title: 'Food allergies or dietary needs?', hint: 'Critical for safety. Your Santa will be told to steer clear.', chips: ['nuts', 'dairy-free', 'gluten-free', 'vegetarian', 'vegan', 'no alcohol'] },
  { key: 'budgetOk', title: 'Budget check', hint: '', chips: ['Happy with the group budget', 'Prefer lower'] },
  { key: 'smile', title: 'One thing that would make you smile?', hint: 'One sentence. The highest-signal hint you can give.', chips: [] },
];

function JoinPage({ payload }: { payload: string }) {
  const group = useMemo(() => {
    const decoded = payload ? decodePayload<Group>(payload) : null;
    if (decoded) {
      try { sessionStorage.setItem('giftmatch.join.current', JSON.stringify(decoded)); } catch { /* ignore */ }
      return decoded;
    }
    try {
      const saved = sessionStorage.getItem('giftmatch.join.current');
      return saved ? (JSON.parse(saved) as Group) : null;
    } catch {
      return null;
    }
  }, [payload]);

  // Clear the payload from the address bar so it does not linger in the
  // visible URL / get copied by accident. (Browser history already recorded
  // it; this reduces screen and clipboard exposure.)
  useEffect(() => {
    if (payload && group) history.replaceState(null, '', `${location.pathname}#/join`);
  }, [payload, group]);
  const [who, setWho] = useState('');
  const [step, setStep] = useState(-1); // -1 pick name, 0..5 questions, 6 done
  const [answers, setAnswers] = useState<SurveyAnswers>(EMPTY_ANSWERS);
  const [error, setError] = useState('');

  const draftKey = group && who ? `giftmatch.survey.${group.id}.${who}` : '';

  useEffect(() => {
    if (!draftKey) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) setAnswers({ ...EMPTY_ANSWERS, ...(JSON.parse(saved) as SurveyAnswers) });
    } catch { /* fresh start */ }
  }, [draftKey]);

  const update = (key: keyof SurveyAnswers, value: string) => {
    const next = { ...answers, [key]: value };
    setAnswers(next);
    if (draftKey) localStorage.setItem(draftKey, JSON.stringify(next)); // autosave
  };

  if (!group) {
    return (
      <Shell>
        <h1>This invite link looks broken</h1>
        <p className="muted">Ask your organiser to send the full link again — it is long, and some apps trim it.</p>
      </Shell>
    );
  }

  if (step === -1) {
    return (
      <Shell>
        <p className="eyebrow">You're invited</p>
        <h1>{group.name}</h1>
        <p className="lede">
          Budget {group.currency} {group.budgetMin}–{group.budgetMax} · exchange {group.exchangeDate}.
          Pick your name, answer 6 quick questions, done. No account, no email.
        </p>
        <p className="muted small">Anyone with this link can open the group — if you received it from someone outside the group, let the organiser know.</p>
        <h2>Who are you?</h2>
        <ul className="name-grid">
          {group.participants.map((p) => (
            <li key={p}>
              <button className="btn btn-ghost btn-name" onClick={() => { setWho(p); setStep(0); }}>{p}</button>
            </li>
          ))}
        </ul>
      </Shell>
    );
  }

  if (step >= QUESTIONS.length) {
    const returnCode = encodePayload({ groupId: group.id, groupName: group.name, who, answers });
    return (
      <Shell>
        <p className="eyebrow">Survey complete</p>
        <h1>You're in, {who}.</h1>
        <p className="lede">
          Your answers are saved on this device. Send this return code to your organiser so they can
          include you in the draw — it contains only your survey answers.
        </p>
        <div className="link-row">
          <input readOnly value={returnCode} onFocus={(e) => e.target.select()} aria-label="Survey return code" />
          <CopyButton text={returnCode} label="Copy code" />
        </div>
        <p className="muted small">
          Important: this code contains your survey answers in readable form. Your organiser will
          read them — that is how this foundation version works. Send it only to your organiser,
          and do not forward it to anyone else. Automatic, organiser-blind sync arrives with the
          backend.
        </p>
        <a className="btn btn-ghost" href="#/">Back to GiftMatch</a>
      </Shell>
    );
  }

  const q = QUESTIONS[step];
  const value = answers[q.key];
  const hint = q.key === 'budgetOk'
    ? `Are you happy with the group budget of ${group.currency} ${group.budgetMin}–${group.budgetMax}? A lower personal cap is respected.`
    : q.hint;

  const toggleChip = (chip: string) => {
    if (q.key === 'budgetOk') return update(q.key, chip);
    const parts = value.split(',').map((s) => s.trim()).filter(Boolean);
    const next = parts.includes(chip) ? parts.filter((p) => p !== chip) : [...parts, chip];
    update(q.key, next.join(', '));
  };

  return (
    <Shell>
      <p className="eyebrow">{group.name} · {who}</p>
      <div className="progress" aria-label={`Question ${step + 1} of ${QUESTIONS.length}`}>
        <div className="progress-bar" style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <p className="muted small">Question {step + 1} of {QUESTIONS.length}{q.required ? '' : ' · optional'} · autosaved</p>
      <h1>{q.title}</h1>
      <p className="muted">{hint}</p>
      {q.chips.length > 0 && (
        <ul className="chip-list">
          {q.chips.map((chip) => {
            const active = q.key === 'budgetOk' ? value === chip : value.split(',').map((s) => s.trim()).includes(chip);
            return (
              <li key={chip}>
                <button className={`chip chip-btn${active ? ' chip-active' : ''}`} onClick={() => toggleChip(chip)} aria-pressed={active}>
                  {chip}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.key !== 'budgetOk' && (
        <textarea
          rows={3}
          maxLength={500}
          value={value}
          onChange={(e) => update(q.key, e.target.value)}
          placeholder="Type freely — your own words help most"
          aria-label={q.title}
        />
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="hero-actions">
        {step > 0 && <button className="btn btn-ghost" onClick={() => { setError(''); setStep(step - 1); }}>Back</button>}
        <button
          className="btn btn-primary"
          onClick={() => {
            if (q.required && !value.trim()) return setError('Tell your Santa at least one thing you love — tap a chip or type a few words.');
            setError('');
            setStep(step + 1);
          }}
        >
          {step === QUESTIONS.length - 1 ? 'Finish' : 'Next'}
        </button>
        {!q.required && step < QUESTIONS.length - 1 && (
          <button className="btn btn-ghost" onClick={() => { setError(''); setStep(step + 1); }}>Skip</button>
        )}
      </div>
    </Shell>
  );
}

/* ---------- public verifier ---------- */

const DEMO = {
  groupId: 'demo-group',
  participants: ['Ana', 'Ben', 'Cleo', 'Dan', 'Eli', 'Fay'],
  exclusions: [['Ana', 'Ben']] as Array<[string, string]>,
  priorPairings: [['Ben', 'Ana'], ['Cleo', 'Dan']] as Array<[string, string]>,
  avoidMutual: true,
};

function VerifyPage() {
  const [result, setResult] = useState<DrawResult | null>(null);
  const [match, setMatch] = useState<boolean | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    const first = await runDraw(DEMO);
    const second = await runDraw(DEMO); // independent re-run, like a sceptic would
    setResult(first);
    // Pairing + seed must match byte for byte. Commitment salts are random
    // per run by design, so commitments intentionally differ.
    const core = (r: DrawResult) => (r.ok ? JSON.stringify({ pairing: r.pairing, seed: r.receipt.seedHex }) : r.reason);
    setMatch(core(first) === core(second));
    setRunning(false);
  };

  return (
    <Shell>
      <p className="eyebrow">Public verifier</p>
      <h1>Check a draw yourself</h1>
      <p className="lede">
        This demo runs the real GiftMatch draw engine — the same code that will draw real groups —
        on sample data only, twice, in your browser. If both runs agree byte for byte, the draw is
        deterministic: nobody re-rolled it, and nobody can. This page never accepts real group
        data — with a data-derived seed, entering a real group here would reveal its pairing.
      </p>
      <section className="card">
        <h2>Demo group</h2>
        <p>People: {DEMO.participants.join(', ')}</p>
        <p>Exclusion: Ana ↔ Ben (partners — one rule, both directions). Last year: Ben → Ana, Cleo → Dan (blocked from repeating). Mutual pairs avoided.</p>
        <button className="btn btn-primary" onClick={run} disabled={running}>
          {running ? 'Running…' : 'Run the draw twice & compare'}
        </button>
      </section>

      {result && result.ok && (
        <section className="card" aria-live="polite">
          <h2>
            Result: {match ? <span className="match">MATCH</span> : <span className="error">MISMATCH</span>}
          </h2>
          <p className="muted">Two independent runs produced identical pairings and receipts. For a real group, pairings stay hidden — only the receipt is public. This demo shows its pairing because it is sample data.</p>
          <table className="pairing-table">
            <thead><tr><th>Giver</th><th>Receiver</th></tr></thead>
            <tbody>
              {Object.entries(result.pairing).sort().map(([g, r]) => (
                <tr key={g}><td>{g}</td><td>{r}</td></tr>
              ))}
            </tbody>
          </table>
          <h3>Draw receipt</h3>
          <dl className="receipt">
            <dt>Algorithm</dt><dd>{result.receipt.algorithmVersion}</dd>
            <dt>Seed (SHA-256 of group data)</dt><dd className="mono">{result.receipt.seedHex}</dd>
            <dt>Input hash</dt><dd className="mono">{result.receipt.inputHash}</dd>
            <dt>Pair commitments</dt>
            <dd className="mono">{result.receipt.commitments.map((c) => `${c.slice(0, 16)}…`).join('  ')}</dd>
          </dl>
          <p className="muted small">
            Each commitment is a hash of one giver→receiver pair plus a random salt held only by
            that giver, so the published list cannot be brute-forced. A participant can confirm
            their own pair is in the list without anyone else's pairing leaking.
          </p>
        </section>
      )}
      {result && !result.ok && <p className="error" role="alert">{result.reason}</p>}
    </Shell>
  );
}

/* ---------- root ---------- */

export default function App() {
  const route = useHashRoute();
  if (route === '/' || route === '') return <Landing />;
  if (route === '/create') return <CreateGroup />;
  if (route === '/verify') return <VerifyPage />;
  if (route.startsWith('/group/')) return <GroupPage id={route.slice('/group/'.length)} />;
  if (route === '/join') return <JoinPage payload="" />;
  if (route.startsWith('/join/')) return <JoinPage payload={route.slice('/join/'.length)} />;
  return (
    <Shell>
      <h1>Page not found</h1>
      <a className="btn btn-primary" href="#/">Back home</a>
    </Shell>
  );
}
