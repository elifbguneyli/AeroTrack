import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeTestStore } from '../test/renderApp';
import { StoreProvider } from '../hooks';
import { ErrorBoundary } from './ErrorBoundary';

describe('ErrorBoundary', () => {
  it('shows a recovery screen and resets demo data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = makeTestStore();
    await store.suppliers.update(store.suppliers.list()[0]!.id, { city: 'Changed' });
    let broken = true;
    const Bomb = () => {
      if (broken) throw new Error('boom');
      return <p>recovered</p>;
    };
    render(<StoreProvider store={store}><ErrorBoundary><Bomb /></ErrorBoundary></StoreProvider>);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reset demo data' }));
    await waitFor(() => expect(screen.getByText('recovered')).toBeInTheDocument());
    expect(store.suppliers.list()[0]!.city).not.toBe('Changed');
  });
});
