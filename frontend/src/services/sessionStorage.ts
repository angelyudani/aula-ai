import { BADGES, initialPlayerState, initialPracticeStats, levelForXp, type BadgeId, type DiagnosticReport, type PlayerState, type PracticeStats, type StudentTopic, type TopicResult } from '../types/student'

/** Persistencia local del diagnóstico y la práctica para que un refresh en plena demo no borre el progreso. */
const REPORT_KEY = 'aula-ai-diagnostic-report'
const STATS_KEY = 'aula-ai-practice-stats'

const TOPICS: StudentTopic[] = ['suma', 'resta', 'multiplicacion', 'fracciones']
const LEVELS: TopicResult['level'][] = ['Dominado', 'En práctica', 'Necesita apoyo']

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function count(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

/** Devuelve el reporte guardado solo si es íntegro (los 4 temas, porcentajes finitos 0-100); si no, null. */
export function loadDiagnosticReport(): DiagnosticReport | null {
  const raw = readJson(REPORT_KEY)
  if (!isRecord(raw) || !Array.isArray(raw.topics) || typeof raw.completedAt !== 'string') return null
  if (Number.isNaN(new Date(raw.completedAt).getTime())) return null

  const topics: TopicResult[] = []
  for (const topic of TOPICS) {
    const row = raw.topics.find((item) => isRecord(item) && item.topic === topic)
    if (!isRecord(row)) return null
    const percentage = Number(row.percentage)
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) return null
    const level = LEVELS.includes(row.level as TopicResult['level']) ? (row.level as TopicResult['level']) : 'En práctica'
    topics.push({ topic, correct: count(row.correct), incorrect: count(row.incorrect), percentage: Math.round(percentage), level })
  }

  return {
    studentId: typeof raw.studentId === 'string' ? raw.studentId : 'alum-demo-45',
    studentName: typeof raw.studentName === 'string' ? raw.studentName : 'Sofía',
    completedAt: raw.completedAt,
    topics,
    answers: isRecord(raw.answers)
      ? Object.fromEntries(Object.entries(raw.answers).filter(([, v]) => typeof v === 'string')) as Record<string, string>
      : {},
    source: raw.source === 'api' ? 'api' : 'mock',
  }
}

export function loadPracticeStats(): PracticeStats {
  const raw = readJson(STATS_KEY)
  if (!isRecord(raw)) return initialPracticeStats
  const ids = Array.isArray(raw.completedExerciseIds)
    ? [...new Set(raw.completedExerciseIds.filter((id): id is string => typeof id === 'string'))]
    : []
  return {
    completed: ids.length,
    correct: count(raw.correct),
    incorrect: count(raw.incorrect),
    attempts: count(raw.attempts),
    completedExerciseIds: ids,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  }
}

function write(key: string, value: unknown | null) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Sin almacenamiento disponible: la sesión sigue funcionando en memoria.
  }
}

/** Progresión del jugador (gamificación). */
const PLAYER_KEY = 'aula-ai-player-state'
const BADGE_IDS = new Set<string>(BADGES.map((badge) => badge.id))

/** Migración segura: sesiones antiguas no tienen esta clave y datos corruptos caen a valores iniciales sin NaN. */
export function loadPlayerState(): PlayerState {
  const raw = readJson(PLAYER_KEY)
  if (!isRecord(raw)) return initialPlayerState
  const xp = count(raw.xp)
  const streak = count(raw.streak)
  const strings = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string'))] : [])
  return {
    xp,
    level: levelForXp(xp).level,
    streak,
    bestStreak: Math.max(count(raw.bestStreak), streak),
    unlockedBadges: strings(raw.unlockedBadges).filter((id): id is BadgeId => BADGE_IDS.has(id)),
    claimedRewards: strings(raw.claimedRewards),
  }
}

export const savePlayerState = (player: PlayerState) => write(PLAYER_KEY, player)
export const saveDiagnosticReport =(report: DiagnosticReport | null) => write(REPORT_KEY, report)
export const savePracticeStats = (stats: PracticeStats) => write(STATS_KEY, stats)
