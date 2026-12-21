// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/data/db";
import {
  getSession,
  listAnswers,
  saveQuestionSet,
  saveText,
  startSession,
} from "@/data/repositories";
import type { Question } from "@/engine";
import { I18nProvider } from "@/i18n/useI18n";
import { translations } from "@/i18n/translations";
import { QuizScreen } from "./QuizScreen.tsx";

const t = translations.en;
const BODY =
  "The small fox left the den. She saw a crane near the stream. The crane caught a fish. " +
  "The fox wanted to be friends with the bird.";

function question(patch: Partial<Question>): Question {
  return {
    id: "q1",
    type: "literal",
    tier: "easy",
    sentenceIndex: 0,
    prompt: "Who left the den?",
    canonicalAnswer: "fox",
    acceptableAnswers: ["fox"],
    gradingMode: "exact-ish",
    rationale: "",
    ...patch,
  };
}

async function open(questions: Question[], answerMode: string) {
  localStorage.setItem("read_master_settings", JSON.stringify({ answerMode }));
  const text = await saveText({ body: BODY, title: "Fox", lang: "en" });
  await saveQuestionSet({
    cacheKey: "c1",
    textId: text?.id ?? "",
    level: "developing",
    questions,
    producedBy: "test",
    approved: true,
  });
  const session = await startSession({
    textId: text?.id ?? "",
    cacheKey: "c1",
    level: "developing",
    readingMs: 30_000,
    wordCount: 28,
    charCount: 130,
    speedCounts: true,
  });
  show(session?.id ?? "");
  return session?.id ?? "";
}

function show(sessionId: string) {
  render(
    <MemoryRouter initialEntries={[`/quiz/${sessionId}`]}>
      <I18nProvider>
        <Routes>
          <Route path="/quiz/:sessionId" element={<QuizScreen />} />
          <Route path="/result/:sessionId" element={<p>the result</p>} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("QuizScreen", () => {
  it("shows the answer and its sentence after a wrong one, and waits", async () => {
    const id = await open([question({})], "type");
    const field = await screen.findByLabelText(t.yourAnswer);
    expect(screen.getByRole("button", { name: t.checkAnswer })).toBeDisabled();

    await userEvent.type(field, "elephant{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("fox");
    expect(screen.getByRole("alert")).toHaveTextContent("The small fox left the den.");

    const next = screen.getByRole("button", { name: t.next });
    expect(next).toHaveFocus();
    await userEvent.click(next);
    expect(await screen.findByText("the result")).toBeInTheDocument();

    const [answer] = await listAnswers(id);
    expect(answer).toMatchObject({
      verdict: "incorrect",
      sentence: "The small fox left the den.",
    });
    expect(await getSession(id)).toMatchObject({ points: 0, goalReached: false });
  });

  it("can be answered by tapping", async () => {
    const id = await open([question({})], "choice");
    await userEvent.click(await screen.findByRole("button", { name: "fox" }));
    expect(screen.getByRole("status")).toHaveTextContent(t.answerRight);
    expect(await screen.findByText("the result", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(await getSession(id)).toMatchObject({ goalReached: true });
  });

  it("takes an order of events by tapping them in turn", async () => {
    const items = ["The fox left the den", "She saw a crane", "The crane caught a fish"];
    await open(
      [
        question({
          type: "sequence",
          prompt: "In what order?",
          items,
          canonicalAnswer: items.join(" → "),
          acceptableAnswers: [items.join(" → ")],
        }),
      ],
      "type",
    );
    const check = await screen.findByRole("button", { name: t.checkAnswer });
    expect(check).toBeDisabled();
    for (const item of items) {
      await userEvent.click(screen.getByRole("button", { name: new RegExp(item) }));
    }
    await userEvent.click(check);
    expect(screen.getByRole("status")).toHaveTextContent(t.answerRight);
  });

  it("accepts not knowing", async () => {
    await open([question({})], "type");
    await userEvent.click(await screen.findByRole("button", { name: t.dontKnow }));
    expect(await screen.findByRole("alert")).toHaveTextContent("fox");
  });

  it("says so when the round is gone, instead of a blank page", async () => {
    show("nothing");
    expect(await screen.findByText(t.notFound)).toBeInTheDocument();
  });
});
