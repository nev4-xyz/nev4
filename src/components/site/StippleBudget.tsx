"use client";

import { useEffect, useRef } from "react";

/*
 * Signature effect: a field of stipple dots shaped as one job's budget. The full width is the reward; dots up to the cap are
 * the spendable part, the rest is the margin the operator keeps. The estimate (or what was spent) lights the dots from the
 * left in mint; anything past the cap lights amber (that spend would be held). Values ease to their new size, a few "+"
 * sparkles twinkle. 30 fps cap, paused when the tab is hidden or the canvas is off-screen; with reduced motion one static
 * frame is drawn. Purely visual: the numbers next to it are the record.
 */
export function StippleBudget({ reward, cap, used, className = "stipple" }: { reward: number; cap: number; used: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef({ reward, cap, used });
  useEffect(() => {
    target.current = { reward, cap, used };
  }, [reward, cap, used]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // deterministic jitter per dot
    const jit = (i: number, j: number) => {
      const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const cur = { capK: 0, usedK: 0 };
    const sparkles = Array.from({ length: 9 }, (_, i) => ({ x: jit(i, 3), y: jit(i, 7), p: jit(i, 11) * Math.PI * 2 }));
    let raf = 0;
    let last = 0;
    let visible = true;
    const io = new IntersectionObserver((e) => {
      visible = e[0]?.isIntersecting ?? true;
    });
    io.observe(canvas);

    const draw = (t: number) => {
      const { reward: R, cap: C, used: U } = target.current;
      const capK = R > 0 ? Math.min(1, Math.max(0, C / R)) : 0;
      const usedK = R > 0 ? Math.min(1, Math.max(0, U / R)) : 0;
      const ease = reduced ? 1 : 0.12;
      cur.capK += (capK - cur.capK) * ease;
      cur.usedK += (usedK - cur.usedK) * ease;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const step = w < 500 ? 9 : 11;
      const cols = Math.floor(w / step);
      const rows = Math.floor(h / step);
      const x0 = (w - cols * step) / 2 + step / 2;
      const y0 = (h - rows * step) / 2 + step / 2;
      const capCol = cur.capK * cols;
      const usedCol = cur.usedK * cols;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const r = jit(i, j);
          // a soft band shape: denser in the middle rows, like a cloud
          const band = 1 - Math.abs(j / rows - 0.55) * 1.6;
          if (r > band * 0.95) continue;
          const x = x0 + i * step;
          const y = y0 + j * step;
          let a = 0.12 + 0.18 * r;
          let col = "151,252,227";
          if (i < usedCol && i < capCol) {
            a = 0.55 + 0.4 * r;
          } else if (i < usedCol && i >= capCol) {
            col = "242,178,102";
            a = 0.55 + 0.4 * r;
          } else if (i >= capCol) {
            a = 0.06 + 0.08 * r;
          }
          if (!reduced) a *= 0.85 + 0.15 * Math.sin(t / 900 + i * 0.3 + j * 0.2);
          ctx.fillStyle = `rgba(${col},${a.toFixed(3)})`;
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }
      // cap line
      const cx = x0 + capCol * step - step / 2;
      ctx.fillStyle = "rgba(151,252,227,0.75)";
      ctx.fillRect(Math.round(cx), 0, 1, h);
      ctx.font = "11px ui-monospace, monospace";
      ctx.fillStyle = "rgba(151,252,227,0.9)";
      ctx.fillText("cap", Math.min(w - 28, cx + 6), 16);
      // sparkles
      ctx.fillStyle = "rgba(236,251,246,0.8)";
      for (const s of sparkles) {
        const k = reduced ? 0.6 : (Math.sin(t / 700 + s.p) + 1) / 2;
        if (k < 0.35) continue;
        const sx = s.x * w;
        const sy = s.y * h;
        const L = 2 + 3 * k;
        ctx.globalAlpha = k;
        ctx.fillRect(sx - L, sy, L * 2 + 1, 1);
        ctx.fillRect(sx, sy - L, 1, L * 2 + 1);
        ctx.globalAlpha = 1;
      }
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.visibilityState === "hidden") return;
      if (t - last < 33) return;
      last = t;
      draw(t);
    };
    if (reduced) {
      draw(0);
      const again = () => draw(0);
      const id = window.setInterval(again, 500);
      return () => {
        window.clearInterval(id);
        ro.disconnect();
        io.disconnect();
      };
    }
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
