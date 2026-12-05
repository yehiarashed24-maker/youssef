import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PROJECT_TYPES, WORK_CATEGORIES } from '../data/portfolio';

function formatEgyptWhatsApp(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return `2${digits}`;
  return digits;
}

function PageFooter({ profile, onNavigate }) {
  return (
    <footer className="page-footer">
      <span>
        {profile.name} · {profile.role} · {profile.location}
      </span>
      <button className="footer-back" type="button" onClick={() => onNavigate('cinema')}>
        ← Return to Cinema Screen
      </button>
    </footer>
  );
}

function WorkView({ works, profile, figRefs, onOpenWork, onProjectInCinema, onNavigate }) {
  const [category, setCategory] = useState('All');

  const items = works.filter(
    (item) => category === 'All' || item.category === category
  );

  return (
    <div className="page-shell page-shell-wide">
      <div className="page-top">
        <div>
          <div className="page-kicker">
            All Work · {items.length} {items.length === 1 ? 'Project' : 'Projects'}
          </div>
          <h1 className="page-title">Work</h1>
          <p className="page-lead">
            Complete portfolio of color grading work by {profile.name} — stills and video reels.
            Select any project to view it full size.
          </p>
        </div>
        <button className="back-btn" type="button" onClick={() => onNavigate('cinema')}>
          ← Back to Cinema
        </button>
      </div>

      <div className="work-filters" role="tablist" aria-label="Filter work by category">
        {WORK_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={category === cat ? 'pill active' : 'pill'}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <h2>No work published yet</h2>
          <p>
            {category === 'All'
              ? 'Projects added by Yousef Rashed will appear here.'
              : `No projects found under "${category}".`}
          </p>
        </div>
      ) : (
        <div className="work-grid">
          {items.map((item) => (
            <figure
              key={item.id}
              data-interactive
              ref={(el) => {
                if (el) figRefs.current.set(item.id, el);
                else figRefs.current.delete(item.id);
              }}
              onClick={(e) => onOpenWork(item, e.currentTarget)}
            >
              {item.mediaType === 'video' ? (
                item.poster ? (
                  <img src={item.poster} alt={item.title} loading="lazy" decoding="async" />
                ) : (
                  <video src={item.src} muted playsInline preload="metadata" />
                )
              ) : (
                <img src={item.src} alt={item.title} loading="lazy" decoding="async" />
              )}

              <div className="work-badges" aria-hidden="true">
                {item.mediaType === 'video' && <span className="work-badge">▶ Video</span>}
                {item.featured && <span className="work-badge work-badge-feat">Featured</span>}
              </div>

              <figcaption>
                <div className="work-cap-text">
                  <strong>{item.title}</strong>
                  <span>
                    {[item.category, item.year].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {item.featured && (
                  <button
                    type="button"
                    className="work-screen-btn"
                    aria-label={`Play ${item.title} on cinema screen`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onProjectInCinema(item.id);
                    }}
                  >
                    Cinema
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <PageFooter profile={profile} onNavigate={onNavigate} />
    </div>
  );
}

function AboutView({ profile, onNavigate }) {
  return (
    <div className="page-shell">
      <div className="page-top">
        <div>
          <div className="page-kicker">
            {profile.role} · {profile.location}
          </div>
          <h1 className="page-title">About Me</h1>
          <p className="page-lead">{profile.intro}</p>
        </div>
        <button className="back-btn" type="button" onClick={() => onNavigate('cinema')}>
          ← Back to Cinema
        </button>
      </div>

      <div className="about-hero">
        <div className="about-portrait">
          {profile.portraitUrl ? (
            <img src={profile.portraitUrl} alt={profile.name} decoding="async" />
          ) : (
            <div className="about-monogram" aria-hidden="true">
              <span>YR</span>
            </div>
          )}
          <div className="about-portrait-cap">
            <span>{profile.name}</span>
            <span>{profile.location}</span>
          </div>
        </div>

        <div className="about-bio">
          {profile.bio1 && <p>{profile.bio1}</p>}
          {profile.bio2 && <p>{profile.bio2}</p>}
        </div>
      </div>

      <PageFooter profile={profile} onNavigate={onNavigate} />
    </div>
  );
}

function ContactView({ profile, onNavigate }) {
  const [copiedField, setCopiedField] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [timeline, setTimeline] = useState('');
  const [brief, setBrief] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const waNumber = formatEgyptWhatsApp(profile.phone);

  const handleCopy = (value, key) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSubmitted(true);
  };

  const messageText = `Name: ${name}\nEmail: ${email}\nProject Type: ${projectType}\nDetails / Schedule: ${timeline || '-'}\n\nNotes:\n${brief}`;
  const mailtoHref = `mailto:${profile.email}?subject=${encodeURIComponent(
    `Color Grading Inquiry — ${projectType} (${name || 'New Project'})`
  )}&body=${encodeURIComponent(messageText)}`;
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    `Hello Yousef,\n\n${messageText}`
  )}`;

  return (
    <div className="page-shell">
      <div className="page-top">
        <div>
          <div className="page-kicker">
            Direct Contact · {profile.location}
          </div>
          <h1 className="page-title">Contact</h1>
          <p className="page-lead">
            Get in touch directly by phone, WhatsApp, or email for color grading inquiries across
            Egypt and remote projects.
          </p>
        </div>
        <button className="back-btn" type="button" onClick={() => onNavigate('cinema')}>
          ← Back to Cinema
        </button>
      </div>

      <div className="contact-grid">
        <div>
          <div className="contact-block">
            <div className="contact-label">Phone / WhatsApp</div>
            <a className="contact-email" href={`tel:${profile.phone}`}>
              {profile.phone}
            </a>
            <div className="contact-btn-row">
              <button
                className="copy-btn"
                type="button"
                onClick={() => handleCopy(profile.phone, 'phone')}
              >
                {copiedField === 'phone' ? 'Copied' : 'Copy Number'}
              </button>
              <a
                className="copy-btn"
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noreferrer"
                style={{ textDecoration: 'none' }}
              >
                WhatsApp
              </a>
            </div>
          </div>

          <div className="contact-block">
            <div className="contact-label">Email</div>
            <a className="contact-email contact-email-sm" href={`mailto:${profile.email}`}>
              {profile.email}
            </a>
            <div className="contact-btn-row">
              <button
                className="copy-btn"
                type="button"
                onClick={() => handleCopy(profile.email, 'email')}
              >
                {copiedField === 'email' ? 'Copied' : 'Copy Email'}
              </button>
            </div>
          </div>

          <div className="contact-block">
            <div className="contact-label">Location</div>
            <p className="contact-value">{profile.location}</p>
          </div>
        </div>

        <div>
          {submitted ? (
            <div className="form-done">
              <h3>Message Ready</h3>
              <p>
                Choose how you would like to send your {projectType.toLowerCase()} inquiry directly
                to {profile.name}:
              </p>
              <div className="form-done-actions">
                <a
                  className="submit-btn"
                  href={mailtoHref}
                  style={{
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  Send via Email
                </a>
                <a
                  className="back-btn"
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  Send via WhatsApp
                </a>
                <button
                  className="back-btn"
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setTimeline('');
                    setBrief('');
                  }}
                >
                  New Inquiry
                </button>
              </div>
            </div>
          ) : (
            <form className="inquiry-form" onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="c-name">Name</label>
                  <input
                    id="c-name"
                    type="text"
                    required
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="c-email">Email</label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    placeholder="Your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label>Project Type</label>
                <div className="pills" role="group" aria-label="Project type">
                  {PROJECT_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={projectType === type ? 'pill active' : 'pill'}
                      onClick={() => setProjectType(type)}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="c-timeline">Timeline / Format</label>
                <input
                  id="c-timeline"
                  type="text"
                  placeholder="Optional schedule or camera / delivery notes"
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="c-brief">Project Details</label>
                <textarea
                  id="c-brief"
                  placeholder="Tell Yousef about your project..."
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
              </div>

              <div className="submit-row">
                <button className="submit-btn" type="submit">
                  Prepare Message
                </button>
                <span className="form-hint">Direct to {profile.email} or WhatsApp</span>
              </div>
            </form>
          )}
        </div>
      </div>

      <PageFooter profile={profile} onNavigate={onNavigate} />
    </div>
  );
}

const PagesOverlay = forwardRef(function PagesOverlay(
  { activeView, works, profile, onOpenWork, onProjectInCinema, onNavigate },
  ref
) {
  const pageRef = useRef(null);
  const figRefs = useRef(new Map());
  const isPageView =
    activeView === 'work' || activeView === 'about' || activeView === 'contact';

  useImperativeHandle(ref, () => ({
    getWorkFigureEl(id) {
      return figRefs.current.get(id) || null;
    },
  }));

  useEffect(() => {
    if (isPageView && pageRef.current) {
      pageRef.current.scrollTop = 0;
    }
  }, [activeView, isPageView]);

  return (
    <main id="page" ref={pageRef} aria-hidden={!isPageView}>
      {activeView === 'work' && (
        <WorkView
          works={works}
          profile={profile}
          figRefs={figRefs}
          onOpenWork={onOpenWork}
          onProjectInCinema={onProjectInCinema}
          onNavigate={onNavigate}
        />
      )}
      {activeView === 'about' && (
        <AboutView profile={profile} onNavigate={onNavigate} />
      )}
      {activeView === 'contact' && (
        <ContactView profile={profile} onNavigate={onNavigate} />
      )}
    </main>
  );
});

export default PagesOverlay;
