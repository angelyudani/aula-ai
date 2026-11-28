import { BADGES, levelForXp, type PlayerState } from '../types/student'
import type { GameToast } from '../services/gamification'

/** Barra de jugador compacta: nivel, progreso de XP, racha y medallas. */
export function PlayerHud({ player }: { player: PlayerState }) {
  const info = levelForXp(player.xp)
  return (
    <section className="player-hud" aria-label="Tu progreso de jugador">
      <div className="player-hud-top">
        <span className="player-level-badge" aria-hidden="true">{info.level}</span>
        <div className="player-hud-title">
          <strong>Nivel {info.level}</strong>
          <small>{info.title}</small>
        </div>
      </div>
      <div className="player-xp-track" role="progressbar" aria-label="Progreso de XP hacia el siguiente nivel" aria-valuenow={info.progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${info.progress}%` }} />
      </div>
      <div className="player-xp-caption">
        <span>{player.xp} XP</span>
        <span>{info.xpToNext === null ? 'Nivel máximo' : `${info.xpInLevel} / ${info.xpToNext}`}</span>
      </div>
      <div className="player-hud-stats">
        <span className={`player-chip ${player.streak > 0 ? 'is-hot' : ''}`} title="Racha de aciertos consecutivos">🔥 {player.streak}</span>
        <span className="player-chip" title="Medallas desbloqueadas">🏅 {player.unlockedBadges.length}/{BADGES.length}</span>
      </div>
    </section>
  )
}

/** Notificaciones tipo "Logro desbloqueado" con animación CSS. */
export function GameToasts({ toasts, onDismiss }: { toasts: GameToast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="game-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <button key={toast.id} type="button" className={`game-toast game-toast-${toast.kind}`} onClick={() => onDismiss(toast.id)}>
          <span className="game-toast-icon" aria-hidden="true">{toast.icon}</span>
          <span className="game-toast-copy">
            <strong>{toast.title}</strong>
            <small>{toast.detail}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
