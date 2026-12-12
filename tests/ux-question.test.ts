// @ts-nocheck
/* Front UX: the one question the understand step may ask is a card in the Lab: 2 to 4 tappable answers plus free text. An answer goes
   back as the creator's change to the vision (or their next chat message), so the brief is read again before the land is planned. With no
   answer in 20 s the card gives way to the best guess and says so. Fails on the code before it: the question was only a line in the job log. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { answerText, bestGuess, msLeft, openQuestion, QUESTION_MS, timeoutLine } from "@/lib/creation/question";
import { QuestionCard } from "@/components/lab/QuestionCard";
import { jobView } from "@/lib/creation/director";

const Q = { text: "Is it a racing game or an adventure?", choices: ["A kart race", "An adventure", "Both"], at: "2026-11-30T06:00:00Z" };

describe("front UX: the question card", () => {
  it("keeps 2 to 4 choices, sends the question with the answer, and falls back to the best guess after 20 s", () => {
    expect(openQuestion(Q)?.choices).toEqual(Q.choices);
    expect(openQuestion({ ...Q, choices: ["a", "b", "c", "d", "e", " "] })?.choices).toEqual(["a", "b", "c", "d"]);
    expect(openQuestion({ ...Q, answered: "A kart race" })).toBe(null); expect(openQuestion({ ...Q, timedOut: true })).toBe(null); expect(openQuestion(null)).toBe(null);
    expect(answerText(Q, "  A kart race ")).toBe('Answer to "Is it a racing game or an adventure?": A kart race'); expect(answerText(Q, "   ")).toBe("");
    expect(QUESTION_MS).toBe(20000); expect(msLeft(1000, 1000 + 5000)).toBe(15000); expect(msLeft(0, 25000)).toBe(0);
    expect(bestGuess(Q)).toBe("A kart race"); expect(timeoutLine(Q)).toMatch(/best guess: A kart race/); expect(timeoutLine({ choices: [] })).toMatch(/best guess\.$/);
  });

  it("renders the question, every choice as a button, a free text box and the countdown", () => {
    const html = renderToStaticMarkup(React.createElement(QuestionCard, { q: Q, onAnswer: () => {} }));
    expect(html).toContain(Q.text); for (const c of Q.choices) expect(html).toContain(`>${c}</button>`);
    expect(html).toMatch(/<input[^>]+placeholder="Or say it in your own words"/); expect(html).toMatch(/best guess in 20 s/);
    expect(renderToStaticMarkup(React.createElement(QuestionCard, { q: { ...Q, answered: "x" }, onAnswer: () => {} }))).toBe("");
  });

  it("the job carries the question to the Lab, and the vision and the chat show the card", () => {
    const j = { id: "j1", message: "a game", intent: { mode: "world" }, state: "awaiting-approval", quote: {}, charged: 0, spentUsd: 0, versions: [], steps: [], log: [], question: Q };
    expect(jobView(j).question).toEqual(Q); expect(jobView({ ...j, question: undefined }).question).toBe(null);
    const route = fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8"); expect(route).toMatch(/j\.question = \{ text: u\.brief\.question\.text/);
    const dir = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(dir).toMatch(/if \(ask && ub\?\.brief\.question\) j\.question =/);
    const vis = fs.readFileSync("src/components/lab/Vision.tsx", "utf8"); expect(vis).toMatch(/<QuestionCard q=\{question\} onAnswer=\{onChange\} \/>/);
    const cr = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(cr).toMatch(/<VisionReveal key=\{vj\.id\} question=\{vj\.question\}/);
    const hud = fs.readFileSync("src/components/lab/WorldHud.tsx", "utf8"); expect(hud).toMatch(/j\.question && !j\.vision && j\.id === jobs\[0\]\?\.id && <div className="mt-2"><QuestionCard/);
  });
});
