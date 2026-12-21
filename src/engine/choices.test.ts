import { describe, expect, it } from "vitest";
import {
  choicesFor,
  generateFallbackQuestions,
  gradeLocally,
  ORDER_SEPARATOR,
  seededRng,
  shuffledItems,
  splitSentences,
  syllables,
} from "./index.ts";

const STORY = [
  "Маленький їжачок жив під старою яблунею у великому саду.",
  "Щоранку він виходив шукати смачні гриби та солодкі ягоди.",
  "Одного дня почалася сильна гроза над темним лісом.",
  "Він сховався під широким листком і тихенько заплакав.",
  "Раптом поруч приземлилася мудра сова з ліхтариком.",
  "Вона розповіла їжачку дорогу додому через густий ліс.",
  "Незабаром вони побачили стару яблуню з червоними яблуками.",
  "Відтоді друзі щовечора разом пили гарячий чай.",
].join(" ");

const sentences = splitSentences(STORY, "uk");
const questions = generateFallbackQuestions(sentences, {
  lang: "uk",
  level: "developing",
  count: 6,
  rng: seededRng(7),
});

describe("choicesFor", () => {
  it("offers the right answer exactly once, among wrong ones", () => {
    const blanks = questions.filter((question) => !question.items);
    expect(blanks.length).toBeGreaterThan(2);
    for (const question of blanks) {
      const options = choicesFor(question, questions, sentences, "uk");
      expect(options).toHaveLength(4);
      const right = options!.filter(
        (option) => gradeLocally(question, option, "uk").verdict === "correct",
      );
      expect(right).toEqual([question.canonicalAnswer]);
    }
  });

  it("keeps the options where they are between renders", () => {
    const question = questions[0]!;
    expect(choicesFor(question, questions, sentences, "uk")).toEqual(
      choicesFor(question, questions, sentences, "uk"),
    );
  });

  it("gives up rather than offer too few options", () => {
    const question = { ...questions[0]!, canonicalAnswer: "про справжню дружбу" };
    expect(choicesFor(question, [question], sentences, "uk")).toBeNull();
  });
});

describe("the ordering question", () => {
  const order = questions.at(-1)!;

  it("comes last and within the count that was asked for", () => {
    expect(order.items).toHaveLength(3);
    expect(questions.length).toBeLessThanOrEqual(6);
  });

  it("is never shown already in order", () => {
    expect(shuffledItems(order)).not.toEqual(order.items);
    expect(shuffledItems(order).toSorted()).toEqual(order.items!.toSorted());
  });

  it("is right in one order only", () => {
    expect(gradeLocally(order, order.items!.join(ORDER_SEPARATOR), "uk").verdict).toBe("correct");
    const wrong = shuffledItems(order).join(ORDER_SEPARATOR);
    expect(gradeLocally(order, wrong, "uk").verdict).toBe("incorrect");
  });
});

describe("syllables", () => {
  it("splits Ukrainian words", () => {
    expect(syllables("молоко", "uk")).toEqual(["мо", "ло", "ко"]);
    expect(syllables("ліхтарик", "uk")).toEqual(["лі", "хта", "рик"]);
    expect(syllables("яблуня", "uk")).toEqual(["я", "блу", "ня"]);
    expect(syllables("маленький", "uk")).toEqual(["ма", "лень", "кий"]);
  });

  it("splits Polish words, keeping digraphs and soft i together", () => {
    expect(syllables("ziemia", "pl")).toEqual(["zie", "mia"]);
    expect(syllables("dziewczynka", "pl")).toEqual(["dziew", "czyn", "ka"]);
    expect(syllables("kaczuszka", "pl")).toEqual(["ka", "czu", "szka"]);
  });

  it("leaves English and one-syllable words whole", () => {
    expect(syllables("beautiful", "en")).toEqual(["beautiful"]);
    expect(syllables("ліс", "uk")).toEqual(["ліс"]);
  });

  it("never loses a letter", () => {
    for (const word of ["приземлилася", "під'їзд", "Пригостив", "auto"]) {
      expect(syllables(word, "uk").join("")).toBe(word);
      expect(syllables(word, "pl").join("")).toBe(word);
    }
  });
});
