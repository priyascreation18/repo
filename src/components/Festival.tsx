import { useEffect, useRef, useState } from 'react';
import type { Festival as Kind } from '../lib/types';

/** New Year greetings show the coming year during December, and the current year from January. */
export function greetingYear(now = new Date()) {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

const GREETING: Record<Exclude<Kind, 'none'>, () => string> = {
  christmas: () => 'Merry Christmas',
  newyear: () => `Happy New Year ${greetingYear()}`,
  diwali: () => 'Happy Diwali',
};
const BAR: Record<Exclude<Kind, 'none'>, string> = {
  christmas: 'from-red-700/90 via-red-600/90 to-emerald-700/90',
  newyear: 'from-amber-600/90 via-amethyst/90 to-amber-600/90',
  diwali: 'from-orange-600/90 via-amber-500/90 to-pink-600/90',
};

/** Santa and a reindeer pulling a sleigh. Original simple drawing, flown across the greeting bar by CSS. */
function SantaSleigh() {
  return (
    <svg viewBox="0 0 130 50" className="h-10 w-[104px]" aria-hidden="true">
      <path d="M8 44h60q9 0 9-9" stroke="#e0b850" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M14 25h54l-4 15H20z" fill="#a50f1a" />
      <path d="M14 25h54" stroke="#e0b850" strokeWidth="2" />
      <circle cx="56" cy="22" r="8" fill="#7a4a24" /><path d="M52 15l4-3 4 3" fill="#7a4a24" />
      <circle cx="34" cy="14" r="6.2" fill="#f2c9a0" />
      <path d="M27 17c1 9 14 9 15 0-4 2-11 2-15 0z" fill="#fff" />
      <path d="M27.5 13C27 5 33 1 38 4c2 1 3 3 3 6l-13.500 3z" fill="#d81f2a" />
      <circle cx="40" cy="4" r="2.6" fill="#fff" /><rect x="27" y="11" width="15" height="3.4" rx="1.7" fill="#fff" />
      <circle cx="32" cy="14.600" r=".9" fill="#222" /><circle cx="37" cy="14.600" r=".9" fill="#222" />
      <path d="M68 33l18-3" stroke="#e0b850" strokeWidth="1.2" />
      <ellipse cx="96" cy="30" rx="11" ry="6" fill="#8a5a2b" />
      <path d="M90 34v10M97 35v9M103 34l2 10" stroke="#8a5a2b" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="109" cy="22" r="5" fill="#8a5a2b" /><circle cx="113.500" cy="22.500" r="1.700" fill="#e11" />
      <path d="M106 18l-2-7m2 4l-4-3m8 2l2-7m-2 4l4-3" stroke="#d9c7a0" strokeWidth="1.400" strokeLinecap="round" />
    </svg>
  );
}

interface P { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; hue: number; kind: number; phase: number }

/** Festival greeting bar plus a light, click-through animation over the page. */
export default function Festival({ kind }: { kind: Kind }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(false), [kind]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || kind === 'none') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    let w = 0, h = 0, raf = 0, last = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      el.width = w * dpr; el.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const small = () => w < 640;
    const flakes: P[] = [];
    const sparks: P[] = [];
    const rockets: P[] = [];
    const snowy = kind === 'christmas' || kind === 'newyear';
    const flakeCount = () => Math.round((w * h) / (small() ? 9000 : 6500));
    const newFlake = (top: boolean): P => ({
      x: Math.random() * w, y: top ? -10 : Math.random() * h, vx: 0, vy: 25 + Math.random() * 45,
      r: 0.8 + Math.random() * 2.6, life: 0, max: 0, hue: 0, kind: Math.random() < 0.34 ? (Math.random() < 0.5 ? 1 : 2) : 0, phase: Math.random() * 6.28,
    });
    if (snowy) for (let i = 0; i < flakeCount(); i++) flakes.push(newFlake(false));
    // New Year: slow gold and violet confetti drifting down between the flakes.
    const confetti: P[] = [];
    const newConfetti = (top: boolean): P => ({
      x: Math.random() * w, y: top ? -10 : Math.random() * h, vx: 0, vy: 40 + Math.random() * 50,
      r: 3 + Math.random() * 3, life: 0, max: 0, hue: [45, 48, 270, 330][Math.floor(Math.random() * 4)], kind: 1, phase: Math.random() * 6.28,
    });
    if (kind === 'newyear') for (let i = 0; i < (small() ? 18 : 40); i++) confetti.push(newConfetti(false));

    // Diwali: rockets climb, then burst into a ring of sparks that fall and fade.
    const burst = (x: number, y: number) => {
      const hue = [20, 35, 45, 330, 280][Math.floor(Math.random() * 5)];
      const n = small() ? 26 : 42;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + Math.random() * 0.2, sp = 70 + Math.random() * 110;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.4 + Math.random() * 1.4, life: 0, max: 0.9 + Math.random() * 0.7, hue, kind: 0, phase: 0 });
      }
    };
    let nextRocket = 0;

    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((t - last) / 1000, 0.05); last = t;
      if (document.hidden) return;
      ctx.clearRect(0, 0, w, h);

      if (snowy) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        const want = flakeCount();
        while (flakes.length < want) flakes.push(newFlake(true));
        flakes.length = Math.min(flakes.length, want);
        for (const f of flakes) {
          f.phase += dt * 1.2;
          f.y += f.vy * dt; f.x += Math.sin(f.phase) * 18 * dt;
          if (f.y > h + 6) Object.assign(f, newFlake(true));
          if (f.x < -6) f.x = w + 6; else if (f.x > w + 6) f.x = -6;
          ctx.globalAlpha = 0.45 + 0.5 * (f.r / 3.4);
          if (f.kind !== 0) {
            // six-armed snowflake that turns slowly as it falls
            const arm = 5 + f.r * 2.6;
            ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.phase * 0.6);
            ctx.strokeStyle = f.kind === 2 ? '#5db4ff' : '#fff'; ctx.shadowColor = f.kind === 2 ? 'rgba(93,180,255,.9)' : 'rgba(255,255,255,.7)'; ctx.shadowBlur = 4; ctx.lineWidth = 1 + f.r * 0.22; ctx.lineCap = 'round';
            ctx.beginPath();
            for (let k = 0; k < 3; k++) {
              const a = (k * Math.PI) / 3, cx = Math.cos(a) * arm, cy = Math.sin(a) * arm;
              ctx.moveTo(-cx, -cy); ctx.lineTo(cx, cy);
              for (const sgn of [-1, 1]) {
                const mx = Math.cos(a) * arm * 0.55 * sgn, my = Math.sin(a) * arm * 0.55 * sgn;
                for (const off of [-0.7, 0.7]) {
                  ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a * 1 + off + (sgn < 0 ? Math.PI : 0)) * arm * 0.32, my + Math.sin(a + off + (sgn < 0 ? Math.PI : 0)) * arm * 0.32);
                }
              }
            }
            ctx.stroke(); ctx.restore();
          } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
        }
        // a few flakes twinkle, like the snow in a night photo
        for (let i = 0; i < flakes.length; i += 23) {
          if (flakes[i].kind !== 0) continue;
          const f = flakes[i], tw = 0.5 + 0.5 * Math.sin(f.phase * 4);
          ctx.globalAlpha = tw * 0.9; ctx.fillRect(f.x - 4, f.y - 0.4, 8, 0.8); ctx.fillRect(f.x - 0.4, f.y - 4, 0.8, 8);
        }
      }

      if (kind === 'newyear') {
        for (const c of confetti) {
          c.phase += dt * 3; c.y += c.vy * dt; c.x += Math.sin(c.phase * 0.5) * 24 * dt;
          if (c.y > h + 10) Object.assign(c, newConfetti(true));
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.phase);
          ctx.globalAlpha = 0.85; ctx.fillStyle = `hsl(${c.hue} 85% 62%)`;
          ctx.fillRect(-c.r, -c.r / 2.6, c.r * 2, c.r / 1.3 * Math.abs(Math.cos(c.phase * 1.7)) + 0.6);
          ctx.restore();
        }
      }

      if (kind === 'diwali') {
        nextRocket -= dt;
        if (nextRocket <= 0 && rockets.length < 3) {
          nextRocket = 0.7 + Math.random() * 1.1;
          rockets.push({ x: w * (0.1 + Math.random() * 0.8), y: h, vx: 0, vy: -(h * 0.55 + Math.random() * h * 0.2), r: 1.8, life: 0, max: h * (0.2 + Math.random() * 0.35), hue: 40, kind: 0, phase: 0 });
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.y += r.vy * dt; r.vy *= 1 - dt * 0.6;
          ctx.globalAlpha = 1; ctx.fillStyle = 'hsl(42 100% 75%)'; ctx.beginPath(); ctx.arc(r.x, r.y, 2, 0, 6.283); ctx.fill();
          ctx.globalAlpha = 0.35; ctx.fillRect(r.x - 0.7, r.y, 1.4, 14);
          if (r.y <= r.max || Math.abs(r.vy) < 40) { burst(r.x, r.y); rockets.splice(i, 1); }
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.life += dt; s.vy += 70 * dt; s.vx *= 1 - dt * 1.2; s.vy *= 1 - dt * 0.6;
          s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.life > s.max) { sparks.splice(i, 1); continue; }
          const a = 1 - s.life / s.max;
          ctx.globalAlpha = a; ctx.fillStyle = `hsl(${s.hue} 100% ${55 + 20 * a}%)`;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.6 + a * 0.6), 0, 6.283); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); ctx.clearRect(0, 0, w, h); };
  }, [kind]);

  if (kind === 'none') return null;
  return (
    <>
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 h-full w-full" />
      {!hidden && (
        <div role="status" className={`relative z-30 flex min-h-14 items-center overflow-hidden bg-gradient-to-r ${BAR[kind]} px-10 py-3.5 text-base font-semibold text-white sm:min-h-16 ${kind === 'newyear' ? '' : 'justify-center text-center'}`}>
          {kind === 'christmas' && <span aria-hidden="true" className="festival-fly pointer-events-none absolute left-0 top-1/2 -mt-5"><span className="festival-bob block"><SantaSleigh /></span></span>}
          {kind === 'newyear' ? (
            <span className="flex w-full overflow-hidden" aria-label={GREETING.newyear()}>
              <span aria-hidden="true" className="festival-marquee flex shrink-0 gap-10 whitespace-nowrap pr-10">
                {Array.from({ length: 10 }, (_, i) => <span key={i}>✨ {GREETING.newyear()} 🎉</span>)}
              </span>
              <span aria-hidden="true" className="festival-marquee flex shrink-0 gap-10 whitespace-nowrap pr-10">
                {Array.from({ length: 10 }, (_, i) => <span key={i}>✨ {GREETING.newyear()} 🎉</span>)}
              </span>
            </span>
          ) : <span className="relative">{GREETING[kind]()}</span>}
          <button type="button" onClick={() => setHidden(true)} aria-label="Hide greeting" className="absolute right-2 z-10 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-black/10 hover:bg-white/20">×</button>
        </div>
      )}
    </>
  );
}
