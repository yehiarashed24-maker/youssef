import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PROFILE } from './data/portfolio';
import { fetchPortfolio } from './utils/portfolioStore';
import CinemaStage from './components/CinemaStage';
import PagesOverlay from './components/PagesOverlay';
import AdminPage from './components/AdminPage';
import Lightbox from './components/Lightbox';
import Menu from './components/Menu';
import IntroSplash from './components/IntroSplash';
import CustomCursor from './components/CustomCursor';

const HASH_TO_VIEW = {
  '#work': 'work',
  '#about': 'about',
  '#contact': 'contact',
  '#admin': 'admin',
};

const VIEW_TO_HASH = {
  cinema: '',
  work: '#work',
  about: '#about',
  contact: '#contact',
  admin: '#admin',
};

function getViewFromHash() {
  return HASH_TO_VIEW[window.location.hash] || 'cinema';
}

export default function App() {
  const cinemaRef = useRef(null);
  const pagesRef = useRef(null);
  const lightboxRef = useRef(null);
  const lastSourceElRef = useRef(null);

  const initialView = useMemo(() => getViewFromHash(), []);
  const skipIntroInitially = initialView === 'admin';

  const [view, setView] = useState(initialView);
  const [menuOpen, setMenuOpen] = useState(false);
  const [litOpen, setLitOpen] = useState(false);
  const [revealed, setRevealed] = useState(skipIntroInitially);
  const [works, setWorks] = useState([]);
  const [profile, setProfile] = useState(DEFAULT_PROFILE);

  const reloadData = useCallback(async () => {
    const { works: nextWorks, profile: nextProfile } = await fetchPortfolio(DEFAULT_PROFILE);
    setWorks(nextWorks);
    setProfile(nextProfile);
  }, []);

  useEffect(() => {
    reloadData();
  }, [reloadData]);

  /* Home Cinema shows ONLY featured works */
  const featuredWorks = useMemo(
    () => works.filter((w) => w.featured),
    [works]
  );

  /* Sync body classes & document overflow */
  useEffect(() => {
    const body = document.body;
    const isPage = view === 'work' || view === 'about' || view === 'contact';
    const isAdmin = view === 'admin';

    if (skipIntroInitially) {
      body.classList.remove('locked');
    }

    body.classList.toggle('revealed', revealed);
    body.classList.toggle('pageview', isPage);
    body.classList.toggle('adminview', isAdmin);
    body.classList.toggle('lit', litOpen);
    body.classList.toggle('menu-open', menuOpen);

    document.documentElement.style.overflow = 'hidden';
  }, [revealed, view, litOpen, menuOpen, skipIntroInitially]);

  /* Browser Back / Forward hash sync */
  useEffect(() => {
    const onHashChange = () => {
      const next = getViewFromHash();
      setView(next);
      setMenuOpen(false);
      if (next === 'admin') setRevealed(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((nextView) => {
    setView(nextView);
    setMenuOpen(false);
    const targetHash = VIEW_TO_HASH[nextView] ?? '';
    if (window.location.hash !== targetHash) {
      if (targetHash) {
        window.history.pushState(null, '', targetHash);
      } else {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, []);

  const handleOpenWork = useCallback((workItem, sourceEl) => {
    lastSourceElRef.current = sourceEl || null;
    document.body.classList.add('lit');
    setLitOpen(true);
    lightboxRef.current?.open(workItem, sourceEl);
  }, []);

  const handleBeforeCloseLit = useCallback(() => {
    document.body.classList.remove('lit');
    setLitOpen(false);
  }, []);

  const handleProjectInCinema = useCallback(
    (workId) => {
      cinemaRef.current?.goToById(workId);
      navigateTo('cinema');
    },
    [navigateTo]
  );

  const getLightboxTargetEl = useCallback(
    (workId) => {
      if (view === 'work') return pagesRef.current?.getWorkFigureEl(workId) || null;
      if (view === 'cinema') return cinemaRef.current?.getScreenEl() || null;
      return lastSourceElRef.current || null;
    },
    [view]
  );

  const handleWordmarkClick = useCallback(
    (e) => {
      e.preventDefault();
      if (litOpen) lightboxRef.current?.close();
      if (menuOpen) setMenuOpen(false);
      if (view !== 'cinema') navigateTo('cinema');
    },
    [litOpen, menuOpen, view, navigateTo]
  );

  /* Keyboard Escape hierarchy: lightbox -> menu -> page -> cinema */
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (litOpen) {
        lightboxRef.current?.close();
      } else if (menuOpen) {
        setMenuOpen(false);
      } else if (view !== 'cinema' && view !== 'admin') {
        navigateTo('cinema');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [litOpen, menuOpen, view, navigateTo]);

  return (
    <>
      <CinemaStage
        ref={cinemaRef}
        items={featuredWorks}
        revealed={revealed}
        isActive={view === 'cinema'}
        isBlocked={litOpen || menuOpen}
        onOpenWork={handleOpenWork}
      />

      <div className="vig" aria-hidden="true" />

      <PagesOverlay
        ref={pagesRef}
        activeView={view}
        works={works}
        profile={profile}
        onOpenWork={handleOpenWork}
        onProjectInCinema={handleProjectInCinema}
        onNavigate={navigateTo}
      />

      <AdminPage
        open={view === 'admin'}
        works={works}
        profile={profile}
        onReloadData={reloadData}
        onNavigate={navigateTo}
      />

      <header className="chrome">
        <a
          className="wordmark"
          href="#"
          aria-label={profile.name}
          onClick={handleWordmarkClick}
        >
          Yousef<em>Rashed</em>
        </a>
        <div className="header-right">
          {view !== 'contact' && (
            <button
              type="button"
              className="header-cta"
              onClick={() => navigateTo('contact')}
            >
              Contact Us
            </button>
          )}
          <button
            id="menuBtn"
            className="menu-btn"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="menu-label">Menu</span>
            <span className="bars" aria-hidden="true">
              <i />
              <i />
            </span>
          </button>
        </div>
      </header>

      <Menu
        open={menuOpen}
        activeView={view}
        profile={profile}
        onNavigate={navigateTo}
      />

      <Lightbox
        ref={lightboxRef}
        isOpen={litOpen}
        onBeforeClose={handleBeforeCloseLit}
        getTargetEl={getLightboxTargetEl}
      />

      {!skipIntroInitially && <IntroSplash onRevealed={() => setRevealed(true)} />}

      <CustomCursor />
    </>
  );
}
