import type { ReactNode } from 'react';
import type { Store } from '../data/repository';
import { StoreContext } from './storeContext';

/**
 * Optional: provides an explicit store (tests, alternative storage). Without it the hooks use the default
 * localStorage-backed store, so mounting it in main.tsx is not required for the app to work.
 */
export function StoreProvider({ store, children }: { store: Store; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
