import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, Plane } from 'lucide-react';
import { DisclaimerBanner } from './DisclaimerBanner';
import { ExternalLink } from './ExternalLink';
import { NAV_ITEMS, titleForPath } from './navigation';
import { useStoreNotice } from '../hooks';
import { ThemeMenu } from './ThemeMenu';
import { useFocusTrap } from './useFocusTrap';

export const GITHUB_URL = 'https://github.com/elifbguneyli/AeroTrack';
const MOBILE_QUERY = '(max-width: 899px)';

interface AppShellProps {
  /** Open alerts count for the nav badge (wired in a later task). Omit or 0 to hide. */
  alertCount?: number;
  /** True when any open alert is high severity (badge turns danger). */
  alertHasHigh?: boolean;
}

export function AppShell({ alertCount, alertHasHigh }: AppShellProps) {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const firstRender = useRef(true);

  useFocusTrap(sidebarRef, drawerOpen, { onEscape: () => setDrawerOpen(false) });

  // Close the drawer on navigation and move focus to the new page heading (keyboard/screen-reader users).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setDrawerOpen(false);
    document.querySelector<HTMLElement>('.content-col')?.scrollTo?.(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [location.pathname]);

  // Publish the banner height so the mobile drawer starts below it (banner stays visible).
  useEffect(() => {
    const banner = document.querySelector<HTMLElement>('.disclaimer-banner');
    if (!banner) return;
    const set = () => document.documentElement.style.setProperty('--banner-h', `${banner.offsetHeight}px`);
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(banner);
    return () => ro.disconnect();
  }, []);

  // Close the drawer if the viewport grows past the mobile breakpoint.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      if (!e.matches) setDrawerOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const { notice, dismiss } = useStoreNotice();
  const title = titleForPath(location.pathname);

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to main content</a>
      <DisclaimerBanner />
      <div className="app-body">
        <aside className="sidebar" id="primary-sidebar" ref={sidebarRef} data-open={drawerOpen} aria-label="Sidebar">
          <div className="sidebar-brand">
            <Plane size={22} aria-hidden="true" />
            <span className="brand-text">AeroTrack</span>
          </div>
          <nav aria-label="Primary">
            <ul>
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
                const isAlerts = to === '/alerts';
                const count = isAlerts && alertCount && alertCount > 0 ? alertCount : undefined;
                return (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/'}
                      className="nav-link"
                      title={label}
                      aria-label={count !== undefined ? `${label}, ${count} open` : label}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span className="nav-label" aria-hidden={count !== undefined ? true : undefined}>{label}</span>
                      {count !== undefined && (
                        <span className="nav-badge" data-severity={alertHasHigh ? 'high' : 'normal'} aria-hidden="true">{count}</span>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="sidebar-foot">v1 · synthetic data</div>
        </aside>
        {drawerOpen && (
          <button type="button" className="sidebar-scrim" tabIndex={-1} aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
        )}
        <div className="content-col">
          <header className="topbar">
            <button
              ref={hamburgerRef}
              type="button"
              className="icon-btn hamburger"
              aria-label="Open navigation"
              aria-expanded={drawerOpen}
              aria-controls="primary-sidebar"
              onClick={() => setDrawerOpen((o) => !o)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <span className="topbar-title" data-testid="topbar-title">{title}</span>
            <ThemeMenu />
          </header>
          {notice && (
            <div className="store-notice" role="status">
              <span>{notice.message}</span>
              <button type="button" className="btn" onClick={dismiss}>Dismiss</button>
            </div>
          )}
          <main id="main" className="main" tabIndex={-1}>
            <Outlet />
          </main>
          <footer className="app-footer">
            <Link to="/resources">Resources</Link>
            <ExternalLink href={GITHUB_URL}>GitHub</ExternalLink>
            <span>Educational prototype with synthetic demo data. Not for operational use.</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
