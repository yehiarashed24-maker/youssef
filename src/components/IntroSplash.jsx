import React, { useEffect, useRef, useState } from 'react';
import { INTRO_VIDEO_URL } from '../data/portfolio';

export default function IntroSplash({ onRevealed }) {
  const filmRef = useRef(null);
  const [introMounted, setIntroMounted] = useState(true);
  const [introClosing, setIntroClosing] = useState(false);
  const [introGone, setIntroGone] = useState(false);
  const [noVideo, setNoVideo] = useState(false);

  const stateRef = useRef({
    revealed: false,
    revealTimer: null,
  });

  const onRevealedRef = useRef(onRevealed);
  onRevealedRef.current = onRevealed;

  const revealSite = () => {
    const st = stateRef.current;
    if (st.revealed) return;
    st.revealed = true;
    clearTimeout(st.revealTimer);

    setIntroClosing(true);
    document.body.classList.remove('locked');

    setTimeout(() => {
      onRevealedRef.current?.();
      setIntroGone(true);
      try {
        filmRef.current?.pause();
      } catch {}
      setTimeout(() => setIntroMounted(false), 500);
    }, 650);
  };

  useEffect(() => {
    const film = filmRef.current;
    const st = stateRef.current;

    const backstopReveal = setTimeout(revealSite, 14000);

    if (!film) {
      return () => clearTimeout(backstopReveal);
    }

    film.muted = true;
    film.defaultMuted = true;
    film.setAttribute('muted', '');
    film.playsInline = true;
    film.setAttribute('playsinline', '');
    film.setAttribute('webkit-playsinline', '');
    film.playbackRate = 2;

    const scheduleReveal = () => {
      if (st.revealed) return;
      const dur = isFinite(film.duration) && film.duration > 0 ? film.duration : 6;
      const remMs = Math.max(300, ((dur - film.currentTime - 0.45) / 2) * 1000);
      clearTimeout(st.revealTimer);
      st.revealTimer = setTimeout(revealSite, remMs);
    };

    const tryPlay = () => {
      if (st.revealed) return;
      film.muted = true;
      film.defaultMuted = true;
      film.playbackRate = 2;
      const p = film.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          const wake = () => {
            film.muted = true;
            film.playbackRate = 2;
            film.play().catch(() => {});
          };
          window.addEventListener('pointerdown', wake, { once: true, passive: true });
          window.addEventListener('keydown', wake, { once: true });
          window.addEventListener('touchstart', wake, { once: true, passive: true });
        });
      }
    };

    const onCanPlay = () => {
      if (film.paused && !st.revealed) tryPlay();
    };

    const onPlay = () => {
      film.playbackRate = 2;
    };

    const onPlaying = () => {
      film.playbackRate = 2;
      scheduleReveal();
    };

    const onEnded = () => {
      revealSite();
    };

    const onError = () => {
      setNoVideo(true);
      setTimeout(revealSite, 1000);
    };

    film.addEventListener('loadeddata', onCanPlay);
    film.addEventListener('canplay', onCanPlay);
    film.addEventListener('play', onPlay);
    film.addEventListener('playing', onPlaying);
    film.addEventListener('ended', onEnded);
    film.addEventListener('error', onError);

    tryPlay();

    return () => {
      clearTimeout(backstopReveal);
      clearTimeout(st.revealTimer);
      film.removeEventListener('loadeddata', onCanPlay);
      film.removeEventListener('canplay', onCanPlay);
      film.removeEventListener('play', onPlay);
      film.removeEventListener('playing', onPlaying);
      film.removeEventListener('ended', onEnded);
      film.removeEventListener('error', onError);
    };
  }, []);

  if (!introMounted) return null;

  const introClass = [
    noVideo ? 'novideo' : '',
    introClosing ? 'closing' : '',
    introGone ? 'gone' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div id="intro" className={introClass || undefined}>
      <video
        id="film"
        ref={filmRef}
        muted
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        src={INTRO_VIDEO_URL}
      />
      <div className="fallback" aria-hidden="true" />
      <div className="intro-title" aria-hidden="true">
        <div className="intro-name">Yousef Rashed</div>
        <div className="intro-role">Colorist</div>
      </div>
      <div className="veil" aria-hidden="true" />
      <button className="skip" id="skip" type="button" onClick={revealSite}>
        Skip
      </button>
    </div>
  );
}
