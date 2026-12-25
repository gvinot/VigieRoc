interface Rule {
  /** La durée de la fenêtre, en secondes. */
  readonly window: number;
  readonly max: number;
}

/**
 * Compte les essais par clé, sur une fenêtre glissante. Le compteur de Better Auth ne repart qu'après
 * une minute sans aucun essai : vingt personnes qui se connectent à la suite bloqueraient le club.
 *
 * En mémoire : un seul serveur par club (D-31). Un redémarrage remet les compteurs à zéro.
 */
export class AttemptLimiter {
  private readonly attempts = new Map<string, { until: number; times: readonly number[] }>();

  /** Compte un essai, ou le refuse et dit dans combien de secondes réessayer. */
  consume(key: string, { window, max }: Rule): { allowed: boolean; retryAfter: number | null } {
    const now = Date.now();
    for (const [other, { until }] of this.attempts) {
      if (until <= now) this.attempts.delete(other);
    }
    const length = window * 1000;
    const times = (this.attempts.get(key)?.times ?? []).filter((t) => t > now - length);
    const [oldest] = times;
    if (oldest !== undefined && times.length >= max) {
      return { allowed: false, retryAfter: Math.ceil((oldest + length - now) / 1000) };
    }
    this.attempts.set(key, { until: now + length, times: [...times, now] });
    return { allowed: true, retryAfter: null };
  }
}
