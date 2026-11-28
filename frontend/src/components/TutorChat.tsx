import React, { useEffect, useRef, useState } from "react";
import { sendChatMessage } from "../services/api";
import type { AcademicContext, ChatTurn } from "../types/api";
import { topicLabels, type StudentTopic } from "../types/student";
import type { GameDispatch } from "../services/gamification";

export interface TutorChatProps {
  /** Contexto académico anónimo de la sesión (sección, temas débiles, ejercicio activo). */
  academicContext: AcademicContext;
  /** Tema sobre el que se lanza el mini-reto (por defecto, el más bajo del diagnóstico). */
  challengeTopic?: StudentTopic;
  /** Si se entrega, responder un mini-reto otorga XP y medalla. */
  onGame?: GameDispatch;
}

const MINI_CHALLENGE_XP = 20;

interface ChatMessage {
  id: string;
  sender: "tutor" | "student";
  text: string;
  /** Mensajes de bienvenida/error: se muestran pero no se envían como historial. */
  local?: boolean;
  alert?: boolean;
}

const WELCOME =
  "¡Hola! Soy tu tutor de matemáticas básicas. Te explico aritmética y álgebra paso a paso y te hago preguntas para que descubras la respuesta tú mismo; no te resuelvo la tarea, te ayudo a entenderla.\n¿Con qué tema quieres empezar?";

const SUGGESTIONS = [
  "¿Cómo sumo fracciones con distinto denominador?",
  "¿Cómo calculo el 15% de 80?",
  "¿Qué operación se hace primero en 3 + 4 × 2?",
  "¿Cómo despejo x en 2x + 3 = 11?",
];

const MAX_INPUT = 500;
const MAX_HISTORY = 6; // últimos 3 turnos: controla el consumo de tokens

const URL_RE = /(https?:\/\/[^\s<>"]+)/g;

/** Enlaces https:// -> tarjeta clicable; **negritas** -> <strong>; el resto, texto plano (sin HTML inyectado). */
function renderInline(line: string, key: string) {
  return line.split(URL_RE).flatMap((chunk, i) => {
    if (/^https?:\/\//.test(chunk)) {
      const url = chunk.replace(/[.,;)]+$/, "");
      return [
        <a key={`${key}-u${i}`} className="chat-video-link" href={url} target="_blank" rel="noopener noreferrer">
          Ver video en YouTube ↗
        </a>,
      ];
    }
    return renderBold(chunk, `${key}-${i}`);
  });
}

function renderBold(line: string, key: string) {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={`${key}-${index}`}>{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={`${key}-${index}`}>{part}</React.Fragment>
    ),
  );
}

/** Respeta saltos de línea y destaca los pasos numerados (1. / 2) / - / •) con sangría. */
function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, index) => {
        const key = `l${index}`;
        if (!line.trim()) return <div key={key} style={{ height: "0.4rem" }} />;
        const step = line.match(/^\s*(\d+[.)]|[-•*])\s+(.*)$/);
        if (step) {
          return (
            <div key={key} style={{ display: "flex", gap: "0.4rem", margin: "0.15rem 0" }}>
              <span style={{ fontWeight: 700, color: "#9333ea", minWidth: "1.2rem" }}>{step[1]}</span>
              <span>{renderInline(step[2], key)}</span>
            </div>
          );
        }
        return (
          <div key={key} style={{ margin: "0.1rem 0" }}>
            {renderInline(line, key)}
          </div>
        );
      })}
    </>
  );
}

export const TutorChat: React.FC<TutorChatProps> = ({ academicContext, challengeTopic, onGame }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", sender: "tutor", text: WELCOME, local: true },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const logRef = useRef<HTMLDivElement | null>(null);
  // 'asked': el tutor ya lanzó un mini-reto y falta la respuesta del alumno.
  const [challenge, setChallenge] = useState<"idle" | "asked">("idle");
  const topicForChallenge: StudentTopic = challengeTopic ?? academicContext.weakTopics?.[0]?.topic ?? "fracciones";

  const conversationStarted = messages.some((msg) => msg.sender === "student");

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, loading]);

  const sendMessage = async (raw: string, isChallengeRequest = false) => {
    const text = raw.trim();
    if (!text || loading) return;

    const history: ChatTurn[] = messages
      .filter((msg) => !msg.local && !msg.alert)
      .slice(-MAX_HISTORY)
      .map((msg) => ({ role: msg.sender === "student" ? "user" : "tutor", text: msg.text }));

    const stamp = Date.now();
    setMessages((prev) => [...prev, { id: `u-${stamp}`, sender: "student", text }]);
    setInput("");
    setLoading(true);

    try {
      const data = await sendChatMessage({
        message: text,
        role: "student",
        language: "es",
        history,
        academicContext,
      });
      if (!data.blocked) {
        if (isChallengeRequest) setChallenge("asked");
        else if (challenge === "asked") {
          setChallenge("idle");
          onGame?.({ type: "bonus", xp: MINI_CHALLENGE_XP, label: "Mini-reto del Tutor IA", badge: "tutor-explorer" });
        }
      }
      setMessages((prev) => [
        // Un mensaje bloqueado por privacidad no debe viajar en el historial, o bloquearía las preguntas siguientes.
        ...(data.blocked ? prev.map((msg) => (msg.id === `u-${stamp}` ? { ...msg, local: true } : msg)) : prev),
        { id: `t-${stamp}`, sender: "tutor", text: data.reply, alert: data.blocked, local: data.blocked },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${stamp}`,
          sender: "tutor",
          local: true,
          alert: true,
          text: "No pude conectarme con el tutor en este momento. Puedes volver a intentarlo, o revisa el problema paso a paso: ¿qué datos te da y qué te pide encontrar?",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const requestVideo = () => {
    const topic = academicContext.activeTopic ?? academicContext.weakTopics?.[0]?.topic ?? "fracciones";
    const exercise = academicContext.activeExercise ? ` (ejercicio: ${academicContext.activeExercise})` : "";
    void sendMessage(`Mándame un video de apoyo sobre ${topicLabels[topic]}${exercise}`.slice(0, 280));
  };

  const launchChallenge = () =>
    void sendMessage(
      `Lánzame un mini-reto de ${topicLabels[topicForChallenge]}: un acertijo corto de 1 paso, sin darme la respuesta. Espero mi turno para contestar.`,
      true,
    );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  return (
    <article
      className="glass-panel"
      aria-label="Tutor de Matemáticas Básicas"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.85rem",
        padding: "1.15rem",
        borderRadius: "1rem",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
        <div>
          <span className="eyebrow muted-eyebrow" style={{ display: "block", marginBottom: "0.2rem" }}>
            TUTOR DE MATEMÁTICAS BÁSICAS
          </span>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Aritmética y Álgebra, paso a paso</h3>
          <p style={{ margin: "0.2rem 0 0", fontSize: "0.74rem", opacity: 0.75 }}>
            Te explico y refuerzo temas, sin hacerte la tarea.
          </p>
        </div>
        <span className="session-pill" style={{ fontSize: "0.72rem", padding: "0.25rem 0.6rem" }}>
          <span className="live-dot" /> IA Activa
        </span>
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversación con el tutor"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.6rem",
          height: "280px",
          overflowY: "auto",
          padding: "0.65rem",
          borderRadius: "0.75rem",
          background: "rgba(124, 58, 237, 0.08)",
          border: "1px solid rgba(168, 85, 247, 0.2)",
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              alignSelf: msg.sender === "student" ? "flex-end" : "flex-start",
              maxWidth: "92%",
              padding: "0.6rem 0.85rem",
              borderRadius: "0.75rem",
              fontSize: "0.84rem",
              lineHeight: 1.45,
              overflowWrap: "anywhere",
              background:
                msg.sender === "student"
                  ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                  : msg.alert
                    ? "rgba(239, 68, 68, 0.12)"
                    : "rgba(255, 255, 255, 0.06)",
              color: msg.sender === "student" ? "#ffffff" : "inherit",
              border:
                msg.sender === "tutor"
                  ? `1px solid ${msg.alert ? "rgba(239, 68, 68, 0.45)" : "rgba(168, 85, 247, 0.22)"}`
                  : "none",
            }}
          >
            {msg.sender === "student" ? msg.text : <FormattedText text={msg.text} />}
          </div>
        ))}
        {loading && (
          <div style={{ fontSize: "0.78rem", opacity: 0.8, padding: "0.3rem 0.5rem" }}>Pensando...</div>
        )}
      </div>

      <div className="mini-challenge-row">
        <button type="button" className="button button-secondary mini-challenge-btn" disabled={loading} onClick={requestVideo}>
          🎥 Video de apoyo sobre este tema
        </button>
      </div>

      {onGame && (
        <div className="mini-challenge-row">
          <button type="button" className="button button-secondary mini-challenge-btn" disabled={loading || challenge === "asked"} onClick={launchChallenge}>
            🎯 Lánzame un mini-reto
          </button>
          <small>{challenge === "asked" ? `¡Responde el reto y gana +${MINI_CHALLENGE_XP} XP!` : `Tema: ${topicLabels[topicForChallenge]} · +${MINI_CHALLENGE_XP} XP`}</small>
        </div>
      )}

      {!conversationStarted && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
          <span style={{ fontSize: "0.72rem", opacity: 0.7 }}>Ideas para empezar (opcional):</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="button button-quiet"
                disabled={loading}
                onClick={() => void sendMessage(suggestion)}
                style={{ padding: "0.35rem 0.6rem", fontSize: "0.72rem", textAlign: "left" }}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", gap: "0.45rem" }}>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={MAX_INPUT}
          placeholder="Escribe tu duda de aritmética o álgebra..."
          aria-label="Escribe tu pregunta de matemáticas"
          autoComplete="off"
          style={{
            flex: 1,
            minWidth: 0,
            padding: "0.55rem 0.75rem",
            borderRadius: "0.6rem",
            border: "1px solid rgba(168, 85, 247, 0.35)",
            background: "rgba(255, 255, 255, 0.05)",
            color: "inherit",
            fontSize: "0.84rem",
          }}
        />
        <button
          type="submit"
          className="button button-primary"
          disabled={loading || !input.trim()}
          aria-label="Enviar pregunta al tutor"
          style={{ padding: "0.5rem 0.9rem", fontSize: "0.8rem" }}
        >
          Enviar
        </button>
      </form>
    </article>
  );
};
