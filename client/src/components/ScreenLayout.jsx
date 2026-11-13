/**
 * @file Shared screen frame: title, scrolling body, and an optional footer
 * for the screen's main actions. The header always has the Sound button;
 * given the game's role list, it also has a Roles button that opens the
 * Roles sheet. Each phase has its own screen, so a phase change remounts
 * this and closes either sheet; that way nobody misses their Dawn news
 * while reading.
 *  
 * @version 1.0
 */

import { useState } from 'react';
import RolesModal from './RolesModal.jsx';
import SoundButton from './SoundButton.jsx';

/**
 * @param {object} props Props.
 * @param {string} props.title Screen title.
 * @param {string} [props.subtitle] Line under the title.
 * @param {import('react').ReactNode} props.children Screen content.
 * @param {import('react').ReactNode} [props.footer] Actions at the bottom.
 * @param {object[]|null} [props.roleList] The game's public role list;
 *   shows the Roles button when given.
 * @returns {import('react').ReactElement} The screen.
 */
export default function ScreenLayout({
  title,
  subtitle,
  children,
  footer,
  roleList = null,
}) {
  const [showRoles, setShowRoles] = useState(false);

  return (
    <main className="screen">
      <header className="screen-header">
        <div className="screen-title-row">
          <h1 className="screen-title">{title}</h1>
          <div className="screen-header-actions">
            {roleList && (
              <button
                type="button"
                className="button button-secondary button-inline"
                aria-haspopup="dialog"
                onClick={() => setShowRoles(true)}
              >
                Roles
              </button>
            )}
            <SoundButton />
          </div>
        </div>
        {subtitle && <p className="screen-subtitle">{subtitle}</p>}
      </header>
      <div className="screen-body">{children}</div>
      {footer && <footer className="screen-footer">{footer}</footer>}
      {showRoles && roleList && (
        <RolesModal roleList={roleList} onClose={() => setShowRoles(false)} />
      )}
    </main>
  );
}
