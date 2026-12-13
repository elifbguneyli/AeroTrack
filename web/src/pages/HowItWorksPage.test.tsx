import { screen } from '@testing-library/react';
import { renderApp } from '../test/renderApp';
import { HOW_IT_WORKS } from '../content/howItWorks';

describe('HowItWorksPage', () => {
  it('renders sections and release notes as text', () => {
    renderApp('/how-it-works');
    expect(screen.getByRole('heading', { level: 1, name: HOW_IT_WORKS.title })).toBeInTheDocument();
    for (const s of HOW_IT_WORKS.sections) expect(screen.getByRole('heading', { level: 2, name: s.heading })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Release notes' })).toBeInTheDocument();
    expect(screen.getByText(HOW_IT_WORKS.releaseNotes[0]!.text, { exact: false })).toBeInTheDocument();
  });
});
