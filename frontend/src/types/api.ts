export interface DetectedMistake {
  questionId: string;
  prompt: string;
  studentAnswer: string;
  errorPattern: string;
}

export interface DiagnosticRequest {
  studentId: string;
  answers: { questionId: string; answer: string }[];
}

export interface DiagnosticResponse {
  studentId: string;
  scoresByTopic: Record<string, number>;
  weakestTopic: string;
  detectedMistakes: DetectedMistake[];
}

export interface TutorHintRequest {
  questionId: string;
  questionPrompt: string;
  studentAnswer: string;
  errorPattern?: string;
  hintLevel: 1 | 2 | 3;
}

export interface TutorHintResponse {
  hintLevel: 1 | 2 | 3;
  message: string;
  source: 'ai' | 'fallback';
}

export interface ReadingSubmitRequest {
  studentId: string;
  textId: string;
  selectedOption: string;
  evidenceSentenceIndex: number;
}

export interface TeacherSummaryResponse {
  totalStudents: number;
  averageScore: number;
  topicFailureRates: { topic: string; failurePercentage: number }[];
  studentsAtRisk: { id: string; name: string; weakestTopic: string; score: number }[];
  students: {
    id: string;
    name: string;
    group: string;
    averageScore: number;
    scoresByTopic: Record<string, number>;
    weakestTopic: string;
    completedAt: string | null;
  }[];
}

/** Chat libre del tutor (POST /api/chat). El contexto es académico y anónimo: sin nombre, foto ni datos personales. */
export type ChatTopic = 'suma' | 'resta' | 'multiplicacion' | 'fracciones';
export type ChatSection = 'inicio' | 'diagnostico' | 'practica' | 'progreso' | 'lectura';

export interface ChatTurn {
  role: 'user' | 'tutor';
  text: string;
}

export interface AcademicContext {
  section?: ChatSection;
  /** Temas con menor puntaje del diagnóstico, de menor a mayor. */
  weakTopics?: { topic: ChatTopic; percentage: number }[];
  /** Tema activo en Práctica. */
  activeTopic?: ChatTopic;
  /** Enunciado del ejercicio activo en Práctica. */
  activeExercise?: string;
}

export interface ChatRequest {
  message: string;
  role: 'student' | 'teacher';
  language?: 'es' | 'en' | 'pt';
  history?: ChatTurn[];
  academicContext?: AcademicContext;
  /** Texto libre (solo burbuja docente). */
  context?: string;
}

export interface ChatResponse {
  reply: string;
  blocked: boolean;
  source?: 'gemini' | 'local-fallback';
}
