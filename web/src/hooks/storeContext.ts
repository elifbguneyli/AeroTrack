import { createContext } from 'react';
import type { Store } from '../data/repository';

/** `null` = use the app-wide default store (getDefaultStore()). */
export const StoreContext = createContext<Store | null>(null);
