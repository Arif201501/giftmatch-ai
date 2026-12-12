// Curated fallback gift picks (Day 1). These are hand-written, NOT AI output,
// and are labelled "Curated pick" in the UI. AI ideas from the recipient's
// own survey arrive with the backend (see README roadmap).
export interface CuratedPick {
  idea: string;
  why: string;
  tier: 'under-15' | '15-30' | '30-plus';
  keywords: string;
}

export const CURATED_PICKS: CuratedPick[] = [
  { idea: 'Self-watering desk planter', why: 'A small green thing that survives busy weeks.', tier: 'under-15', keywords: 'self watering planter low light desk' },
  { idea: 'Pocket puzzle book', why: 'Screen-free five-minute breaks, anywhere.', tier: 'under-15', keywords: 'pocket puzzle book sudoku crossword' },
  { idea: 'Good socks, three pairs', why: 'The gift everyone uses and nobody buys themselves.', tier: 'under-15', keywords: 'merino wool socks 3 pack' },
  { idea: 'Artisan chocolate bar set', why: 'Check allergies first — then it always lands.', tier: 'under-15', keywords: 'single origin chocolate bars gift set' },
  { idea: 'Insulated travel mug', why: 'Coffee stays hot through the whole commute.', tier: '15-30', keywords: 'insulated travel mug leak proof' },
  { idea: 'Plant care kit', why: 'For the person whose plants deserve better.', tier: '15-30', keywords: 'indoor plant care kit tools' },
  { idea: 'Board game for two', why: 'A reason to put phones down together.', tier: '15-30', keywords: 'two player board game award winning' },
  { idea: 'Quality notebook + pen', why: 'Paper people are particular; this respects that.', tier: '15-30', keywords: 'dot grid notebook fountain pen friendly' },
  { idea: 'Cooking class voucher', why: 'An experience beats another object on a shelf.', tier: '30-plus', keywords: 'local cooking class gift voucher' },
  { idea: 'Noise-reducing earbuds case kit', why: 'For commuters, open-plan offices, and sanity.', tier: '30-plus', keywords: 'wireless earbuds noise cancelling budget' },
  { idea: 'Hardcover cookbook, one cuisine', why: 'Specific beats generic: pick their favourite food.', tier: '30-plus', keywords: 'hardcover cookbook regional cuisine' },
  { idea: 'Weekend experience box', why: 'Let them choose the day; you chose the thought.', tier: '30-plus', keywords: 'experience gift box weekend activities' },
];

export const TIER_LABEL: Record<CuratedPick['tier'], string> = {
  'under-15': 'Under ~15',
  '15-30': '~15–30',
  '30-plus': '~30+',
};
