import { render, screen } from '@testing-library/react';
import { ExternalLink } from './ExternalLink';
import { safeUrl } from './safeUrl';

describe('ExternalLink', () => {
  it('renders https links with rel noopener noreferrer and target _blank', () => {
    render(<ExternalLink href="https://react.dev">React</ExternalLink>);
    const link = screen.getByRole('link', { name: /React/ });
    expect(link).toHaveAttribute('href', 'https://react.dev/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', '//evil.example.com', '', ' java\nscript:alert(1)'])(
    'rejects %j and renders no link',
    (href) => {
      render(<ExternalLink href={href}>Bad</ExternalLink>);
      expect(screen.queryByRole('link')).toBeNull();
      expect(screen.getByText('Bad')).toBeInTheDocument();
    },
  );

  it('allows mailto without target=_blank', () => {
    render(<ExternalLink href="mailto:buyer@example.com">Mail</ExternalLink>);
    const link = screen.getByRole('link', { name: /Mail/ });
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).not.toHaveAttribute('target');
  });

  it('safeUrl handles non-strings', () => {
    expect(safeUrl(undefined)).toBeUndefined();
    expect(safeUrl(42)).toBeUndefined();
  });
});
