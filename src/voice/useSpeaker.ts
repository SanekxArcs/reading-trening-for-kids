import { useCallback, useEffect, useState } from "react";
import type { TextLang } from "@/engine";

const LOCALES: Record<TextLang, string> = { uk: "uk-UA", pl: "pl-PL", en: "en-GB" };

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;
}

function voiceFor(lang: TextLang): SpeechSynthesisVoice | null {
  return (
    synth()
      ?.getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith(lang)) ?? null
  );
}

/**
 * Says a word, with the device's own voice.
 *
 * Only when the device has a voice for the language of the text: a Ukrainian
 * word read out by an English voice teaches the wrong thing. Without one,
 * `speak` is null and nothing offers to be tapped.
 */
export function useSpeaker(lang: TextLang): ((word: string) => void) | null {
  const [voice, setVoice] = useState(() => voiceFor(lang));

  useEffect(() => {
    const engine = synth();
    if (!engine) return;
    // Browsers load the list late and announce it.
    const refresh = () => setVoice(voiceFor(lang));
    refresh();
    engine.addEventListener?.("voiceschanged", refresh);
    return () => {
      engine.removeEventListener?.("voiceschanged", refresh);
      engine.cancel();
    };
  }, [lang]);

  const speak = useCallback(
    (word: string) => {
      const engine = synth();
      if (!engine || !voice) return;
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.voice = voice;
      utterance.lang = LOCALES[lang];
      utterance.rate = 0.8;
      engine.cancel();
      engine.speak(utterance);
    },
    [voice, lang],
  );

  return voice ? speak : null;
}
