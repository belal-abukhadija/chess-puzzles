/**
 * Glicko-2, following Mark Glickman's paper (http://www.glicko.net/glicko/glicko2.pdf),
 * with the adaptation Lichess uses: a rating period is a single attempt, so
 * ratings update immediately rather than in scheduled batches, and deviation
 * decays over elapsed time instead.
 *
 * In this app the "opponent" is the puzzle. Puzzle ratings ship frozen in the
 * dataset — with no server there is nowhere to write an updated puzzle rating
 * back to — so only the player's rating moves.
 */

export interface Rating {
  readonly rating: number;
  readonly deviation: number;
  readonly volatility: number;
}

export interface Opponent {
  readonly rating: number;
  readonly deviation: number;
}

export interface Game {
  readonly opponent: Opponent;
  /** 1 for a win, 0 for a loss, 0.5 for a draw. Puzzles are win or loss. */
  readonly score: number;
}

export const DEFAULT_RATING: Rating = { rating: 1500, deviation: 350, volatility: 0.06 };

/** Glicko-2 works in an internal scale; 173.7178 converts to and from Elo. */
const SCALE = 173.7178;

/**
 * System constant, constraining how much volatility can move. Glickman
 * suggests 0.3–1.2; smaller means steadier ratings. 0.75 suits puzzles, where
 * results are noisier than real games.
 */
const DEFAULT_TAU = 0.75;

const CONVERGENCE = 0.000001;
const MAX_ITERATIONS = 100;

const toMu = (rating: number) => (rating - DEFAULT_RATING.rating) / SCALE;
const toPhi = (deviation: number) => deviation / SCALE;
const fromMu = (mu: number) => mu * SCALE + DEFAULT_RATING.rating;
const fromPhi = (phi: number) => phi * SCALE;

/** Weighting that discounts opponents whose own rating is uncertain. */
const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));

/** Expected score against one opponent. */
const expectedScore = (mu: number, opponentMu: number, opponentPhi: number) =>
  1 / (1 + Math.exp(-g(opponentPhi) * (mu - opponentMu)));

/**
 * Step 5 of the paper: solve for the new volatility with the Illinois variant
 * of regula falsi.
 */
function newVolatility(phi: number, sigma: number, v: number, delta: number, tau: number): number {
  const a = Math.log(sigma * sigma);
  const phiSq = phi * phi;
  const deltaSq = delta * delta;

  const f = (x: number): number => {
    const ex = Math.exp(x);
    const denom = phiSq + v + ex;
    return (ex * (deltaSq - phiSq - v - ex)) / (2 * denom * denom) - (x - a) / (tau * tau);
  };

  let A = a;
  let B: number;
  if (deltaSq > phiSq + v) {
    B = Math.log(deltaSq - phiSq - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0 && k < MAX_ITERATIONS) k++;
    B = a - k * tau;
  }

  let fA = f(A);
  let fB = f(B);

  for (let i = 0; i < MAX_ITERATIONS && Math.abs(B - A) > CONVERGENCE; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }

  return Math.exp(A / 2);
}

/**
 * Update a rating from the results of one rating period.
 *
 * With no games the rating is unchanged but uncertainty grows, which is the
 * paper's step 6.
 */
export function updateRating(
  player: Rating,
  games: readonly Game[],
  tau: number = DEFAULT_TAU,
): Rating {
  const mu = toMu(player.rating);
  const phi = toPhi(player.deviation);

  if (games.length === 0) {
    return {
      ...player,
      deviation: fromPhi(Math.sqrt(phi * phi + player.volatility * player.volatility)),
    };
  }

  // Step 3 and 4: estimated variance, and the estimated improvement.
  let invV = 0;
  let deltaSum = 0;
  for (const { opponent, score } of games) {
    const oppMu = toMu(opponent.rating);
    const oppPhi = toPhi(opponent.deviation);
    const gPhi = g(oppPhi);
    const e = expectedScore(mu, oppMu, oppPhi);
    invV += gPhi * gPhi * e * (1 - e);
    deltaSum += gPhi * (score - e);
  }
  const v = 1 / invV;
  const delta = v * deltaSum;

  const sigma = newVolatility(phi, player.volatility, v, delta, tau);

  // Step 6 and 7: pre-period deviation, then the new deviation and rating.
  const phiStar = Math.sqrt(phi * phi + sigma * sigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + invV);
  const newMu = mu + newPhi * newPhi * deltaSum;

  return {
    rating: fromMu(newMu),
    deviation: fromPhi(newPhi),
    volatility: sigma,
  };
}

/** One puzzle attempt: `score` is 1 if solved cleanly, 0 otherwise. */
export function applyResult(player: Rating, opponent: Opponent, score: number): Rating {
  return updateRating(player, [{ opponent, score }]);
}

/**
 * Grow uncertainty for time spent away, so a player returning after months is
 * correctly treated as unproven again.
 *
 * Capped at the deviation of a brand new player — beyond that the system knows
 * nothing more, and letting it grow further would make the first result back
 * swing wildly.
 */
export function decayDeviation(player: Rating, elapsedPeriods: number): Rating {
  if (elapsedPeriods <= 0) return player;

  const phi = toPhi(player.deviation);
  const decayed = Math.sqrt(phi * phi + player.volatility * player.volatility * elapsedPeriods);

  return {
    ...player,
    deviation: Math.min(fromPhi(decayed), DEFAULT_RATING.deviation),
  };
}
