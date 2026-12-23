/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Injected by the kid-mode Android WebView; absent in a normal browser.
interface Window {
  KidMode?: {
    answer(right: boolean): void;
    done(right: boolean): void;
  };
}
