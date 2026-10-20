/**
 * @file Shared screen frame: title, scrolling body, and an optional footer
 * for the screen's main actions.
 * @author Kevin Tran
 * @version 1.0
 */

/**
 * @param {object} props Props.
 * @param {string} props.title Screen title.
 * @param {string} [props.subtitle] Line under the title.
 * @param {import('react').ReactNode} props.children Screen content.
 * @param {import('react').ReactNode} [props.footer] Actions at the bottom.
 * @returns {import('react').ReactElement} The screen.
 */
export default function ScreenLayout({ title, subtitle, children, footer }) {
  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">{title}</h1>
        {subtitle && <p className="screen-subtitle">{subtitle}</p>}
      </header>
      <div className="screen-body">{children}</div>
      {footer && <footer className="screen-footer">{footer}</footer>}
    </main>
  );
}
