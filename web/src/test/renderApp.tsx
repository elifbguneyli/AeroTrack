import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { createStore } from '../data/store';
import { createMemoryStorage } from '../data/storage';
import type { Store } from '../data/repository';
import { StoreProvider } from '../hooks';

export function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** Deterministic store (memory storage, fixed today) plus the full app at `path`. */
export function renderWithStore(path: string, store: Store = makeTestStore()) {
  const utils = render(
    <StoreProvider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  );
  return { store, ...utils };
}

export function makeTestStore(): Store {
  return createStore({ storage: createMemoryStorage(), today: () => '2026-11-30', now: () => '2026-11-30T10:00:00.000Z' });
}
