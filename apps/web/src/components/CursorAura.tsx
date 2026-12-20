import React, { useEffect, useRef } from 'react';

/**
 * Zero-latency, 1:1 cursor-locked GPU ambient light.
 * Follows the exact pointer position instantly with zero lag.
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
    let visible = false;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      el.style.transform = `translate3d(${e.clientX - HALF_SIZE}px, ${e.clientY - HALF_SIZE}px, 0)`;
      if (!visible) {
        visible = true;
        el.style.opacity = '1';
      }
    };

    const onLeave = () => {
      visible = false;
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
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
        className="h-[440px] w-[440px] rounded-full opacity-0 transition-opacity duration-200 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(52, 211, 153, 0.085) 0%, rgba(52, 211, 153, 0.04) 26%, rgba(52, 211, 153, 0.012) 52%, transparent 74%)',
        }}
      />
    </div>
  );
}
