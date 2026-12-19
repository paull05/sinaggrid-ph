import React, { useEffect, useRef } from 'react';

/**
 * Ultra-smooth, frame-rate independent GPU-composited global cursor ambient light.
 * Uses exponential delta-time damping for velvety motion across 60Hz/120Hz/144Hz+ displays.
 */
export function CursorAura() {
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const el = glowRef.current;
    if (!el) return;

    const HALF_SIZE = 220;
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let currentX = targetX;
    let currentY = targetY;
    let visible = false;
    let rafId = 0;
    let lastTime = 0;

    const tick = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;

      // Frame-rate independent exponential smoothing (velvety inertia)
      const ease = 1 - Math.exp(-7.5 * dt);
      currentX += (targetX - currentX) * ease;
      currentY += (targetY - currentY) * ease;

      el.style.transform = `translate3d(${(currentX - HALF_SIZE).toFixed(2)}px, ${(
        currentY - HALF_SIZE
      ).toFixed(2)}px, 0)`;

      const dist = Math.hypot(targetX - currentX, targetY - currentY);
      if (dist > 0.08) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentX = targetX;
        currentY = targetY;
        el.style.transform = `translate3d(${(currentX - HALF_SIZE).toFixed(2)}px, ${(
          currentY - HALF_SIZE
        ).toFixed(2)}px, 0)`;
        rafId = 0;
        lastTime = 0;
      }
    };

    const schedule = () => {
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        visible = true;
        currentX = targetX;
        currentY = targetY;
        el.style.transform = `translate3d(${(currentX - HALF_SIZE).toFixed(2)}px, ${(
          currentY - HALF_SIZE
        ).toFixed(2)}px, 0)`;
        el.style.opacity = '1';
      }
      schedule();
    };

    const onLeave = () => {
      visible = false;
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <div
        ref={glowRef}
        className="h-[440px] w-[440px] rounded-full opacity-0 transition-opacity duration-700 ease-out will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(52, 211, 153, 0.08) 0%, rgba(52, 211, 153, 0.04) 26%, rgba(52, 211, 153, 0.012) 52%, transparent 74%)',
        }}
      />
    </div>
  );
}
