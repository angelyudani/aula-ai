/** Frontend session models. These are not the server API contracts. */
export type StudentTopic = 'suma' | 'resta' | 'multiplicacion' | 'fracciones'

export type TopicResult = {
  topic: StudentTopic
  correct: number
  incorrect: number
  percentage: number
  level: 'Dominado' | 'En práctica' | 'Necesita apoyo'
}

export type DiagnosticReport = {
  studentId: string
  studentName: string
  completedAt: string
  topics: TopicResult[]
  answers: Record<string, string>
  source: 'mock' | 'api'
}

export type PracticeStats = {
  /** Distinct practice questions solved correctly. */
  completed: number
  /** Correct answer submissions. */
  correct: number
  /** Incorrect answer submissions; a question can have multiple attempts. */
  incorrect: number
  attempts: number
  completedExerciseIds: string[]
  updatedAt: string | null
}

export const initialPracticeStats: PracticeStats = {
  completed: 0,
  correct: 0,
  incorrect: 0,
  attempts: 0,
  completedExerciseIds: [],
  updatedAt: null,
}

export const topicLabels: Record<StudentTopic, string> = {
  suma: 'Suma',
  resta: 'Resta',
  multiplicacion: 'Multiplicación',
  fracciones: 'Fracciones',
}

/** ---------- Gamificación del estudiante ---------- */
export type BadgeId =
  | 'first-correct'
  | 'streak-3'
  | 'streak-5'
  | 'no-hints'
  | 'quick-challenge'
  | 'first-reading'
  | 'tutor-explorer'
  | 'diagnostic-done'

export type BadgeDef = { id: BadgeId; icon: string; name: string; hint: string }

export const BADGES: BadgeDef[] = [
  { id: 'diagnostic-done', icon: '🧭', name: 'Punto de partida', hint: 'Completa el diagnóstico inicial' },
  { id: 'first-correct', icon: '🌟', name: 'Primer acierto', hint: 'Resuelve tu primer ejercicio de práctica' },
  { id: 'no-hints', icon: '🧠', name: 'Mente independiente', hint: 'Resuelve un ejercicio sin usar pistas' },
  { id: 'streak-3', icon: '🔥', name: 'Racha de 3', hint: 'Racha de 3 aciertos seguidos' },
  { id: 'streak-5', icon: '⚡', name: 'Imparable', hint: 'Racha de 5 aciertos seguidos' },
  { id: 'quick-challenge', icon: '🚀', name: 'Relámpago', hint: 'Completa un Reto Rápido de 3 ejercicios' },
  { id: 'first-reading', icon: '📖', name: 'Lector curioso', hint: 'Primera lectura completada' },
  { id: 'tutor-explorer', icon: '🤖', name: 'Explorador del Tutor IA', hint: 'Responde un mini-reto del Tutor IA' },
]

export type PlayerState = {
  xp: number
  /** Siempre derivado de xp; se guarda solo por conveniencia. */
  level: number
  /** Racha actual de aciertos consecutivos. */
  streak: number
  bestStreak: number
  unlockedBadges: BadgeId[]
  /** Recompensas de un solo uso ya cobradas (p. ej. 'reading:huerto-biblioteca'). */
  claimedRewards: string[]
}

export const initialPlayerState: PlayerState = {
  xp: 0,
  level: 1,
  streak: 0,
  bestStreak: 0,
  unlockedBadges: [],
  claimedRewards: [],
}

/** Tramos de XP: el nivel i (1-based) empieza en LEVELS[i-1].minXp. */
export const LEVELS: { minXp: number; title: string }[] = [
  { minXp: 0, title: 'Explorador Numérico' },
  { minXp: 100, title: 'Aprendiz de Sumas' },
  { minXp: 250, title: 'Estratega de Fracciones' },
  { minXp: 450, title: 'Domador de Tablas' },
  { minXp: 700, title: 'Maestro Algebraico' },
  { minXp: 1000, title: 'Leyenda de AULA' },
]

export type LevelInfo = {
  level: number
  title: string
  /** XP acumulados dentro del nivel actual. */
  xpInLevel: number
  /** XP que abarca el nivel actual (null en el nivel máximo). */
  xpToNext: number | null
  /** 0-100 */
  progress: number
}

export function levelForXp(xp: number): LevelInfo {
  const safe = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0
  let idx = 0
  for (let i = 0; i < LEVELS.length; i += 1) if (safe >= LEVELS[i].minXp) idx = i
  const current = LEVELS[idx]
  const next = LEVELS[idx + 1]
  if (!next) return { level: idx + 1, title: current.title, xpInLevel: safe - current.minXp, xpToNext: null, progress: 100 }
  const span = next.minXp - current.minXp
  const xpInLevel = safe - current.minXp
  return { level: idx + 1, title: current.title, xpInLevel, xpToNext: span, progress: Math.round((xpInLevel / span) * 100) }
}

/** The deterministic mock chooses the lowest diagnostic percentage. */
export function weakestTopic(topics: TopicResult[]): StudentTopic {
  return [...topics].sort((a, b) => a.percentage - b.percentage)[0]?.topic ?? 'fracciones'
}
