import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ErrorBoundary from "@/components/layout/ErrorBoundary";
import "./index.css";

// ჩატვირთვა წარმატებულია: შემდეგი deploy-ისთვის გადატვირთვის ნიშანს ვასუფთავებთ
try {
  window.setTimeout(() => ["wcf-chunk-reload", "wcf-boot-reset"].forEach((k) => sessionStorage.removeItem(k)), 10_000);
} catch {
  /* private mode */
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// აპად დაყენება (PWA): ლოკალურად არა, რომ dev-ში ქეში არ შეგვეშალოს
if ("serviceWorker" in navigator && !/^(localhost|127.0.0.1)$/.test(location.hostname)) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
