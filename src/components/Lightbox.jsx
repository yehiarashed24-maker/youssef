import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';

const Lightbox = forwardRef(function Lightbox(
  { isOpen, onBeforeClose, getTargetEl },
  ref
) {
  const rootRef = useRef(null);
  const plateRef = useRef(null);
  const shotRef = useRef(null);
  const videoRef = useRef(null);
  const tokenRef = useRef(0);
  const activeItemRef = useRef(null);

  const [item, setItem] = useState(null);

  const close = () => {
    const closingItem = activeItemRef.current;
    if (!closingItem) return;

    tokenRef.current += 1;
    const token = tokenRef.current;
    activeItemRef.current = null;

    try {
      videoRef.current?.pause();
    } catch {}

    onBeforeClose();

    const plate = plateRef.current;
    const shotBox = shotRef.current;
    const targetEl = getTargetEl(closingItem.id);

    if (plate && shotBox && targetEl) {
      const tRect = targetEl.getBoundingClientRect();
      const pRect = shotBox.getBoundingClientRect();
      if (tRect.width > 0 && pRect.width > 0) {
        const dx = tRect.left + tRect.width / 2 - (pRect.left + pRect.width / 2);
        const dy = tRect.top + tRect.height / 2 - (pRect.top + pRect.height / 2);
        const sc = Math.max(0.04, tRect.width / pRect.width);
        plate.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
        plate.style.opacity = '0';
      }
    }

    setTimeout(() => {
      if (token !== tokenRef.current || !plate) return;
      plate.style.transition = 'none';
      plate.style.transform = '';
      plate.style.opacity = '';
      void plate.offsetWidth;
      plate.style.transition = '';
    }, 640);
  };

  useImperativeHandle(ref, () => ({
    open(workItem, sourceEl) {
      if (!workItem) return;

      tokenRef.current += 1;
      activeItemRef.current = workItem;
      setItem(workItem);

      const root = rootRef.current;
      const plate = plateRef.current;
      const shotBox = shotRef.current;
      if (root) root.scrollTop = 0;

      if (plate && shotBox) {
        plate.style.transition = 'none';
        plate.style.transform = '';
        plate.style.opacity = '';
        void plate.offsetWidth;

        if (sourceEl) {
          const sRect = sourceEl.getBoundingClientRect();
          const pRect = shotBox.getBoundingClientRect();
          if (sRect.width > 0 && pRect.width > 0) {
            const dx = sRect.left + sRect.width / 2 - (pRect.left + pRect.width / 2);
            const dy = sRect.top + sRect.height / 2 - (pRect.top + pRect.height / 2);
            const sc = Math.max(0.04, sRect.width / pRect.width);
            plate.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
            plate.style.opacity = '0';
            void plate.offsetWidth;
          }
        }

        plate.style.transition = '';
        plate.style.transform = '';
        plate.style.opacity = '';
      }
    },

    close,
  }));

  const subtitle = item
    ? [item.place, item.category, item.year].filter(Boolean).join(' · ')
    : '';

  return (
    <div
      id="lit"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="litTitle"
      aria-hidden={!isOpen}
      onClick={(e) => {
        if (e.target.closest('[data-close]')) {
          close();
        }
      }}
    >
      <div className="scrim" data-close />
      <div className="plate" id="litPlate" ref={plateRef}>
        <div className="shot shot-any" id="litShot" ref={shotRef}>
          {item &&
            (item.mediaType === 'video' ? (
              <video
                key={item.id}
                ref={videoRef}
                src={item.src}
                poster={item.poster || undefined}
                controls
                playsInline
                autoPlay
              />
            ) : (
              <img id="litImg" src={item.src} alt={item.title} />
            ))}
          <button className="close" type="button" data-close>
            Close
          </button>
        </div>
        <div className="meta">
          <div>
            <h2 id="litTitle">{item?.title || ''}</h2>
            {subtitle && (
              <div className="where" id="litWhere">
                {subtitle}
              </div>
            )}
          </div>
          {item?.note && (
            <p className="note" id="litNote">
              {item.note}
            </p>
          )}
        </div>
      </div>
    </div>
  );
});

export default Lightbox;
