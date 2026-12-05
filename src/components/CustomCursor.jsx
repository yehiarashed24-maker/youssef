import React, { useEffect, useRef } from 'react';

export default function CustomCursor() {
  const dotRef = useRef(null);

  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const dot = dotRef.current;
    if (!finePointer.matches || !dot) return;

    let tx = -100;
    let ty = -100;
    let cx = -100;
    let cy = -100;
    let active = false;
    let rafId = 0;

    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      if (!active) {
        active = true;
        cx = tx;
        cy = ty;
        dot.classList.add('on');
      }
      const hit =
        e.target &&
        e.target.closest &&
        e.target.closest('.card, a, button, #grid figure, [data-interactive]');
      dot.classList.toggle('wide', Boolean(hit));
    };

    const onLeave = () => {
      dot.classList.remove('on');
      active = false;
    };

    const loop = () => {
      if (active) {
        cx += (tx - cx) * 0.2;
        cy += (ty - cy) * 0.2;
        dot.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      }
      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return <div id="dot" ref={dotRef} aria-hidden="true" />;
}
