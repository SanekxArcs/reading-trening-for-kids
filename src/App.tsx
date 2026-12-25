import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { HomeScreen } from "./library/HomeScreen.tsx";
import { ReadScreen } from "./read/ReadScreen.tsx";
import { QuizScreen } from "./quiz/QuizScreen.tsx";
import { ResultScreen } from "./result/ResultScreen.tsx";
import { useTheme } from "./lib/useTheme.ts";
import { useProfiles } from "./lib/profiles.ts";
import { useFamilySync } from "./family/sync.ts";

/**
 * The screens a child does not open every evening are loaded on demand, so the
 * library appears sooner. The service worker fetches them in the background,
 * and everything still opens without a network.
 */
const SettingsScreen = lazy(() =>
  import("./settings/SettingsScreen.tsx").then((m) => ({ default: m.SettingsScreen })),
);
const AddTextScreen = lazy(() =>
  import("./library/AddTextScreen.tsx").then((m) => ({ default: m.AddTextScreen })),
);
const ProgressScreen = lazy(() =>
  import("./progress/ProgressScreen.tsx").then((m) => ({ default: m.ProgressScreen })),
);
const EditTextScreen = lazy(() =>
  import("./library/EditTextScreen.tsx").then((m) => ({ default: m.EditTextScreen })),
);
const QuestionReviewScreen = lazy(() =>
  import("./library/QuestionReviewScreen.tsx").then((m) => ({ default: m.QuestionReviewScreen })),
);
const ShareScreen = lazy(() =>
  import("./share/ShareScreen.tsx").then((m) => ({ default: m.ShareScreen })),
);
const ImportScreen = lazy(() =>
  import("./share/ImportScreen.tsx").then((m) => ({ default: m.ImportScreen })),
);
const FamilyScreen = lazy(() =>
  import("./family/FamilyScreen.tsx").then((m) => ({ default: m.FamilyScreen })),
);
const FamilyResultScreen = lazy(() =>
  import("./family/FamilyResultScreen.tsx").then((m) => ({ default: m.FamilyResultScreen })),
);
const SendScreen = lazy(() =>
  import("./family/SendScreen.tsx").then((m) => ({ default: m.SendScreen })),
);

export default function App() {
  // Mounted once, at the root: the theme must be applied before any screen
  // paints, and re-applied when the OS flips at dusk.
  useTheme();
  useFamilySync();
  const { active } = useProfiles();

  return (
    // Keyed on the child: switching has to forget everything a screen had read
    // about the last one, settings included.
    <Suspense key={active.id} fallback={null}>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/add" element={<AddTextScreen />} />
        <Route path="/edit/:textId" element={<EditTextScreen />} />
        <Route path="/review/:textId" element={<QuestionReviewScreen />} />
        <Route path="/share/:textId" element={<ShareScreen />} />
        <Route path="/send/:textId" element={<SendScreen />} />
        <Route path="/family" element={<FamilyScreen />} />
        <Route path="/family/result/:sessionId" element={<FamilyResultScreen />} />
        <Route path="/import" element={<ImportScreen />} />
        <Route path="/read/:textId" element={<ReadScreen />} />
        <Route path="/quiz/:sessionId" element={<QuizScreen />} />
        <Route path="/result/:sessionId" element={<ResultScreen />} />
        <Route path="/progress" element={<ProgressScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        {/* An unknown URL is almost always a stale PWA shortcut. Go home rather
            than showing a child a 404 they cannot act on. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
