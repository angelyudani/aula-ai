// Respaldo local del tutor socrático de matemáticas básicas.
// Se usa cuando no hay GEMINI_API_KEY o cuando el LLM falla / tarda durante la demo.
// Regla: nunca entrega la respuesta final; explica un paso y termina con una pregunta guía.

export type MathTopic = "suma" | "resta" | "multiplicacion" | "fracciones";

interface TopicReply {
  id: string;
  keywords: RegExp;
  reply: string;
}

const REPLIES: TopicReply[] = [
  {
    id: "cuadratica",
    keywords: /cuadr[aá]tic|segundo grado|f[oó]rmula general|x\^2|x²|factoriz|producto(s)? notable/i,
    reply: [
      "📘 **Ecuaciones cuadráticas (ax² + bx + c = 0)**",
      "1. Pasa todo a un lado para que quede igualada a 0.",
      "2. Factorización: busca dos números que multiplicados den c y sumados den b; escribe (x + p)(x + q) = 0 e iguala cada factor a 0.",
      "3. Fórmula general: x = (−b ± raíz(b² − 4ac)) / 2a.",
      "❓ Ahora tú: en x² + 5x + 6 = 0, ¿qué dos números multiplican 6 y suman 5?"
    ].join("\n")
  },
  {
    id: "sistemas",
    keywords: /sistema(s)? de ecuaciones|2\s*x\s*2|sustituci[oó]n|igualaci[oó]n|dos ecuaciones|dos inc[oó]gnitas/i,
    reply: [
      "📘 **Sistemas de ecuaciones 2x2**",
      "1. Elige un método: sustitución, igualación o suma y resta.",
      "2. Sustitución: despeja una letra en una ecuación y reemplázala en la otra.",
      "3. Con la primera incógnita ya encontrada, sustitúyela para hallar la segunda y comprueba en ambas ecuaciones.",
      "❓ Ahora tú: en x + y = 5, ¿cómo despejarías y?"
    ].join("\n")
  },
  {
    id: "mcm-mcd",
    keywords: /\bmcm\b|\bmcd\b|m[ií]nimo com[uú]n|m[aá]ximo com[uú]n|factores primos|descomposici[oó]n|n[uú]meros primos|divisores/i,
    reply: [
      "📘 **Factores primos, mcm y MCD**",
      "1. Descompón cada número en factores primos (12 = 2 × 2 × 3).",
      "2. MCD: multiplica los factores comunes con su menor exponente.",
      "3. mcm: multiplica todos los factores, comunes y no comunes, con su mayor exponente.",
      "❓ Ahora tú: ¿cómo descompones 18 en factores primos?"
    ].join("\n")
  },
  {
    id: "proporcion",
    keywords: /regla de tres|proporci[oó]n|raz[oó]n|directamente proporcional|inversamente/i,
    reply: [
      "📘 **Regla de tres y proporciones**",
      "1. Ordena los datos en dos columnas que se correspondan.",
      "2. Plantea a/b = c/x.",
      "3. Multiplica en cruz y despeja x.",
      "Ejemplo: si 3 cuadernos cuestan 45, ¿cuánto cuestan 5? → 3/45 = 5/x.",
      "❓ Ahora tú: en ese ejemplo, ¿cómo despejas x después de multiplicar en cruz?"
    ].join("\n")
  },
  {
    id: "exponentes",
    keywords: /exponente|potencia|ra[ií]z|ra[ií]ces|cuadrado de|elevad/i,
    reply: [
      "📘 **Potencias, raíces y leyes de exponentes**",
      "1. Mismo base al multiplicar: se suman exponentes (x^2 · x^3 = x^5).",
      "2. Misma base al dividir: se restan (x^5 / x^2 = x^3).",
      "3. Potencia de una potencia: se multiplican (x^2)^3 = x^6. Todo número elevado a 0 es 1.",
      "❓ Ahora tú: ¿cuánto vale x^4 · x^2?"
    ].join("\n")
  },
  {
    id: "jerarquia",
    keywords: /jerarqu|orden de (las )?operaciones|pemdas|parentesis|paréntesis|bodmas/i,
    reply: [
      "📘 **Jerarquía de operaciones**",
      "1. Primero resuelve lo que está dentro de paréntesis.",
      "2. Después potencias y raíces.",
      "3. Luego multiplicaciones y divisiones, de izquierda a derecha.",
      "4. Al final sumas y restas, también de izquierda a derecha.",
      "Ejemplo: en 2 + 3 × 4, la multiplicación va antes: 3 × 4 = 12, y luego 2 + 12 = 14.",
      "❓ Ahora tú: en 5 + 2 × 6, ¿qué operación haces primero y por qué?"
    ].join("\n")
  },
  {
    id: "porcentaje",
    keywords: /porcent|por ciento|%|descuento|propina/i,
    reply: [
      "📘 **Porcentajes**",
      "Un porcentaje es una fracción de 100: 25% significa 25/100, es decir, 1/4.",
      "1. Convierte el porcentaje a fracción o decimal (25% → 0.25).",
      "2. Multiplica ese decimal por la cantidad total.",
      "Ejemplo: 10% de 80 → 0.10 × 80 = 8.",
      "❓ Ahora tú: ¿con qué fracción sencilla relacionas el 50%?"
    ].join("\n")
  },
  {
    id: "ecuacion",
    keywords: /ecuaci|despej|inc[oó]gnita|resolver para|\bx\b|variable/i,
    reply: [
      "📘 **Ecuaciones lineales de primer grado**",
      "La idea es dejar la incógnita sola, haciendo la misma operación en ambos lados para mantener el equilibrio.",
      "1. Identifica qué número está sumando o restando junto a la x y quítalo con la operación contraria.",
      "2. Después elimina el número que multiplica a la x dividiendo ambos lados.",
      "3. Comprueba sustituyendo el resultado en la ecuación original.",
      "Ejemplo: x + 4 = 9 → restamos 4 de ambos lados → x = 5.",
      "❓ Ahora tú: si tu ecuación es x + 7 = 12, ¿qué operación contraria harías primero?"
    ].join("\n")
  },
  {
    id: "terminos-semejantes",
    keywords: /t[eé]rminos? semejantes|simplific|reducir t[eé]rminos|agrupar t[eé]rminos/i,
    reply: [
      "📘 **Términos semejantes**",
      "Son los que tienen la misma letra con el mismo exponente: 3x y 5x son semejantes; 3x y 5 no.",
      "1. Subraya los términos que comparten la misma letra.",
      "2. Suma o resta solo sus coeficientes (los números que acompañan a la letra).",
      "Ejemplo: 2x + 3x = 5x.",
      "❓ Ahora tú: en 4x + 2 + 3x, ¿cuáles dos términos son semejantes?"
    ].join("\n")
  },
  {
    id: "signos",
    keywords: /signos?|negativ|positiv|menos por menos|n[uú]meros enteros/i,
    reply: [
      "📘 **Regla de signos**",
      "1. Al multiplicar o dividir: signos iguales dan positivo, signos distintos dan negativo.",
      "2. Al sumar: signos iguales se suman y se conserva el signo; signos distintos se restan y gana el signo del número mayor.",
      "Ejemplo: (−3) × (−2) = 6, pero (−3) × 2 = −6.",
      "❓ Ahora tú: ¿qué signo tendrá el resultado de (−4) × (−5)? ¿Por qué?"
    ].join("\n")
  },
  {
    id: "decimales",
    keywords: /decimal|punto decimal|d[eé]cimas|cent[eé]simas/i,
    reply: [
      "📘 **Decimales**",
      "1. Alinea los puntos decimales uno debajo del otro al sumar o restar.",
      "2. Rellena con ceros para igualar las cifras (2.5 → 2.50).",
      "3. Opera como si fueran enteros y baja el punto en la misma posición.",
      "Ejemplo: 2.50 + 1.25 = 3.75.",
      "❓ Ahora tú: ¿cómo alinearías 3.4 y 0.75 antes de sumarlos?"
    ].join("\n")
  },
  {
    id: "fracciones",
    keywords: /fracc|denominador|numerador|quebrado|\d+\s*\/\s*\d+/i,
    reply: [
      "📘 **Fracciones con distinto denominador**",
      "No se pueden sumar partes de distinto tamaño; primero hay que igualarlas.",
      "1. Busca un denominador común (un múltiplo de ambos denominadores).",
      "2. Convierte cada fracción a su equivalente multiplicando arriba y abajo por el mismo número.",
      "3. Suma o resta solo los numeradores y conserva el denominador.",
      "Ejemplo: 1/2 + 1/4 → 2/4 + 1/4 = 3/4.",
      "❓ Ahora tú: ¿qué número es múltiplo de los dos denominadores de tu ejercicio?"
    ].join("\n")
  },
  {
    id: "multiplicacion",
    keywords: /multiplic|tablas?|producto|×/i,
    reply: [
      "📘 **Multiplicación**",
      "Si un producto grande te cuesta, descomponlo en partes fáciles (propiedad distributiva).",
      "Ejemplo: 7 × 8 = (5 × 8) + (2 × 8) = 40 + 16 = 56.",
      "❓ Ahora tú: ¿cómo podrías separar el 6 de 6 × 7 en dos números que te resulten fáciles?"
    ].join("\n")
  },
  {
    id: "resta",
    keywords: /rest(a|ar)\b|sustra|quitar|prestar|desagrup/i,
    reply: [
      "📘 **Resta con desagrupación**",
      "1. Resta de derecha a izquierda, columna por columna.",
      "2. Si la cifra de arriba es menor que la de abajo, pide 1 a la columna de la izquierda (vale 10 en la actual).",
      "Ejemplo: 52 − 18 → en las unidades, 2 < 8, así que 2 pasa a 12 (12 − 8 = 4) y las decenas quedan 4 − 1 = 3 → 34.",
      "❓ Ahora tú: en tu resta, ¿en qué columna la cifra de arriba es menor que la de abajo?"
    ].join("\n")
  },
  {
    id: "suma",
    keywords: /\bsum(a|ar|as)\b|adici|reagrup|llevar|acarre/i,
    reply: [
      "📘 **Suma con reagrupación**",
      "1. Alinea unidades, decenas y centenas.",
      "2. Suma de derecha a izquierda; si una columna llega a 10 o más, escribe la unidad y lleva la decena a la siguiente.",
      "Ejemplo: 48 + 35 → 8 + 5 = 13 (escribo 3, llevo 1); 4 + 3 + 1 = 8 → 83.",
      "❓ Ahora tú: en tu suma, ¿qué columna se pasa de 9 y necesita reagrupar?"
    ].join("\n")
  }
];

const SOLVE_FOR_ME =
  /resu[eé]lve(me)?|dame (la )?respuesta|cu[aá]l es el resultado|hazme (la|el)|d[ií]melo|solo (el )?resultado/i;

const STUDY_INTENT = /\d|ayuda|no entiendo|expl[ií]ca|pista|paso|ejercicio|problema|c[oó]mo/i;

const SOLVE_NOTICE =
  "🧭 Para que de verdad lo aprendas, no te voy a dar el resultado de golpe; lo armamos juntos en pasos cortos.";

export const OFF_TOPIC_REPLY = [
  "😊 Soy tu tutor de **matemáticas básicas** (aritmética y álgebra), así que ahí sí puedo ayudarte de verdad.",
  "Podemos practicar, por ejemplo:",
  "• Fracciones con distinto denominador",
  "• Porcentajes",
  "• Jerarquía de operaciones",
  "• Despejar una ecuación de primer grado",
  "❓ ¿Cuál te gustaría ver primero?"
].join("\n");

/** Pasos personalizados con los números del propio alumno, sin resolver nada. */
function personalizedGuide(message: string): string | null {
  const fraction = message.match(/(\d+)\s*\/\s*(\d+)\s*[+\-−]\s*(\d+)\s*\/\s*(\d+)/);
  if (fraction) {
    const d1 = fraction[2];
    const d2 = fraction[4];
    return [
      `🔎 Veo que tu ejercicio tiene denominadores ${d1} y ${d2}.`,
      "1. Piensa en un número que sea múltiplo de los dos.",
      "2. Convierte cada fracción para que ese número quede abajo.",
      "3. Opera solo los numeradores.",
      `❓ ¿Qué número es múltiplo de ${d1} y de ${d2}? Cuéntame cuál elegiste y lo revisamos.`
    ].join("\n");
  }

  // Solo ecuaciones lineales: si hay x^2 / x² / y no es lineal y lo atiende la guía de cuadráticas.
  const isLinear = !/\^|²|x\s*2\b|\by\b/i.test(message);
  const equation = isLinear ? message.match(/(?<![\w^])\d*\s*x\s*(?:[+\-−]\s*\d+)?\s*=\s*-?\d+/i) : null;
  if (equation) {
    const eq = equation[0].replace(/\s+/g, " ").trim();
    return [
      `🔎 Trabajemos con **${eq}**.`,
      "1. Fíjate en el número que está sumando o restando junto a la x (si lo hay).",
      "2. Quítalo haciendo la operación contraria en ambos lados.",
      "3. Si la x queda multiplicada por un número, divide ambos lados entre él.",
      "❓ ¿Qué operación contraria harías primero? Escribe tu paso y lo revisamos."
    ].join("\n");
  }

  const percent = message.match(/(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)/i);
  if (percent) {
    return [
      `🔎 Quieres calcular el ${percent[1]}% de ${percent[2]}.`,
      `1. Convierte ${percent[1]}% a decimal (divídelo entre 100).`,
      `2. Multiplica ese decimal por ${percent[2]}.`,
      "❓ ¿Qué decimal obtienes en el paso 1?"
    ].join("\n");
  }

  return null;
}

export function buildMathFallbackReply(message: string, activeTopic?: MathTopic): string {
  const prefix = SOLVE_FOR_ME.test(message) ? `${SOLVE_NOTICE}\n\n` : "";

  const personalized = personalizedGuide(message);
  if (personalized) return prefix + personalized;

  const matched = REPLIES.find((item) => item.keywords.test(message));
  if (matched) return prefix + matched.reply;

  if (activeTopic && STUDY_INTENT.test(message)) {
    const byTopic = REPLIES.find((item) => item.id === activeTopic);
    if (byTopic) {
      return `${prefix}Como estás practicando ese tema, te dejo una guía:\n\n${byTopic.reply}`;
    }
  }

  return prefix + OFF_TOPIC_REPLY;
}
