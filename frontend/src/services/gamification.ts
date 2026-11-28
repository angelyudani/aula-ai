import { BADGES, levelForXp, LEVELS, type BadgeId, type PlayerState } from '../types/student'

/** Eventos que el frontend puede reportar al sistema de progresión. */
export type GameEvent =
  | { type: 'practice-answer'; correct: false }
  | { type: 'practice-answer'; correct: true; hintsUsed: number }
  /** XP extra. Si lleva `key`, solo se cobra una vez; `badge` se desbloquea si aún no lo tiene. */
  | { type: 'bonus'; xp: number; label: string; key?: string; badge?: BadgeId }

export type GameToast = { id: number; kind: 'xp' | 'level' | 'badge'; icon: string; title: string; detail: string }

export type GameResult = {
  player: PlayerState
  /** XP efectivamente ganados con este evento (ya con combo). */
  xpGained: number
  multiplier: number
  toasts: Omit<GameToast, 'id'>[]
}

export type GameDispatch = (event: GameEvent) => GameResult

export const MAX_COMBO = 3

/** XP base por ejercicio según pistas usadas: 0 → 30, 1 → 20, 2-3 → 15. */
export function baseXpForHints(hintsUsed: number): number {
  if (hintsUsed <= 0) return 30
  if (hintsUsed === 1) return 20
  return 15
}

/** Multiplicador que recibirá la PRÓXIMA respuesta correcta (x1, x2, x3). */
export function comboMultiplier(streak: number): number {
  return Math.min(Math.max(streak, 0) + 1, MAX_COMBO)
}

export function applyGameEvent(player: PlayerState, event: GameEvent): GameResult {
  const toasts: GameResult['toasts'] = []
  let next: PlayerState = { ...player }
  let xpGained = 0
  let multiplier = 1

  const unlock = (id: BadgeId) => {
    if (next.unlockedBadges.includes(id)) return
    next = { ...next, unlockedBadges: [...next.unlockedBadges, id] }
    const badge = BADGES.find((item) => item.id === id)
    if (badge) toasts.push({ kind: 'badge', icon: badge.icon, title: '¡Logro desbloqueado!', detail: `${badge.name} — ${badge.hint}` })
  }

  if (event.type === 'practice-answer') {
    if (!event.correct) {
      next.streak = 0
      return { player: next, xpGained: 0, multiplier: 1, toasts }
    }
    multiplier = comboMultiplier(player.streak)
    xpGained = baseXpForHints(event.hintsUsed) * multiplier
    next.streak = player.streak + 1
    next.bestStreak = Math.max(player.bestStreak, next.streak)
    unlock('first-correct')
    if (event.hintsUsed <= 0) unlock('no-hints')
    if (next.streak >= 3) unlock('streak-3')
    if (next.streak >= 5) unlock('streak-5')
  } else {
    if (event.key) {
      if (next.claimedRewards.includes(event.key)) {
        if (event.badge) unlock(event.badge)
        return { player: next, xpGained: 0, multiplier: 1, toasts }
      }
      next.claimedRewards = [...next.claimedRewards, event.key]
    }
    xpGained = Math.max(0, Math.floor(event.xp))
    if (event.badge) unlock(event.badge)
  }

  const before = levelForXp(player.xp)
  next.xp = player.xp + xpGained
  const after = levelForXp(next.xp)
  next.level = after.level

  if (xpGained > 0) {
    toasts.unshift({
      kind: 'xp',
      icon: '✨',
      title: `+${xpGained} XP${multiplier > 1 ? ` · Combo x${multiplier}` : ''}`,
      detail: event.type === 'bonus' ? event.label : 'Respuesta correcta',
    })
  }
  if (after.level > before.level && after.level <= LEVELS.length) {
    toasts.push({ kind: 'level', icon: '🏆', title: `¡Subiste al nivel ${after.level}!`, detail: after.title })
  }
  return { player: next, xpGained, multiplier, toasts }
}
