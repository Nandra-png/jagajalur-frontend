'use client';
import { useCallback, useEffect, useRef } from 'react';

// Miring mengikuti jari atau kursor lewat Pointer Events.
// Menulis CSS custom property langsung ke elemen (tanpa re-render React).
export function useTilt<T extends HTMLElement>(maxDeg = 7) {
  const ref = useRef<T | null>(null);
  const frame = useRef(0);
  const reduced = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.current = mq.matches;
    const on = (e: MediaQueryListEvent) => { reduced.current = e.matches; };
    mq.addEventListener('change', on);
    return () => { mq.removeEventListener('change', on); cancelAnimationFrame(frame.current); };
  }, []);

  const set = (rx: number, ry: number, sx: number, sy: number, so: number, active: boolean) => {
    const el = ref.current; if (!el) return;
    el.style.setProperty('--rx', `${rx}deg`);
    el.style.setProperty('--ry', `${ry}deg`);
    el.style.setProperty('--sx', `${sx}%`);
    el.style.setProperty('--sy', `${sy}%`);
    el.style.setProperty('--so', String(so));
    el.dataset.active = active ? 'true' : 'false';
  };

  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    if (reduced.current || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() =>
      set(+((0.5 - y) * maxDeg * 2).toFixed(2), +((x - 0.5) * maxDeg * 2).toFixed(2), Math.round(x * 100), Math.round(y * 100), 1, true));
  }, [maxDeg]);

  const reset = useCallback(() => {
    cancelAnimationFrame(frame.current);
    set(0, 0, 50, 50, 0, false);
  }, []);

  return { ref, handlers: { onPointerDown: onPointerMove, onPointerMove, onPointerUp: reset, onPointerLeave: reset, onPointerCancel: reset } };
}
