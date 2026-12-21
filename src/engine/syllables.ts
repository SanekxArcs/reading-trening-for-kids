import type { TextLang } from "./types.ts";

const VOWELS: Record<"uk" | "pl", string> = {
  uk: "аеєиіїоуюя",
  pl: "aąeęioóuy",
};

/** Letter pairs that make one sound and must stay together. */
const PAIRS: Record<"uk" | "pl", readonly string[]> = {
  uk: ["дж", "дз"],
  pl: ["ch", "cz", "sz", "rz", "dz", "dż", "dź"],
};

/** Sounds that close a syllable when another consonant follows. */
const SONORANTS: Record<"uk" | "pl", string> = {
  uk: "вйлмнр",
  pl: "jlłmnńrw",
};

/** Letters that belong to the consonant before them. */
const TAIL = "ь'’ʼ";

/**
 * A word cut into the pieces a child sounds out.
 *
 * Only for Ukrainian and Polish, where a syllable is a vowel and the rule is
 * short enough to be right. English spelling does not work that way, so an
 * English word comes back whole rather than cut wrongly.
 */
export function syllables(word: string, lang: TextLang): string[] {
  if (lang === "en" || word.includes("-")) return [word];
  const vowels = VOWELS[lang];
  const letters = [...word];
  const lower = letters.map((letter) => letter.toLocaleLowerCase());

  const isNucleus = (index: number): boolean => {
    const letter = lower[index] ?? "";
    if (!vowels.includes(letter)) return false;
    const next = lower[index + 1] ?? "";
    // Polish "i" before a vowel only softens: "zie-mia", not "zi-e-mi-a".
    if (lang === "pl" && letter === "i" && next !== "" && vowels.includes(next)) return false;
    // "au" and "eu" are one syllable.
    const previous = lower[index - 1] ?? "";
    return !(lang === "pl" && letter === "u" && (previous === "a" || previous === "e"));
  };

  const nuclei = letters.map((_, index) => index).filter(isNucleus);
  const cuts: number[] = [];

  for (let i = 0; i + 1 < nuclei.length; i++) {
    const from = (nuclei[i] as number) + 1;
    const to = nuclei[i + 1] as number;

    // The sounds between two vowels, each with where it starts.
    const starts: number[] = [];
    for (let at = from; at < to; at++) {
      const letter = lower[at] as string;
      if (TAIL.includes(letter)) continue;
      if (lang === "pl" && letter === "u" && at === from) continue;
      starts.push(at);
      if (PAIRS[lang].includes(letter + (lower[at + 1] ?? "")) && at + 1 < to) at++;
    }

    // A softening "i" is not a sound of its own.
    const sounds = starts.filter((at) => !(lang === "pl" && lower[at] === "i"));
    const first = sounds[0];
    const second = sounds[1];
    if (first === undefined) cuts.push(to);
    else if (second !== undefined && SONORANTS[lang].includes(lower[first] as string)) {
      cuts.push(second);
    } else cuts.push(first);
  }

  const out: string[] = [];
  let start = 0;
  for (const cut of cuts) {
    out.push(letters.slice(start, cut).join(""));
    start = cut;
  }
  out.push(letters.slice(start).join(""));
  return out;
}
