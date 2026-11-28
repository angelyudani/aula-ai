import * as dotenv from "dotenv";
dotenv.config();
import { GoogleGenAI } from "@google/genai";
import { getFallbackHint } from "../data/fallbackHints";
import { buildMathFallbackReply, type MathTopic } from "../data/mathFallbackReplies";

// Conecta con Google usando la clave oculta de .env
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface HintRequest {
  questionPrompt: string;
  studentAnswer: string;
  errorPattern: string;
  hintLevel: 1 | 2 | 3;
}

export interface HintResponse {
  hintLevel: 1 | 2 | 3;
  message: string;
  source: "ai" | "fallback";
}

// Instrucción dinámica según el botón de ayuda que presione el alumno
const LEVEL_RULES: Record<1 | 2 | 3, string> = {
  1: "NIVEL 1 (Pregunta guía): Haz una sola pregunta corta que ayude al estudiante a notar su error y pensar cuál es el primer paso correcto.",
  2: "NIVEL 2 (Concepto): Explica brevemente el concepto o procedimiento matemático que necesita aplicar, sin hacer las operaciones de su ejercicio.",
  3: "NIVEL 3 (Ejemplo análogo): Muestra un ejercicio parecido con NÚMEROS DIFERENTES completamente resuelto paso a paso, e invítalo a replicarlo en el suyo."
};

export async function generateTutorHint(req: HintRequest): Promise<HintResponse> {
  const { questionPrompt, studentAnswer, errorPattern, hintLevel } = req;

  // Si falta la clave en .env, activa el Plan B
  if (!process.env.GEMINI_API_KEY) {
    return {
      hintLevel,
      message: getFallbackHint(errorPattern, hintLevel),
      source: "fallback"
    };
  }

  // Reglas fijas de comportamiento del tutor
  const systemInstruction = `
Eres un tutor de matemáticas paciente y claro para estudiantes de secundaria en México (plataforma AULA AI).
REGLAS ESTRICTAS:
1. PROHIBIDO dar la respuesta final del ejercicio del estudiante ni hacer los cálculos de sus números específicos.
2. Responde en un máximo de 3 oraciones claras y directas.
3. NO uses formato LaTeX ni signos de dólar ($). Escribe fracciones como 1/2, 3/4, etc.
4. Cumple exactamente esta instrucción de nivel: ${LEVEL_RULES[hintLevel]}
`;

  const userPrompt = `
Ejercicio del estudiante: "${questionPrompt}"
Respuesta incorrecta del estudiante: "${studentAnswer}"
Patrón de error detectado: "${errorPattern}"
Genera únicamente la pista de nivel ${hintLevel}.
`;

  try {
    // Reloj de arena: si Gemini tarda más de 4 segundos, salta al Plan B
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("AI_TIMEOUT")), 6000)
    );

    const aiPromise = ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0.4,
        maxOutputTokens: 600
      }
    });

    const response = await Promise.race([aiPromise, timeoutPromise]);
    const text = response.text?.trim();

    if (!text) throw new Error("Respuesta vacía");

    return {
      hintLevel,
      message: text,
      source: "ai"
    };
  } catch (error) {
    console.warn("[TutorAI] Activando Plan B offline:", error);
    return {
      hintLevel,
      message: getFallbackHint(errorPattern, hintLevel),
      source: "fallback"
    };
  }
}

// ---------------------------------------------------------------------------
// Chat libre: tutor socrático de matemáticas básicas (aritmética y álgebra)
// ---------------------------------------------------------------------------

export type ChatLanguage = "es" | "en" | "pt";
export type AppSection = "inicio" | "diagnostico" | "practica" | "progreso" | "lectura";

export interface ChatTurn {
  role: "user" | "tutor";
  text: string;
}

/** Contexto académico ANÓNIMO: solo temas, puntajes y ejercicio activo. Nunca datos personales. */
export interface AcademicContext {
  section?: AppSection;
  weakTopics?: { topic: MathTopic; percentage: number }[];
  activeTopic?: MathTopic;
  activeExercise?: string;
}

export interface SocraticChatRequest {
  message: string;
  history: ChatTurn[];
  language: ChatLanguage;
  academicContext?: AcademicContext;
}

export interface SocraticChatResponse {
  reply: string;
  source: "ai" | "fallback";
}

/** Modelo configurable con GEMINI_MODEL. gemini-2.5-flash fue retirado para cuentas nuevas (404). */
export const CHAT_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
/** Tope de salida (y, con thinkingBudget 0, de costo) por respuesta. */
const CHAT_MAX_OUTPUT_TOKENS = 450;
/** Últimos 6 mensajes (3 turnos) enviados al modelo. */
export const MAX_HISTORY_MESSAGES = 6;
const CHAT_TIMEOUT_MS = 14000;

const TOPIC_NAMES: Record<MathTopic, string> = {
  suma: "suma",
  resta: "resta",
  multiplicacion: "multiplicación",
  fracciones: "fracciones"
};

const SECTION_NAMES: Record<AppSection, string> = {
  inicio: "pantalla de inicio",
  diagnostico: "diagnóstico inicial",
  practica: "práctica de ejercicios",
  progreso: "revisión de su progreso",
  lectura: "módulo de lectura"
};

const LANGUAGE_NAMES: Record<ChatLanguage, string> = {
  es: "español",
  en: "inglés",
  pt: "portugués"
};

export const SOCRATIC_SYSTEM_PROMPT = `Eres el Tutor de Matemáticas de AULA AI, un tutor socrático para estudiantes de secundaria. Respondes CUALQUIER duda o ejercicio libre de estos temas:
- Aritmética: operaciones básicas, jerarquía de operaciones, regla de signos, factores primos, mcm y MCD, fracciones (simplificar, sumar/restar con distinto denominador, multiplicar, dividir), decimales, porcentajes, razones y proporciones (regla de tres), potencias y raíces.
- Álgebra: lenguaje algebraico, términos semejantes, leyes de exponentes, productos notables y factorización básica, ecuaciones lineales, sistemas 2x2 (sustitución, igualación, suma y resta) y ecuaciones cuadráticas (factorización y fórmula general).

REGLAS:
1. Adáptate EXACTAMENTE al ejercicio que escribe el alumno (usa sus números y su método), con lenguaje cercano.
2. Explica en pasos cortos numerados (1., 2., 3.), un paso por línea. Sé breve: máximo ~170 palabras; nunca dejes una frase a medias.
3. Termina SIEMPRE con una pregunta corta que compruebe comprensión o pida el siguiente paso.
4. Si pide que le resuelvas un ejercicio, no sueltes el resultado final de golpe: muestra el método y el primer paso (o un ejemplo análogo con otros números) y pídele continuar. Si ya intentó, valida lo correcto, señala el error con cariño y deja que lo corrija. Si solo pide verificar su resultado, confírmalo o guíalo.
5. Si la pregunta es ajena a matemáticas o al estudio, NO la respondas (ni siquiera en una línea): di amablemente que solo ayudas con matemáticas y propón un tema concreto de aritmética o álgebra.
6. Formato: texto plano, sin LaTeX ni signos $. Escribe fracciones como 3/4, potencias como x^2 y raíces como raíz(9). Puedes usar **negritas** para términos clave.
7. Nunca pidas ni uses datos personales (nombre, escuela, contacto); si aparecen, ignóralos.
8. Usa el historial para mantener el hilo sin repetir lo ya explicado.
9. PROHIBIDO inventar, recordar o escribir por tu cuenta URLs, enlaces o IDs de YouTube (watch?v=...) o de cualquier otro sitio. Si el alumno pide un video, el sistema le entrega el enlace verificado; tú solo explica el tema.`;

function buildContextBlock(ctx: AcademicContext | undefined, language: ChatLanguage): string {
  const lines: string[] = [`Responde en ${LANGUAGE_NAMES[language]}.`];

  if (ctx?.section) {
    lines.push(`El alumno está en la sección: ${SECTION_NAMES[ctx.section]}.`);
  }
  if (ctx?.weakTopics?.length) {
    const weak = ctx.weakTopics
      .map((item) => `${TOPIC_NAMES[item.topic]} (${item.percentage}% de aciertos en el diagnóstico)`)
      .join(", ");
    lines.push(`Temas con menor puntaje en su diagnóstico: ${weak}. Refuerza esos temas cuando sea natural.`);
  }
  if (ctx?.activeTopic) {
    lines.push(`Tema que practica ahora: ${TOPIC_NAMES[ctx.activeTopic]}.`);
  }
  if (ctx?.activeExercise) {
    lines.push(
      `Ejercicio activo en pantalla: "${ctx.activeExercise}". Si pregunta por "este ejercicio", se refiere a ese. Guíalo sin darle la respuesta final.`
    );
  }
  return lines.join("\n");
}

/** Gemini exige que el primer turno sea del usuario y los roles son "user" | "model". */
function toGeminiContents(history: ChatTurn[], message: string) {
  const turns = history.map((turn) => ({
    role: turn.role === "user" ? ("user" as const) : ("model" as const),
    parts: [{ text: turn.text }]
  }));
  while (turns.length > 0 && turns[0].role !== "user") turns.shift();
  turns.push({ role: "user", parts: [{ text: message }] });
  return turns;
}

export async function generateSocraticReply(req: SocraticChatRequest): Promise<SocraticChatResponse> {
  const { message, history, language, academicContext } = req;
  const fallback = (): SocraticChatResponse => ({
    reply: buildMathFallbackReply(message, academicContext?.activeTopic),
    source: "fallback"
  });

  if (!process.env.GEMINI_API_KEY) return fallback();

  const systemInstruction = `${SOCRATIC_SYSTEM_PROMPT}

CONTEXTO ACADÉMICO ANÓNIMO DE LA SESIÓN:
${buildContextBlock(academicContext, language)}`;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), CHAT_TIMEOUT_MS);
    });

    const callModel = () =>
      ai.models.generateContent({
        model: CHAT_MODEL,
        contents: toGeminiContents(history.slice(-MAX_HISTORY_MESSAGES), message),
        config: {
          systemInstruction,
          temperature: 0.5,
          maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
          thinkingConfig: { thinkingBudget: 0 }
        }
      });

    // 503 (alta demanda) y 429 (cuota por minuto) son transitorios: un reintento corto evita caer al respaldo.
    const aiCall = callModel().catch(async (error: unknown) => {
      const status = (error as { status?: number }).status;
      if (status !== 503 && status !== 429) throw error;
      await new Promise((resolve) => setTimeout(resolve, 800));
      return callModel();
    });

    const response = await Promise.race([aiCall, timeout]);
    const text = response.text?.trim();
    if (!text) throw new Error("Respuesta vacía");

    return { reply: text, source: "ai" };
  } catch (error) {
    console.warn("[SocraticChat] Activando respaldo local:", error);
    return fallback();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Recomendación de videos en español (enlaces reales, nunca inventados por el LLM)
// ---------------------------------------------------------------------------

export interface TopVideo {
  title: string;
  url: string;
  source: "youtube-api" | "curated" | "search";
}

/** Orden por número de visualizaciones en la página de resultados de YouTube. */
const YT_SORT_BY_VIEWS = "&sp=CAMSAhAB";

function ytSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${YT_SORT_BY_VIEWS}`;
}

interface CuratedVideo {
  keywords: RegExp;
  title: string;
  /** Canal de referencia en español; el enlace abre sus resultados más vistos sobre el tema. */
  channel: string;
  query: string;
}

/**
 * Mapa curado: canales líderes en español. Se enlaza a la búsqueda del canal ordenada por vistas
 * (siempre válida) en lugar de IDs fijos, que pueden desaparecer o no coincidir con el tema.
 */
const CURATED_VIDEOS: CuratedVideo[] = [
  { keywords: /(suma|resta|sumar|restar).*fraccion|fraccion.*(suma|resta|sumar|restar)|fracciones? (con )?(distinto|diferente) denominador/i, title: "Suma y resta de fracciones", channel: "Daniel Carreón", query: "Daniel Carreón suma y resta de fracciones" },
  { keywords: /(multiplic|divi[sd]).*fraccion|fraccion.*(multiplic|divi[sd])/i, title: "Multiplicación y división de fracciones", channel: "Matemáticas profe Alex", query: "Matemáticas profe Alex multiplicación y división de fracciones" },
  { keywords: /\b(mcm|mcd|m[ií]nimo com[uú]n|m[aá]ximo com[uú]n)\b/i, title: "MCM y MCD", channel: "JulioProfe", query: "JulioProfe mcm y mcd" },
  { keywords: /porcentaje|por ?ciento|%/i, title: "Porcentajes", channel: "Matemáticas profe Alex", query: "Matemáticas profe Alex porcentajes" },
  { keywords: /regla de tres|proporcionalidad|raz[oó]n(es)? y proporci/i, title: "Regla de tres", channel: "Daniel Carreón", query: "Daniel Carreón regla de tres simple" },
  { keywords: /jerarqu[ií]a|orden de (las )?operaciones/i, title: "Jerarquía de operaciones", channel: "Matemáticas profe Alex", query: "Matemáticas profe Alex jerarquía de operaciones" },
  { keywords: /regla de (los )?signos|ley de (los )?signos/i, title: "Regla de signos", channel: "JulioProfe", query: "JulioProfe ley de los signos" },
  { keywords: /t[eé]rminos semejantes|reducci[oó]n de t[eé]rminos/i, title: "Términos semejantes", channel: "Matemáticas profe Alex", query: "Matemáticas profe Alex términos semejantes" },
  { keywords: /sistemas? de ecuaciones|2x2|sustituci[oó]n|igualaci[oó]n/i, title: "Sistemas de ecuaciones 2x2", channel: "JulioProfe", query: "JulioProfe sistemas de ecuaciones 2x2" },
  { keywords: /cuadr[aá]tica|segundo grado|f[oó]rmula general/i, title: "Ecuaciones cuadráticas", channel: "JulioProfe", query: "JulioProfe ecuaciones cuadráticas" },
  { keywords: /ecuaci[oó]n|despej|primer grado/i, title: "Ecuaciones de primer grado", channel: "Daniel Carreón", query: "Daniel Carreón ecuaciones de primer grado" },
  { keywords: /factoriz/i, title: "Factorización", channel: "JulioProfe", query: "JulioProfe factorización" }
];

const VIDEO_REQUEST_RE =
  /\b(v[ií]deos?|videito|tutorial|material visual|youtube)\b|algo (visual|para ver)|lo pueda ver/i;

export function isVideoRequest(message: string): boolean {
  return VIDEO_REQUEST_RE.test(message);
}

/** Tema matemático del mensaje; si no hay uno claro, el del contexto activo. */
export function extractVideoTopic(message: string, ctx?: AcademicContext): string {
  const curated = CURATED_VIDEOS.find((v) => v.keywords.test(message));
  if (curated) return curated.title;
  const about = message.match(/\b(?:sobre|acerca de|de|del|para)\s+(?:la |el |las |los )?([^?.!,\n(]{3,60})/i);
  const phrase = about?.[1]
    ?.replace(/\b(este|esto|ese|eso|tema|ejercicio|favor|apoyo|mandame|m[aá]ndame)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (phrase && phrase.length >= 3 && !isVideoRequest(phrase)) return phrase;
  if (ctx?.activeExercise) {
    const fromExercise = CURATED_VIDEOS.find((v) => v.keywords.test(ctx.activeExercise as string));
    if (fromExercise) return fromExercise.title;
  }
  if (ctx?.activeTopic) return TOPIC_NAMES[ctx.activeTopic];
  if (ctx?.weakTopics?.length) return TOPIC_NAMES[ctx.weakTopics[0].topic];
  return "aritmética y álgebra básica";
}

/**
 * Video en español más visto sobre un tema. Prioridad:
 * 1) YouTube Data API (si hay YOUTUBE_API_KEY), 2) mapa curado, 3) búsqueda en YouTube ordenada por vistas.
 */
export async function findTopSpanishMathVideo(topic: string): Promise<TopVideo> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (apiKey) {
    try {
      const params = new URLSearchParams({
        part: "snippet",
        type: "video",
        order: "viewCount",
        relevanceLanguage: "es",
        maxResults: "1",
        q: `${topic} matematicas secundaria español`,
        key: apiKey
      });
      const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, {
        signal: AbortSignal.timeout(5000)
      });
      if (response.ok) {
        const data = (await response.json()) as {
          items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string } }>;
        };
        const item = data.items?.[0];
        const videoId = item?.id?.videoId;
        if (videoId && /^[\w-]{11}$/.test(videoId)) {
          return {
            title: item?.snippet?.title?.trim() || topic,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            source: "youtube-api"
          };
        }
      } else {
        console.warn("[Video] YouTube API HTTP", response.status);
      }
    } catch (error) {
      console.warn("[Video] YouTube API falló, uso respaldo:", error);
    }
  }

  const curated = CURATED_VIDEOS.find((v) => v.keywords.test(topic) || v.title.toLowerCase() === topic.toLowerCase());
  if (curated) {
    return { title: `${curated.title} (${curated.channel})`, url: ytSearchUrl(curated.query), source: "curated" };
  }

  return {
    title: `Videos de ${topic}`,
    url: ytSearchUrl(`${topic} matematicas explicacion en español`),
    source: "search"
  };
}

/** Respuesta breve: qué observar, enlace exacto y regreso al chat. El enlace nunca pasa por el LLM. */
export async function buildVideoReply(topic: string): Promise<string> {
  const video = await findTopSpanishMathVideo(topic);
  return [
    `🎥 Te recomiendo un video en español sobre **${topic}**: ${video.title}.`,
    "Fíjate en cómo se plantea el primer paso y por qué se hace; pausa y copia un ejemplo en tu cuaderno.",
    video.url,
    "Cuando lo veas, regresa aquí y resolvemos un ejercicio juntos. ¿Te late?"
  ].join("\n");
}
