import { useCallback, useEffect, useRef, useState } from "react";

type State<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/** JSON endpoint; refreshMs > 0 — ავტომატური განახლება (გვერდი ღია რომ არის) */
export function useApi<T>(url: string, refreshMs = 0) {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  // მხოლოდ ბოლო მოთხოვნის პასუხი ითვლება: გვიან მოსული ძველი პასუხი ახალს არ გადააწერს
  const latest = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      const id = ++latest.current;
      if (!silent) setState({ status: "loading" });
      try {
        const r = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
        const body = await r.json();
        if (id !== latest.current) return;
        if (!r.ok || body.error) throw new Error(body.error || `HTTP ${r.status}`);
        setState({ status: "ready", data: body as T });
      } catch (e) {
        if (id === latest.current && !silent) setState({ status: "error", message: (e as Error).message });
      }
    },
    [url],
  );

  useEffect(() => {
    load();
    if (!refreshMs) return;
    const refresh = () => document.visibilityState === "visible" && load(true);
    const id = window.setInterval(refresh, refreshMs);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, refreshMs]);

  return { state, reload: () => load(true) };
}
