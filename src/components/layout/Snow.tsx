import { useEffect, useRef } from "react";

/** ზედაპირები, რომლებზეც თოვლი გროვდება */
const CARDS = "main .snow-ledge";
/** თითო გვერდზე თოვლი მხოლოდ ამდენ ბარათს ადევს */
const LIMIT = 2;
/** რაც ბარათის ზემოთ დგას და თოვლმა არ უნდა დაფაროს */
const ABOVE = "main :is(h1,h2,h3,h4,p,button,select,input,label,time,[role=tablist],nav)";
const STEP = 4;
/** ფანტელი ზოგ ბარათს წინ ჩაუვლის, რომ ქვედა ბარათებზეც მოთოვოს */
const CATCH = 0.45;

interface Drift {
  el: Element;
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  r: number;
  /** რამდენი ადგილია ბარათის ზემოთ */
  room: number;
  h: Float32Array;
  /** ამ ადგილას თოვლის მაქსიმალური სიმაღლე */
  cap: Float32Array;
  dirty: boolean;
}
interface Flake { x: number; y: number; r: number; v: number; sway: number; phase: number; last: Drift | null }

const started = performance.now();

/** საახალწლო თოვლი: წვრილი ფანტელები ფონზე, ბარათების უკან; გროვდება მხოლოდ .snow-ledge-ზე */
export default function Snow() {
  const sky = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const air = sky.current!;
    const layer = ground.current!;
    const ctx = air.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const drifts = new Map<Element, Drift>();
    let dpr = 1, W = 0, H = 0, raf = 0, before = 0, sinceMeasure = 0, sinceDraw = 0;
    let flakes: Flake[] = [];

    const spawn = (anywhere: boolean): Flake => {
      const r = 0.6 + Math.random() ** 2 * 1.1;
      return { x: Math.random() * W, y: anywhere ? Math.random() * H : -8, r, v: 14 + r * 16 + Math.random() * 10, sway: 6 + Math.random() * 16, phase: Math.random() * 6.3, last: null };
    };

    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = document.documentElement.clientWidth;
      H = innerHeight;
      air.width = W * dpr;
      air.height = H * dpr;
      flakes = still ? [] : Array.from({ length: Math.round(Math.min(48, 14 + W / 36)) }, () => spawn(true));
    };

    /** ბარათის პროფილი: კიდეებზე თხელი, შუაში უსწორმასწორო გროვა */
    const profile = (d: Drift) => {
      const seed = (d.x * 0.37 + d.w * 0.11) % 50;
      const edge = Math.min(34, d.w / 3);
      d.cap = Float32Array.from({ length: Math.ceil(d.w / STEP) + 1 }, (_, i) => {
        const x = Math.min(i * STEP, d.w);
        const side = Math.min(1, Math.min(x, d.w - x) / edge);
        const wave = 0.74 + 0.17 * Math.sin(x / 47 + seed) + 0.09 * Math.sin(x / 19 + seed * 2.3);
        return d.room * Math.sqrt(side * (2 - side)) * wave;
      });
    };

    const measure = () => {
      const base = layer.getBoundingClientRect();
      const all = [...document.querySelectorAll(CARDS)].filter((el) => !el.parentElement?.closest(CARDS)).slice(0, LIMIT);
      const cards = all.flatMap((el) => {
        const b = el.getBoundingClientRect();
        if (b.width < 90 || b.height < 60) return [];
        // გვერდულად სქროლვად ზოლში თოვლი ბარათს ვერ გაყვებოდა
        for (let p = el.parentElement; p && p.tagName !== "MAIN"; p = p.parentElement) {
          if (p.scrollWidth > p.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(p).overflowX)) return [];
        }
        return [{ el, b }];
      });
      const texts = [...document.querySelectorAll(ABOVE)].filter((el) => !el.closest(CARDS)).map((el) => el.getBoundingClientRect());
      const seen = new Set<Element>();
      for (const { el, b } of cards) {
        seen.add(el);
        const over = (o: DOMRect) => o.right > b.left && o.left < b.right && o.width > 0;
        let room = 22;
        for (const { el: o, b: r } of cards) if (o !== el && over(r) && r.bottom <= b.top + 1) room = Math.min(room, b.top - r.bottom + (r.height > 120 ? 12 : 6));
        for (const r of texts) if (over(r) && r.bottom <= b.top + 3) room = Math.min(room, Math.max(5, b.top - r.bottom - 1));
        const x = Math.round(b.left - base.left);
        const y = Math.round(b.top - base.top);
        const w = Math.round(b.width);
        room = Math.round(room);
        let d = drifts.get(el);
        const fresh = !d;
        if (!d) {
          const canvas = document.createElement("canvas");
          layer.append(canvas);
          d = { el, canvas, x: -1, y: -1, w: 0, r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, room: 0, h: new Float32Array(), cap: new Float32Array(), dirty: true };
          drifts.set(el, d);
        }
        const reshaped = d.w !== w || d.room !== room;
        if (d.x !== x || d.y !== y) {
          Object.assign(d, { x, y });
          d.canvas.style.transform = `translate(${x}px,${y - 60}px)`;
        }
        if (reshaped) {
          const old = d.h;
          Object.assign(d, { w, room });
          profile(d);
          // სხვა გვერდზე გადასვლისას თოვლი ნულიდან არ იწყება
          const start = still ? 0.7 : Math.min(0.55, (performance.now() - started) / 150_000);
          d.h = d.cap.map((c, i) => (fresh ? c * start : Math.min(c, old[Math.min(i, old.length - 1)] ?? 0)));
          d.canvas.width = w * dpr;
          d.canvas.height = 76 * dpr;
          d.canvas.style.width = `${w}px`;
          d.canvas.style.height = "76px";
          d.dirty = true;
        }
      }
      for (const [el, d] of drifts) if (!seen.has(el)) { d.canvas.remove(); drifts.delete(el); }
    };

    const add = (d: Drift, x: number, amount: number) => {
      const c = x / STEP;
      for (let i = Math.max(0, Math.floor(c - 9)); i <= Math.min(d.h.length - 1, c + 9); i++) {
        const near = Math.exp(-((i - c) ** 2) / 18);
        d.h[i] += Math.max(0, d.cap[i] - d.h[i]) * Math.min(0.5, (amount * near) / Math.max(6, d.room));
      }
      d.dirty = true;
    };

    const paint = (d: Drift) => {
      d.dirty = false;
      const g = d.canvas.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, d.w, 76);
      const n = d.h.length;
      const corner = (x: number) => {
        const e = Math.min(x, d.w - x);
        return e < d.r ? d.r - Math.sqrt(Math.max(0, d.r * d.r - (d.r - e) ** 2)) : 0;
      };
      const px = (i: number) => Math.min(i * STEP, d.w);
      g.beginPath();
      g.moveTo(0, 60 + corner(0));
      for (let i = 0; i < n; i++) {
        const y = 60 + corner(px(i)) - d.h[i];
        if (i < n - 1) g.quadraticCurveTo(px(i), y, (px(i) + px(i + 1)) / 2, (y + 60 + corner(px(i + 1)) - d.h[i + 1]) / 2);
        else g.lineTo(px(i), y);
      }
      // ქვედა კიდე ოდნავ ეკიდება ბარათს
      for (let i = n - 1; i >= 0; i--) g.lineTo(px(i), 60 + corner(px(i)) + Math.min(4, d.h[i] * 0.22) * (0.65 + 0.35 * Math.sin(i / 3.1 + d.x)));
      g.closePath();
      const shade = g.createLinearGradient(0, 60 - d.room, 0, 64);
      shade.addColorStop(0, "#ffffff");
      shade.addColorStop(0.55, "#eef3fb");
      shade.addColorStop(1, "#c3d0e4");
      g.fillStyle = shade;
      g.fill();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const real = before ? Math.min(1, (now - before) / 1000) : 0;
      const dt = Math.min(0.05, real);
      before = now;
      sinceMeasure += real;
      sinceDraw += real;
      if (sinceMeasure > 0.6) { sinceMeasure = 0; measure(); }

      const list = [...drifts.values()];
      const top = scrollY;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.beginPath();
      flakes.forEach((f, i) => {
        const y0 = f.y;
        f.y += f.v * dt;
        const x = f.x + Math.sin(now / 1400 + f.phase) * f.sway;
        for (const d of list) {
          if (d === f.last || x < d.x || x > d.x + d.w) continue;
          const surface = d.y - top - d.h[Math.min(d.h.length - 1, Math.round((x - d.x) / STEP))];
          if (y0 <= surface && f.y >= surface) {
            f.last = d;
            if (Math.random() < CATCH) {
              add(d, x - d.x, f.r * 3.2);
              flakes[i] = spawn(false);
              return;
            }
          }
        }
        if (f.y > H + 8) { flakes[i] = spawn(false); return; }
        ctx.moveTo(x + f.r, f.y);
        ctx.arc(x, f.y, f.r, 0, 6.3);
      });
      ctx.fill();

      if (sinceDraw > 0.1) {
        const elapsed = sinceDraw;
        sinceDraw = 0;
        for (const d of list) {
          if (d.y - top > H + 60 || d.y - top < -60) continue;
          // წვრილი ნამქერი, რომელიც ფანტელად არ ჩანს
          add(d, Math.random() * d.w, 1.1);
          // ... და თანაბრად მატულობს: დაახლოებით ერთ წუთში გროვა უკვე კარგად ჩანს
          for (let k = 0; k < d.h.length; k++) d.h[k] += (d.cap[k] - d.h[k]) * (elapsed / 45);
          if (d.dirty) paint(d);
        }
      }
    };

    const onResize = () => { resize(); measure(); };
    const paintAll = () => { measure(); drifts.forEach((d) => d.dirty && paint(d)); };
    resize();
    measure();
    addEventListener("resize", onResize);
    // სიის გახსნისას ან გვერდის შეცვლისას თოვლი ბარათებთან ერთად მოძრაობს
    const watch = "ResizeObserver" in window ? new ResizeObserver(paintAll) : null;
    const main = document.querySelector("main");
    if (main) watch?.observe(main);
    if (!still) raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
      watch?.disconnect();
      layer.textContent = "";
    };
  }, []);

  return (
    <>
      <canvas ref={sky} className="snow-sky" aria-hidden="true" />
      <div ref={ground} className="snow-ground" aria-hidden="true" />
    </>
  );
}
