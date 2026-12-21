// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App.tsx";
import { db } from "./data/db.ts";
import {
  finishSession,
  listTexts,
  saveAnswers,
  saveText,
  startSession,
} from "./data/repositories.ts";
import type { AnswerVerdict } from "./engine";
import { I18nProvider } from "./i18n/useI18n.tsx";
import { translations } from "./i18n/translations.ts";
import { addProfile } from "./lib/profiles.ts";
import { markUnlocked } from "./settings/pin.ts";

const t = translations.en;
const WAIT = { timeout: 15_000 };

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider>
        <App />
      </I18nProvider>
    </MemoryRouter>,
  );
}

async function story(title: string, body = `${title} went for a long walk. It rained all day.`) {
  return (await saveText({ title, body, lang: "en" }))?.id ?? "";
}

async function round(textId: string, verdicts: AnswerVerdict[], readingMs = 30_000) {
  const session = await startSession({
    textId,
    cacheKey: "c",
    level: "developing",
    readingMs,
    wordCount: 50,
    charCount: 250,
    speedCounts: readingMs < 600_000,
  });
  const id = session?.id ?? "";
  await saveAnswers(
    verdicts.map((verdict, index) => ({
      sessionId: id,
      questionId: `q${index}`,
      question: {
        id: `q${index}`,
        type: "literal",
        tier: "easy",
        sentenceIndex: 0,
        prompt: `Prompt ${index}`,
        canonicalAnswer: "walk",
        acceptableAnswers: ["walk"],
        gradingMode: "exact-ish",
        rationale: "",
      },
      given: "run",
      verdict,
      judgedBy: "local",
      ms: 5_000,
      usedHint: false,
    })),
  );
  await finishSession(id, { points: 0, goalReached: false, goalTarget: 5, playerLevel: 1 });
  return id;
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("App", () => {
  it("asks where a text comes from before showing an empty box", async () => {
    open("/add");
    await screen.findByText(t.addHow, {}, WAIT);
    expect(screen.queryByLabelText(t.pasteText)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: new RegExp(t.pasteText) }));
    await userEvent.type(screen.getByLabelText(t.textTitle), "Rain");
    await userEvent.type(screen.getByLabelText(t.pasteText), "It rained all day.");
    await userEvent.click(screen.getByRole("button", { name: t.save }));
    expect(await screen.findByText(t.ready, {}, WAIT)).toBeInTheDocument();
    expect((await listTexts())[0]?.title).toBe("Rain");
  });

  it("reads without a clock on screen, and hides the text during a pause", async () => {
    open(`/read/${await story("Fox")}`);
    await userEvent.click(await screen.findByRole("button", { name: t.startReading }, WAIT));
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.getByText(/long walk/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t.pauseReading }));
    expect(screen.queryByText(/long walk/)).toBeNull();
    expect(screen.queryByRole("button", { name: t.iHaveRead })).toBeNull();
  });

  /** The clock stops under the question, and only starts again if it had been running. */
  it("pauses for the leave question and carries on after it", async () => {
    open(`/read/${await story("Fox")}`);
    await userEvent.click(await screen.findByRole("button", { name: t.startReading }, WAIT));
    await userEvent.click(screen.getByRole("button", { name: t.leave }));
    expect(screen.queryByText(/long walk/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: t.leaveStay }));
    expect(screen.getByText(/long walk/)).toBeInTheDocument();
  });

  it("changes the text size from the reading menu", async () => {
    open(`/read/${await story("Fox")}`);
    await userEvent.click(await screen.findByRole("button", { name: t.startReading }, WAIT));
    const before = screen.getByText(/long walk/).style.fontSize;
    await userEvent.click(screen.getByRole("button", { name: t.readerMenu }));
    await userEvent.click(screen.getByRole("button", { name: `${t.textSize}: ${t.larger}` }));
    expect(screen.getByText(/long walk/).style.fontSize).not.toBe(before);
  });

  it("keeps verdicts away from the child and offers the next text", async () => {
    const fox = await story("Fox");
    await story("Crane");
    const id = await round(fox, ["unsure"]);
    open(`/result/${id}`);

    expect(await screen.findByRole("link", { name: /Crane/ }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.markCorrect })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: t.checkForGrownUps }));
    expect(screen.getByText(/This part is for grown-ups/)).toBeInTheDocument();
  });

  it("lets a grown-up settle an answer, and pays for it", async () => {
    markUnlocked();
    const id = await round(await story("Fox"), ["unsure"]);
    open(`/result/${id}`);
    await userEvent.click(await screen.findByRole("button", { name: t.checkForGrownUps }, WAIT));
    await userEvent.click(screen.getByRole("button", { name: t.markCorrect }));
    expect(await screen.findByText(new RegExp(t.goalReached))).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("does not call a very slow reading fast", async () => {
    open(`/result/${await round(await story("Fox"), ["correct"], 700_000)}`);
    expect(await screen.findByText(t.readTooSlow, {}, WAIT)).toBeInTheDocument();
  });

  it("shows no percentage while nothing has been judged", async () => {
    const id = await round(await story("Fox"), ["unsure"]);
    open("/progress");
    const row = await screen.findByRole("link", { name: /Fox/ }, WAIT);
    expect(within(row).getByText("—")).toBeInTheDocument();
    expect(row).not.toHaveTextContent("0%");
    expect(screen.getByRole("link", { name: /waiting for you/ })).toHaveAttribute(
      "href",
      `/result/${id}`,
    );
  });

  it("starts a second child from nothing, and keeps the first one's streak", async () => {
    addProfile();
    await round(await story("Fox"), ["correct"]);
    open("/");
    expect(await screen.findByText("1 day in a row", {}, WAIT)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Child 1/ }));
    await userEvent.click(screen.getByRole("button", { name: /Child 2/ }));
    expect(await screen.findByText(t.neverRead, {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText("1 day in a row")).toBeNull();
  });

  it("deletes a text only after asking", async () => {
    markUnlocked();
    open(`/edit/${await story("Fox")}`);
    await userEvent.click(await screen.findByRole("button", { name: t.deleteTextTitle }, WAIT));
    expect(await listTexts()).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: t.deleteForever }));
    expect(await screen.findByText(t.noTextsYet, {}, WAIT)).toBeInTheDocument();
  });

  it("opens the settings with every parent control", async () => {
    markUnlocked();
    open("/settings");
    expect(await screen.findByRole("slider", { name: t.goalTitle }, WAIT)).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: t.maxQuestionsTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.backupSave })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.childAdd })).toBeInTheDocument();
  });

  it.each(["/read/x", "/quiz/x", "/result/x"])("says %s is gone", async (path) => {
    open(path);
    expect(await screen.findByText(t.notFound, {}, WAIT)).toBeInTheDocument();
  });
});
