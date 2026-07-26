import type { Difficulty } from '@/engine/selector';

/**
 * Human labels for dataset keys.
 *
 * The Lichess data is keyed for machines — `anastasiaMate`, `attackingF2F7`,
 * `mateIn3`. None of that may reach a user, and a plain camelCase split is not
 * enough: it produces "Anastasia mate", "Attacking f2 f7", "X ray attack".
 *
 * Everything here is English for now, but the shape is deliberate: a lookup
 * keyed by the dataset key, with a derivation as the fallback. Arabic slots in
 * as a second table without touching any call site.
 */

/** Keys whose correct English is not a mechanical transformation of the key. */
const THEME_OVERRIDES: Readonly<Record<string, string>> = {
  // Mates named after players take a possessive.
  anastasiaMate: "Anastasia's mate",
  bodenMate: "Boden's mate",
  morphysMate: "Morphy's mate",
  pillsburysMate: "Pillsbury's mate",
  vukovicMate: "Vuković's mate",

  // Named patterns.
  arabianMate: 'Arabian mate',
  backRankMate: 'Back-rank mate',
  balestraMate: 'Balestra mate',
  blindSwineMate: 'Blind swine mate',
  cornerMate: 'Corner mate',
  doubleBishopMate: 'Double bishop mate',
  dovetailMate: 'Dovetail mate',
  epauletteMate: 'Épaulette mate',
  hookMate: 'Hook mate',
  killBoxMate: 'Kill box mate',
  operaMate: 'Opera mate',
  smotheredMate: 'Smothered mate',
  swallowstailMate: "Swallow's tail mate",
  triangleMate: 'Triangle mate',

  // Keys a split would mangle.
  attackingF2F7: 'Attacking f2/f7',
  xRayAttack: 'X-ray attack',
  enPassant: 'En passant',
  superGM: 'Super GM',
  masterVsMaster: 'Master vs master',
  underPromotion: 'Underpromotion',
  advancedPawn: 'Advanced pawn',
  capturingDefender: 'Capturing the defender',
  discoveredAttack: 'Discovered attack',
  discoveredCheck: 'Discovered check',
  doubleCheck: 'Double check',
  hangingPiece: 'Hanging piece',
  trappedPiece: 'Trapped piece',
  quietMove: 'Quiet move',
  defensiveMove: 'Defensive move',
  collinearMove: 'Collinear move',
  exposedKing: 'Exposed king',
  kingsideAttack: 'Kingside attack',
  queensideAttack: 'Queenside attack',
  bishopEndgame: 'Bishop endgame',
  knightEndgame: 'Knight endgame',
  pawnEndgame: 'Pawn endgame',
  queenEndgame: 'Queen endgame',
  queenRookEndgame: 'Queen and rook endgame',
  rookEndgame: 'Rook endgame',

  // Length descriptors read better as phrases than as adjectives.
  oneMove: 'One-move',
  short: 'Short (2 moves)',
  long: 'Long (3 moves)',
  veryLong: 'Very long (4+ moves)',

  // Evaluation buckets.
  advantage: 'Advantage',
  crushing: 'Crushing',
  equality: 'Equality',

  master: 'Master game',
  zugzwang: 'Zugzwang',
};

/** `mateIn3` → `Mate in 3`. */
const MATE_IN = /^mateIn(\d+)$/;

/** Split a camelCase key into words: `discoveredAttack` → `discovered attack`. */
function splitCamel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A readable name for a puzzle theme. */
export function themeLabel(key: string): string {
  const override = THEME_OVERRIDES[key];
  if (override) return override;

  const mate = MATE_IN.exec(key);
  if (mate) return `Mate in ${mate[1]}`;

  return capitalise(splitCamel(key));
}

const DIFFICULTY_LABELS: Readonly<Record<Difficulty, string>> = {
  easiest: 'Easiest',
  easier: 'Easier',
  normal: 'Normal',
  harder: 'Harder',
  hardest: 'Hardest',
};

export function difficultyLabel(level: Difficulty): string {
  return DIFFICULTY_LABELS[level];
}

/**
 * Opening tags arrive as `Italian_Game_Classical_Variation`.
 *
 * Lichess joins the family and the variation with underscores, so the first
 * `_Variation`/`_Defense` boundary is where a colon belongs — that is how
 * opening names are conventionally written.
 */
export function openingLabel(tag: string): string {
  const words = tag.replace(/_/g, ' ').trim();
  const variation = /\b(Variation|Gambit Accepted|Gambit Declined|Attack|Defense|System)\b/.exec(
    words,
  );
  if (!variation || variation.index === 0) return words;

  // Only insert a colon when a qualifier follows the main name.
  const head = words.slice(0, variation.index).trim();
  const tail = words.slice(variation.index).trim();
  const headWords = head.split(' ');
  if (headWords.length < 2) return words;

  // `Italian Game Classical Variation` → head `Italian Game Classical`.
  const qualifier = headWords.pop()!;
  return `${headWords.join(' ')}: ${qualifier} ${tail}`.trim();
}
