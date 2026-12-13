import { useContext, useSyncExternalStore } from 'react';
import { getDefaultStore } from '../data/store';
import type { SafeStore } from '../data/store';
import type { StoreNotice } from '../data/persistence';
import type { Alert, CollectionName, DbState, EntityOf, IsoDate } from '../domain/types';
import { StoreContext } from './storeContext';

/** The store from <StoreProvider> or the default localStorage-backed store. Use for writes (store.purchaseOrders.create...). */
export function useStore(): SafeStore {
  // createStore() always returns a SafeStore (Store + StoreSafetyApi); the context type stays `Store` so existing providers/tests compile.
  return (useContext(StoreContext) ?? getDefaultStore()) as SafeStore;
}

/** Whole immutable snapshot (new reference after every change). */
export function useDb(): DbState {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** One collection, stable reference until that collection changes. */
export function useCollection<K extends CollectionName>(name: K): readonly EntityOf<K>[] {
  const store = useStore();
  const get = () => store.getSnapshot()[name] as unknown as readonly EntityOf<K>[];
  return useSyncExternalStore(store.subscribe, get, get);
}

/** One record by id (undefined when missing or deleted). */
export function useRecord<K extends CollectionName>(name: K, id: string | undefined): EntityOf<K> | undefined {
  const store = useStore();
  const get = () =>
    id === undefined ? undefined : ((store.getSnapshot()[name] as unknown as EntityOf<K>[]).find((r) => r.id === id) as EntityOf<K> | undefined);
  return useSyncExternalStore(store.subscribe, get, get);
}

/** Derived alerts (V1-AL-01..09), sorted severity then due date. Stable reference per snapshot. */
export function useAlerts(): Alert[] {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getAlerts, store.getAlerts);
}

/** Load / storage notice (corruption reset, dropped records, storage unavailable) and a dismiss function. */
export function useStoreNotice(): { notice: StoreNotice | null; dismiss: () => void } {
  const store = useStore();
  const notice = useSyncExternalStore(store.subscribe, store.getNotice, store.getNotice);
  return { notice, dismiss: store.dismissNotice };
}

/** Local calendar date used by the store (YYYY-MM-DD). */
export function useToday(): IsoDate {
  const store = useStore();
  return store.today();
}
