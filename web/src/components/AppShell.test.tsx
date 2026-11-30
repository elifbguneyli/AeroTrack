import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { DISCLAIMER_TEXT } from './DisclaimerBanner';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('AppShell', () => {
  it('renders the exact non-dismissible disclaimer banner as a note', () => {
    renderApp('/');
    expect(DISCLAIMER_TEXT).toBe(
      'Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.',
    );
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent(DISCLAIMER_TEXT);
    expect(within(note).queryByRole('button')).toBeNull();
  });

  it('shows the banner on every route including 404', () => {
    renderApp('/does-not-exist');
    expect(screen.getByRole('note')).toHaveTextContent('Educational prototype');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });

  it('has all primary navigation links with the right targets', () => {
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    const expected: Record<string, string> = {
      Dashboard: '/', Procurement: '/procurement', 'Spare Parts': '/parts', Repairs: '/repairs', Logistics: '/logistics',
      Suppliers: '/suppliers', Alerts: '/alerts', Resources: '/resources', Settings: '/settings',
    };
    for (const [name, href] of Object.entries(expected)) {
      expect(within(nav).getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('href', href);
    }
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  it('navigates and updates the page heading', async () => {
    renderApp('/');
    await userEvent.click(screen.getByRole('link', { name: 'Repairs' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Repairs' })).toBeInTheDocument();
  });

  it('footer links to Resources and GitHub safely', () => {
    renderApp('/');
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Resources' })).toHaveAttribute('href', '/resources');
    const gh = within(footer).getByRole('link', { name: /GitHub/ });
    expect(gh).toHaveAttribute('href', 'https://github.com/elifbguneyli/AeroTrack');
    expect(gh).toHaveAttribute('rel', 'noopener noreferrer');
    expect(gh).toHaveAttribute('target', '_blank');
  });

  it('opens the drawer with the hamburger and closes on Escape, returning focus', async () => {
    renderApp('/');
    const burger = screen.getByRole('button', { name: 'Open navigation' });
    await userEvent.click(burger);
    expect(burger).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(burger).toHaveAttribute('aria-expanded', 'false');
    expect(burger).toHaveFocus();
  });

  it('switching theme updates data-theme and persists', async () => {
    renderApp('/');
    await userEvent.click(screen.getByRole('button', { name: /Theme/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('aerotrack:theme')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: /Theme/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Light' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('aerotrack:theme')).toBe('light');
  });

  it('restores a stored theme on load', () => {
    localStorage.setItem('aerotrack:theme', 'dark');
    renderApp('/');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});
