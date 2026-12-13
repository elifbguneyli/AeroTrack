import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdatePrompt } from './UpdatePrompt';
import { PRODUCTION_HOSTNAME, setUpdateAvailable, shouldRegisterServiceWorker } from './registration';

describe('service worker registration guard', () => {
  it('registers on the production hostname', () => {
    expect(shouldRegisterServiceWorker(PRODUCTION_HOSTNAME, false)).toBe(true);
  });
  it.each(['localhost', '127.0.0.1', 'deploy-preview-12--aerotrack-v2.netlify.app', 'aerotrack-mro.netlify.app', 'evil.example.com'])(
    'does not register on %s without the build flag',
    (host) => expect(shouldRegisterServiceWorker(host, false)).toBe(false),
  );
  it('registers anywhere under the explicit build flag', () => {
    expect(shouldRegisterServiceWorker('localhost', true)).toBe(true);
  });
});

describe('UpdatePrompt', () => {
  afterEach(() => act(() => setUpdateAvailable(null)));

  it('renders nothing until an update is waiting', () => {
    render(<UpdatePrompt />);
    expect(screen.queryByTestId('update-prompt')).toBeNull();
  });

  it('shows the prompt and applies the update only when Reload is chosen', async () => {
    const apply = vi.fn();
    render(<UpdatePrompt />);
    act(() => setUpdateAvailable(apply));
    expect(screen.getByTestId('update-prompt')).toHaveTextContent('A new version is available — Reload');
    expect(apply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(apply).toHaveBeenCalledOnce();
  });

  it('Later hides the prompt without updating', async () => {
    const apply = vi.fn();
    render(<UpdatePrompt />);
    act(() => setUpdateAvailable(apply));
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByTestId('update-prompt')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });
});
