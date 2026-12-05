import React from 'react';

const MENU_ITEMS = [
  { key: 'work', href: '#work', label: 'Work' },
  { key: 'about', href: '#about', label: 'About Me' },
  { key: 'contact', href: '#contact', label: 'Contact' },
];

export default function Menu({ open, activeView, profile, onNavigate }) {
  return (
    <div id="menu" aria-hidden={!open}>
      <nav aria-label="Primary">
        {MENU_ITEMS.map((item) => (
          <a
            key={item.key}
            href={item.href}
            className={activeView === item.key ? 'active' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(item.key);
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <div className="addr">
        {profile.location}
        <br />
        {profile.phone} · {profile.email}
      </div>
    </div>
  );
}
