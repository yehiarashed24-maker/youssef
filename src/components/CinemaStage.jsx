import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { HEADLINE_WORDS } from '../data/portfolio';

const AUTO_ADVANCE_MS = 6500;
const SEAT_COUNT = 13;

const CinemaStage = forwardRef(function CinemaStage(
  { items, revealed, isActive, isBlocked, onOpenWork },
  ref
) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [cycleKey, setCycleKey] = useState(0);

  const screenRef = useRef(null);
  const stripRef = useRef(null);
  const thumbRefs = useRef([]);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, moved: 0, pointerId: null });

  const total = items.length;
  const safeIdx = total > 0 ? Math.min(activeIdx, total - 1) : 0;
  const activeItem = total > 0 ? items[safeIdx] : null;

  useEffect(() => {
    if (total > 0 && activeIdx >= total) {
      setActiveIdx(0);
    }
  }, [total, activeIdx]);

  const goTo = useCallback(
    (nextIndex) => {
      if (total <= 0) return;
      const normalized = ((nextIndex % total) + total) % total;
      setActiveIdx(normalized);
      setCycleKey((k) => k + 1);
    },
    [total]
  );

  const goToById = useCallback(
    (workId) => {
      const idx = items.findIndex((it) => it.id === workId);
      if (idx >= 0) {
        setActiveIdx(idx);
        setCycleKey((k) => k + 1);
      }
    },
    [items]
  );

  const nextSlide = useCallback(() => goTo(safeIdx + 1), [safeIdx, goTo]);
  const prevSlide = useCallback(() => goTo(safeIdx - 1), [safeIdx, goTo]);

  useImperativeHandle(ref, () => ({
    getScreenEl() {
      return screenRef.current;
    },
    goTo,
    goToById,
  }));

  /* Auto-screening timer (only when more than 1 featured work exists) */
  useEffect(() => {
    if (!revealed || !playing || !isActive || isBlocked || total <= 1) return;
    const t = setTimeout(() => {
      goTo(safeIdx + 1);
    }, AUTO_ADVANCE_MS);
    return () => clearTimeout(t);
  }, [revealed, playing, isActive, isBlocked, safeIdx, total, cycleKey, goTo]);

  /* Keep active 35mm filmstrip frame centered */
  useEffect(() => {
    const thumb = thumbRefs.current[safeIdx];
    const strip = stripRef.current;
    if (!thumb || !strip) return;
    const targetLeft = thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2;
    strip.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: revealed ? 'smooth' : 'auto',
    });
  }, [safeIdx, revealed, total]);

  /* Keyboard ArrowLeft / ArrowRight / Space */
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!isActive || isBlocked || !revealed || total === 0) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(safeIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(safeIdx - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, isBlocked, revealed, safeIdx, total, goTo]);

  /* Swipe / drag across cinema screen or click to inspect */
  const onPointerDown = (e) => {
    if (isBlocked || !activeItem) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      moved: 0,
      pointerId: e.pointerId,
    };
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (dist > d.moved) d.moved = dist;
  };

  const onPointerUp = (e) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (total > 1 && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) nextSlide();
      else prevSlide();
      return;
    }

    if (d.moved < 12 && activeItem) {
      onOpenWork(activeItem, screenRef.current);
    }
  };

  const ambientImg = activeItem ? activeItem.poster || (activeItem.mediaType === 'image' ? activeItem.src : '') : '';
  const reelNum = total > 0 ? String(safeIdx + 1).padStart(2, '0') : '00';
  const totalNum = String(total).padStart(2, '0');

  return (
    <section id="cinema-stage" aria-label="Cinema screening room">
      {/* Reactive color-spill glow across the dark auditorium */}
      {ambientImg && (
        <div className="cinema-ambient" aria-hidden="true">
          <img src={ambientImg} alt="" />
        </div>
      )}

      {/* Subtle volumetric projector beam from above */}
      <div className="cinema-beam" aria-hidden="true" />
      <div className="cinema-auditorium-walls" aria-hidden="true" />

      <div className="cinema-shell">
        <div className="cinema-topmeta chrome">
          <div className="cinema-tagline" aria-label="Color Is How Light Speaks">
            {HEADLINE_WORDS.map((word, i) => (
              <React.Fragment key={word}>
                {i > 0 ? ' ' : null}
                <span style={{ '--i': i }}>{word}</span>
              </React.Fragment>
            ))}
          </div>
          <div className="cinema-status">
            <span className="cinema-dot" aria-hidden="true" />
            <span>FEATURED REELS</span>
            <span className="cinema-sep" aria-hidden="true">
              /
            </span>
            <span className="cinema-counter">
              {reelNum} — {totalNum}
            </span>
          </div>
        </div>

        {/* REAL CINEMA PROSCENIUM */}
        <div className="cinema-proscenium">
          <div className="cinema-valance" aria-hidden="true" />
          <div className="cinema-curtain cinema-curtain-left" aria-hidden="true" />

          <div className="cinema-mask">
            <div
              className="cinema-screen"
              ref={screenRef}
              data-interactive={activeItem ? '' : undefined}
              role={activeItem ? 'button' : undefined}
              tabIndex={activeItem ? 0 : undefined}
              aria-label={activeItem ? `Inspect ${activeItem.title}` : 'Cinema screen'}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && activeItem) {
                  onOpenWork(activeItem, screenRef.current);
                }
              }}
            >
              {activeItem ? (
                <>
                  {/* Soft blurred backdrop inside screen so vertical/square media sits seamlessly */}
                  {ambientImg && (
                    <img
                      className="cinema-backdrop"
                      src={ambientImg}
                      alt=""
                      aria-hidden="true"
                    />
                  )}

                  {activeItem.mediaType === 'video' ? (
                    <video
                      key={`${activeItem.id}-${cycleKey}`}
                      className="cinema-img cinema-img-active cinema-media-fit"
                      src={activeItem.src}
                      poster={activeItem.poster || undefined}
                      muted
                      playsInline
                      autoPlay
                      loop
                      preload="metadata"
                    />
                  ) : (
                    <img
                      key={`${activeItem.id}-${cycleKey}`}
                      className="cinema-img cinema-img-active cinema-media-fit"
                      src={activeItem.src}
                      alt={activeItem.title}
                      decoding="async"
                    />
                  )}

                  <div className="cinema-grain" aria-hidden="true" />
                  <div className="cinema-lens" aria-hidden="true" />

                  <div className="cinema-inspect-pill" aria-hidden="true">
                    {activeItem.mediaType === 'video' ? 'Watch Full Screen' : 'Inspect Frame'}
                  </div>

                  {total > 1 && (
                    <div className="cinema-progress" aria-hidden="true">
                      <span
                        key={`prog-${safeIdx}-${cycleKey}-${playing}`}
                        className={
                          revealed && playing && isActive && !isBlocked
                            ? 'cinema-progress-fill running'
                            : 'cinema-progress-fill paused'
                        }
                        style={{ '--dur': `${AUTO_ADVANCE_MS}ms` }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="cinema-empty">
                  <div className="cinema-empty-kicker">Yousef Rashed · Colorist</div>
                  <div className="cinema-empty-title">Screening Room</div>
                  <p className="cinema-empty-sub">
                    Featured reels will appear here as soon as they are published.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="cinema-curtain cinema-curtain-right" aria-hidden="true" />

          <div className="cinema-apron" aria-hidden="true">
            {ambientImg && (
              <div className="cinema-floor-glow">
                <img src={ambientImg} alt="" />
              </div>
            )}
            <div className="cinema-apron-lip" />
            <div className="cinema-seats">
              {Array.from({ length: SEAT_COUNT }).map((_, i) => (
                <span className="seat" key={i} />
              ))}
            </div>
          </div>
        </div>

        {/* Active featured reel info + controls */}
        {activeItem && (
          <div className="cinema-bar chrome">
            <div className="cinema-info">
              <h1 className="cinema-title">{activeItem.title}</h1>
              <p className="cinema-place">
                {[activeItem.place, activeItem.category, activeItem.year]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div className="cinema-controls">
              {total > 1 && (
                <>
                  <button
                    type="button"
                    className="cinema-ctrl-btn"
                    onClick={prevSlide}
                    aria-label="Previous featured reel"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    className="cinema-ctrl-btn"
                    onClick={() => setPlaying((p) => !p)}
                    aria-label={playing ? 'Pause screening' : 'Play screening'}
                  >
                    {playing ? 'Pause' : 'Play'}
                  </button>
                </>
              )}
              <button
                type="button"
                className="cinema-ctrl-btn cinema-ctrl-primary"
                onClick={() => onOpenWork(activeItem, screenRef.current)}
              >
                {activeItem.mediaType === 'video' ? 'Watch' : 'Inspect'}
              </button>
              {total > 1 && (
                <button
                  type="button"
                  className="cinema-ctrl-btn"
                  onClick={nextSlide}
                  aria-label="Next featured reel"
                >
                  Next →
                </button>
              )}
            </div>
          </div>
        )}

        {/* 35MM FILMSTRIP — FEATURED WORKS ONLY */}
        {total > 0 && (
          <div className="filmstrip-deck chrome">
            <div
              className="filmstrip-scroll"
              ref={stripRef}
              role="tablist"
              aria-label="Featured 35mm filmstrip"
            >
              <div className="filmstrip-track">
                {items.map((item, i) => {
                  const isCurrent = i === safeIdx;
                  const frameCode = `${String(i + 1).padStart(2, '0')}A`;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Project ${item.title}`}
                      className={isCurrent ? 'film-cell active' : 'film-cell'}
                      ref={(el) => {
                        thumbRefs.current[i] = el;
                      }}
                      onClick={() => goTo(i)}
                    >
                      <span className="film-rail film-rail-top" aria-hidden="true">
                        <span className="film-edge-code">YR 35MM</span>
                        <span className="sprockets">
                          <i />
                          <i />
                          <i />
                          <i />
                        </span>
                      </span>

                      <span className="film-window">
                        {item.poster ? (
                          <img
                            src={item.poster}
                            alt={item.title}
                            loading={i > 4 ? 'lazy' : 'eager'}
                            decoding="async"
                          />
                        ) : item.mediaType === 'video' ? (
                          <video src={item.src} muted playsInline preload="metadata" />
                        ) : (
                          <img src={item.src} alt={item.title} decoding="async" />
                        )}
                        {item.mediaType === 'video' && (
                          <span className="film-vid-badge" aria-hidden="true">
                            ▶
                          </span>
                        )}
                        <span className="film-window-gloss" aria-hidden="true" />
                      </span>

                      <span className="film-rail film-rail-bot" aria-hidden="true">
                        <span className="sprockets">
                          <i />
                          <i />
                          <i />
                          <i />
                        </span>
                        <span className="film-frame-num">▲ {frameCode}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});

export default CinemaStage;
