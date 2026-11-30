import { render, screen } from '@testing-library/react';
import App from './App';

describe('App scaffold', () => {
  it('renders the placeholder', () => {
    render(<App />);
    expect(screen.getByRole('main')).toHaveTextContent('AeroTrack');
  });
});
