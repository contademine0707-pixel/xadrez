// Implementação simplificada do Glicko-2 para cálculo de ELO
// Baseado no algoritmo original de Mark Glickman

export class Glicko2 {
  constructor() {
    this.tau = 0.5; // Constante do sistema (volatilidade)
  }

  // Converter rating ELO para escala Glicko-2
  static eloToGlicko(rating, rd) {
    return {
      mu: (rating - 1500) / 173.7178,
      phi: rd / 173.7178,
    };
  }

  // Converter escala Glicko-2 para ELO
  static glickoToElo(mu, phi) {
    return {
      rating: Math.round(173.7178 * mu + 1500),
      rd: Math.round(173.7178 * phi),
    };
  }

  // Função g(phi)
  static g(phi) {
    return 1 / Math.sqrt(1 + 3 * phi * phi / (Math.PI * Math.PI));
  }

  // Função E(s | mu, mu_j, phi_j)
  static E(mu, muJ, phiJ) {
    return 1 / (1 + Math.exp(-this.g(phiJ) * (mu - muJ)));
  }

  // Atualizar rating após uma série de jogos
  static updateRating(player, opponents, outcomes, tau = 0.5) {
    const { mu, phi, sigma } = player;

    if (opponents.length === 0) {
      // Sem jogos - aumentar incerteza
      const newPhi = Math.min(Math.sqrt(phi * phi + sigma * sigma), 350 / 173.7178);
      return { mu, phi: newPhi, sigma };
    }

    // Calcular variância estimada
    let vInv = 0;
    let deltaSum = 0;

    for (let i = 0; i < opponents.length; i++) {
      const { mu: muJ, phi: phiJ } = opponents[i];
      const g = this.g(phiJ);
      const E = this.E(mu, muJ, phiJ);
      vInv += g * g * E * (1 - E);
      deltaSum += g * (outcomes[i] - E);
    }

    const v = 1 / vInv;
    const delta = v * deltaSum;

    // Determinar nova volatilidade (sigma) - algoritmo iterativo
    let newSigma = this.volatilityUpdate(mu, phi, sigma, delta, v, tau);

    // Atualizar phi e mu
    const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
    const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
    const newMu = mu + newPhi * newPhi * deltaSum;

    return { mu: newMu, phi: newPhi, sigma: newSigma };
  }

  // Atualização de volatilidade (algoritmo de Illinois)
  static volatilityUpdate(mu, phi, sigma, delta, v, tau) {
    const a = Math.log(sigma * sigma);
    const epsilon = 0.000001;

    const f = (x) => {
      const ex = Math.exp(x);
      const phiStar2 = phi * phi + ex;
      return (ex * (delta * delta - phiStar2 - v) / (2 * phiStar2 * phiStar2)) - ((x - a) / (tau * tau));
    };

    let A = a;
    let B;

    if (delta * delta > phi * phi + v) {
      B = Math.log(delta * delta - phi * phi - v);
    } else {
      let k = 1;
      while (f(a - k * tau) < 0) k++;
      B = a - k * tau;
    }

    let fA = f(A);
    let fB = f(B);

    while (Math.abs(B - A) > epsilon) {
      const C = A + (A - B) * fA / (fB - fA);
      const fC = f(C);

      if (fC * fB < 0) {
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
}

// Classe simplificada para ELO tradicional (mais fácil de entender)
export class EloRating {
  static calculateKFactor(rating, gamesPlayed, timeControl) {
    const kFactors = {
      CLASSICAL: 20,
      RAPID: 25,
      BLITZ: 30,
      BULLET: 40,
    };

    let k = kFactors[timeControl] || 20;

    // Reduzir K para ratings altos
    if (rating >= 2400) k = Math.max(k, 10);
    else if (rating >= 2000) k = Math.max(k, 15);

    // Reduzir K para jogadores experientes
    if (gamesPlayed > 30) k = Math.max(k * 0.8, 10);

    return k;
  }

  static expectedScore(ratingA, ratingB) {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  }

  static updateRating(ratingA, ratingB, scoreA, kFactor) {
    const expectedA = this.expectedScore(ratingA, ratingB);
    const newRatingA = Math.round(ratingA + kFactor * (scoreA - expectedA));
    const newRatingB = Math.round(ratingB + kFactor * ((1 - scoreA) - (1 - expectedA)));
    return { newRatingA, newRatingB };
  }

  // Calcular mudança de rating para exibição
  static getRatingChange(ratingA, ratingB, scoreA, timeControl, gamesPlayed) {
    const kFactor = this.calculateKFactor(ratingA, gamesPlayed, timeControl);
    const expectedA = this.expectedScore(ratingA, ratingB);
    return Math.round(kFactor * (scoreA - expectedA));
  }
}

// Sistema híbrido: ELO simples para display, Glicko-2 interno
export class RatingSystem {
  static calculateRatingChange(playerRating, opponentRating, score, timeControl, gamesPlayed) {
    return EloRating.getRatingChange(playerRating, opponentRating, score, timeControl, gamesPlayed);
  }

  static applyResult(whiteRating, blackRating, result, timeControl, whiteGames, blackGames) {
    let whiteScore, blackScore;

    switch (result) {
      case 'WHITE_WINS':
        whiteScore = 1; blackScore = 0; break;
      case 'BLACK_WINS':
        whiteScore = 0; blackScore = 1; break;
      case 'DRAW':
      case 'STALEMATE':
      case 'INSUFFICIENT_MATERIAL':
      case 'THREEFOLD_REPETITION':
      case 'FIFTY_MOVE_RULE':
        whiteScore = 0.5; blackScore = 0.5; break;
      default:
        whiteScore = 0.5; blackScore = 0.5;
    }

    const whiteChange = this.calculateRatingChange(whiteRating, blackRating, whiteScore, timeControl, whiteGames);
    const blackChange = this.calculateRatingChange(blackRating, whiteRating, blackScore, timeControl, blackGames);

    return {
      white: { newRating: whiteRating + whiteChange, change: whiteChange },
      black: { newRating: blackRating + blackChange, change: blackChange },
    };
  }
}

export default { Glicko2, EloRating, RatingSystem };