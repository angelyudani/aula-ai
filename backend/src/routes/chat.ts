import { Router, Request, Response } from 'express';
import {
  generateSocraticReply,
  buildVideoReply,
  extractVideoTopic,
  isVideoRequest,
  CHAT_MODEL,
  MAX_HISTORY_MESSAGES,
  type AcademicContext,
  type AppSection,
  type ChatTurn
} from '../services/aiTutorService';
import type { MathTopic } from '../data/mathFallbackReplies';

const router = Router();

const MAX_MESSAGE_LENGTH = 600;
const MAX_HISTORY_TURNS = MAX_HISTORY_MESSAGES;
const MAX_EXERCISE_LENGTH = 300;
const SECTIONS: AppSection[] = ['inicio', 'diagnostico', 'practica', 'progreso', 'lectura'];
const TOPICS: MathTopic[] = ['suma', 'resta', 'multiplicacion', 'fracciones'];

interface ChatRequestBody {
  message?: unknown;
  role?: unknown;
  language?: unknown;
  /** Texto libre heredado (burbuja docente). */
  context?: unknown;
  /** Turnos recientes de la conversación: { role: 'user' | 'tutor', text }. */
  history?: unknown;
  /** Contexto académico anónimo: sección, temas débiles y ejercicio activo. */
  academicContext?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Solo pasan role/text válidos y recortados: el cliente no puede colar otros campos. */
function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatTurn[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if ((item.role !== 'user' && item.role !== 'tutor') || typeof item.text !== 'string') continue;
    const text = item.text.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (text) turns.push({ role: item.role, text });
  }
  return turns.slice(-MAX_HISTORY_TURNS);
}

/** Lista blanca: secciones y temas válidos, puntajes numéricos y un ejercicio acotado. Nada personal. */
function sanitizeAcademicContext(raw: unknown): AcademicContext | undefined {
  if (!isRecord(raw)) return undefined;
  const ctx: AcademicContext = {};

  if (typeof raw.section === 'string' && (SECTIONS as string[]).includes(raw.section)) {
    ctx.section = raw.section as AppSection;
  }
  if (typeof raw.activeTopic === 'string' && (TOPICS as string[]).includes(raw.activeTopic)) {
    ctx.activeTopic = raw.activeTopic as MathTopic;
  }
  if (typeof raw.activeExercise === 'string' && raw.activeExercise.trim()) {
    ctx.activeExercise = raw.activeExercise.trim().slice(0, MAX_EXERCISE_LENGTH);
  }
  if (Array.isArray(raw.weakTopics)) {
    const weak: NonNullable<AcademicContext['weakTopics']> = [];
    for (const item of raw.weakTopics.slice(0, TOPICS.length)) {
      if (!isRecord(item)) continue;
      if (typeof item.topic !== 'string' || !(TOPICS as string[]).includes(item.topic)) continue;
      const percentage = Number(item.percentage);
      if (!Number.isFinite(percentage)) continue;
      weak.push({
        topic: item.topic as MathTopic,
        percentage: Math.max(0, Math.min(100, Math.round(percentage)))
      });
    }
    if (weak.length) ctx.weakTopics = weak;
  }
  return Object.keys(ctx).length ? ctx : undefined;
}

function containsSensitiveData(text: string): { blocked: boolean; reason?: string } {
  const patterns: Array<{ regex: RegExp; reason: string }> = [
    {
      regex: /\b[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b/i,
      reason: 'Se detectó una posible CURP.'
    },
    {
      regex: /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/i,
      reason: 'Se detectó un posible RFC.'
    },
    {
      regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
      reason: 'Se detectó un correo electrónico personal.'
    },
    {
      // Teléfonos de 10+ dígitos. Un número de 8 dígitos (p. ej. 12345678 + 1) es aritmética, no un teléfono.
      regex: /(?<![\d.,])(?:\+?52[\s-]?)?\d{2,3}[\s-]?\d{4}[\s-]?\d{4}(?![\d.,])/,
      reason: 'Se detectó un número telefónico.'
    },
    {
      regex: /\b(?:matr[ií]cula|boleta|expediente|folio)\s*(?:de|:|#)?\s*[a-zA-Z0-9-]{4,}/i,
      reason: 'Se detectó una matrícula o número de expediente.'
    },
    {
      regex: /\b(?:alumno|alumna|estudiante)\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+/,
      reason: 'Se detectó el nombre completo de un estudiante. Usa códigos anónimos como alum-demo-45.'
    }
  ];

  for (const item of patterns) {
    if (item.regex.test(text)) {
      return { blocked: true, reason: item.reason };
    }
  }
  return { blocked: false };
}

/** Respaldo del copiloto DOCENTE. El respaldo del estudiante vive en data/mathFallbackReplies.ts. */
function buildTeacherFallback(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes('fracc')) {
    return [
      '📘 **Guía Didáctica Rápida — Fracciones (15 min)**',
      '• **Objetivo:** Comprender equivalencia y suma con distinto denominador sin memorizar reglas mecánicas.',
      '• **Actividad en clase:** Divide al grupo en parejas con tiras de papel (1 entero, 1/2, 1/4 y 1/8) para representar físicamente 1/2 + 1/4 antes de pasar al pizarrón.',
      '• **Cierre:** Pide que expliquen con sus propias palabras por qué no se suman los denominadores directamente.'
    ].join('\n');
  }
  return [
    '👩‍🏫 **Sugerencia Pedagógica AULA AI**',
    '1. **Diagnóstico focalizado:** Agrupa a los estudiantes con puntaje menor al 60% en bloques de 15 minutos con material visual.',
    '2. **Micro-reflexión:** Antes de validar una respuesta, pide que escriban en una línea *por qué* eligieron ese procedimiento.',
    '3. **Privacidad:** Recuerda trabajar siempre con identificadores anónimos (ej. `alum-demo-45`).'
  ].join('\n');
}

router.post('/', async (req: Request<unknown, unknown, ChatRequestBody>, res: Response) => {
  const body: ChatRequestBody = isRecord(req.body) ? req.body : {};

  if (body.message !== undefined && typeof body.message !== 'string') {
    res.status(400).json({ error: 'El mensaje debe ser texto.' });
    return;
  }
  const message = (body.message || '').trim();
  const role: 'student' | 'teacher' = body.role === 'teacher' ? 'teacher' : 'student';
  const language: 'es' | 'en' | 'pt' = body.language === 'en' || body.language === 'pt' ? body.language : 'es';
  const context = typeof body.context === 'string' ? body.context.trim().slice(0, 120) : '';
  const history = sanitizeHistory(body.history);
  const academicContext = sanitizeAcademicContext(body.academicContext);

  if (!message) {
    res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
    return;
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    res.status(400).json({ error: `El mensaje es muy largo (máximo ${MAX_MESSAGE_LENGTH} caracteres).` });
    return;
  }

  // Candado de privacidad: se revisa TODO lo que llegaría al LLM, no solo el mensaje actual.
  const textsToCheck = [
    message,
    ...history.filter((turn) => turn.role === 'user').map((turn) => turn.text),
    academicContext?.activeExercise ?? '',
    context
  ];
  for (const text of textsToCheck) {
    const privacyCheck = containsSensitiveData(text);
    if (privacyCheck.blocked) {
      res.status(400).json({
        blocked: true,
        reply: `🔒 **Candado de Privacidad AULA AI:** ${privacyCheck.reason} Por protección de datos, nunca ingreses nombres reales, correos, CURP o expedientes identificables.`
      });
      return;
    }
  }

  // Estudiante: tutor socrático de aritmética y álgebra con historial y contexto académico.
  if (role === 'student') {
    // Petición de video: el enlace lo arma el backend (nunca el LLM) y no consume tokens del modelo.
    if (isVideoRequest(message)) {
      const topic = extractVideoTopic(message, academicContext);
      res.json({ blocked: false, source: 'local-fallback', reply: await buildVideoReply(topic) });
      return;
    }
    const result = await generateSocraticReply({ message, history, language, academicContext });
    res.json({
      blocked: false,
      source: result.source === 'ai' ? 'gemini' : 'local-fallback',
      reply: result.reply
    });
    return;
  }

  // Docente: se conserva el copiloto de guías didácticas.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.json({ blocked: false, source: 'local-fallback', reply: buildTeacherFallback(message) });
    return;
  }

  const systemInstruction = `Eres el Asistente Pedagógico de AULA AI para docentes. Responde en español de forma clara, estructurada y accionable. Genera guías didácticas, dinámicas de clase de 15 minutos y estrategias de intervención basadas en métricas anónimas del grupo. Nunca solicites ni proceses datos personales reales de alumnos. Contexto actual: ${context || 'Panel Docente'}.`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(9000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: 450, thinkingConfig: { thinkingBudget: 0 } }
        })
      }
    );
    if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || buildTeacherFallback(message);
    res.json({ blocked: false, source: 'gemini', reply });
  } catch {
    res.json({ blocked: false, source: 'local-fallback', reply: buildTeacherFallback(message) });
  }
});

export default router;
