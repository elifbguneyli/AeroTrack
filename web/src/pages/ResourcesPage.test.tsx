import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/renderApp';

describe('ResourcesPage', () => {
  it('groups resources under headings', () => {
    renderApp('/resources');
    for (const name of ['Libraries', 'Research sources', 'Project', 'Assignment guide']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
  });

  it('every external link opens safely in a new tab', () => {
    renderApp('/resources');
    const main = screen.getByRole('main');
    const external = within(main).getAllByRole('link');
    expect(external.length).toBeGreaterThan(20);
    for (const link of external) {
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
  });

  it('includes the required official URLs', () => {
    renderApp('/resources');
    const hrefs = within(screen.getByRole('main')).getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('https://react.dev/');
    expect(hrefs).toContain('https://github.com/elifbguneyli/AeroTrack');
    expect(hrefs).toContain('https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ');
    expect(hrefs).toContain('https://ataebiz.org/spec-2000/');
  });
});
