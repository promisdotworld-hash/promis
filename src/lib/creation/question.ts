/* front UX: the one question the understand step may ask (src/lib/creation/understand.ts), shown as a card in the Lab.
   An answer goes back as the creator's change to the vision (or as their next chat message), so the brief is read again with it
   before the land is planned. With no answer in QUESTION_MS the vision already made on the best guess stands, and the card says so. */
export const QUESTION_MS = 20000;
export interface CardQuestion { text: string; choices: string[]; at?: string; answered?: string; timedOut?: boolean }
/** The question still waiting for an answer, or null. */
export function openQuestion(q: CardQuestion | null | undefined): CardQuestion | null {
  if (!q || !q.text?.trim() || q.answered || q.timedOut) return null; return { ...q, choices: (q.choices ?? []).map((c) => String(c).trim()).filter(Boolean).slice(0, 4) };
}
/** What is sent when the creator answers: the question and the answer, so the understand step reads both. */
export function answerText(q: Pick<CardQuestion, "text">, answer: string): string {
  const a = answer.replace(/\s+/g, " ").trim().slice(0, 240); return a ? `Answer to "${q.text.replace(/\s+/g, " ").trim().slice(0, 160)}": ${a}` : "";
}
/** The guess the vision was made on when nobody answers: the first choice, or the vision as it stands. */
export const bestGuess = (q: Pick<CardQuestion, "choices">) => q.choices?.[0]?.trim() || null;
/** Milliseconds left before the card gives way to the best guess. */
export const msLeft = (startedAt: number, now: number, ms = QUESTION_MS) => Math.max(0, ms - (now - startedAt));
/** The line shown when the time ran out. */
export const timeoutLine = (q: Pick<CardQuestion, "choices">) => { const g = bestGuess(q); return g ? `No answer, so I went with my best guess: ${g}.` : "No answer, so I went with my best guess."; };
