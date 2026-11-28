import type { ChatRequest, ChatResponse, DiagnosticRequest, DiagnosticResponse, TeacherSummaryResponse } from '../types/api'

const API_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:3000')

/** Tiempos máximos: si el backend se cuelga, la interfaz debe poder caer a su modo local en vez de quedarse cargando. */
const DEFAULT_TIMEOUT_MS = 8000
const CHAT_TIMEOUT_MS = 20000

async function request(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new Error('El servidor tardó demasiado en responder.')
    }
    throw new Error('No se pudo conectar con el servidor.')
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error || `Error del servidor (${response.status})`)
  }
  return response.json() as Promise<T>
}

export async function submitDiagnostic(payload: DiagnosticRequest): Promise<DiagnosticResponse> {
  const response = await request('/diagnostic', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readResponse<DiagnosticResponse>(response)
}

export async function getTeacherSummary(): Promise<TeacherSummaryResponse> {
  const response = await request('/teacher/summary')
  return readResponse<TeacherSummaryResponse>(response)
}

/**
 * Envía un mensaje al tutor. Una respuesta 400 con `blocked: true` es el candado de privacidad:
 * se devuelve como respuesta normal para mostrarla en el chat. Cualquier otro error lanza excepción.
 */
export async function sendChatMessage(payload: ChatRequest): Promise<ChatResponse> {
  const response = await request(
    '/api/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    CHAT_TIMEOUT_MS,
  )
  if (response.status === 400) {
    const body = await response.json().catch(() => null) as (Partial<ChatResponse> & { error?: string }) | null
    if (body?.blocked && body.reply) return { reply: body.reply, blocked: true }
    throw new Error(body?.error || 'No pude procesar tu mensaje.')
  }
  const data = await readResponse<Partial<ChatResponse>>(response)
  if (!data.reply) throw new Error('El tutor no devolvió una respuesta.')
  return { reply: data.reply, blocked: Boolean(data.blocked), source: data.source }
}
