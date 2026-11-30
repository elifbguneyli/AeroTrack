import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createStore } from '../data/store';
import { createMemoryStorage } from '../data/storage';
import { StoreProvider, useAlerts, useCollection, useDb, useRecord, useStore, useStoreNotice } from './index';

const make = (raw?: string) =>
  createStore({ storage: createMemoryStorage(raw ? { 'aerotrack:db': raw } : {}), today: () => '2026-11-30', now: () => '2026-11-30T10:00:00.000Z' });
const wrap = (store: ReturnType<typeof make>) => ({ children }: { children: ReactNode }) => <StoreProvider store={store}>{children}</StoreProvider>;

describe('hooks', () => {
  it('useCollection / useRecord / useDb / useAlerts react to writes', async () => {
    const store = make();
    const w = wrap(store);
    const col = renderHook(() => useCollection('suppliers'), { wrapper: w });
    const db = renderHook(() => useDb(), { wrapper: w });
    const alerts = renderHook(() => useAlerts(), { wrapper: w });
    const id = store.suppliers.list()[0]!.id;
    const rec = renderHook(() => useRecord('suppliers', id), { wrapper: w });
    expect(col.result.current).toHaveLength(11);
    expect(alerts.result.current.length).toBeGreaterThan(0);
    const first = col.result.current;
    await act(async () => {
      await store.suppliers.update(id, { city: 'Bonn' });
    });
    expect(rec.result.current?.city).toBe('Bonn');
    expect(col.result.current).not.toBe(first);
    expect(db.result.current.suppliers).toBe(col.result.current);
    await act(async () => {
      await store.suppliers.create({ name: 'Hook Aero Ltd (fictional)', type: 'OEM', approvalStatus: 'APPROVED', country: 'FR', contactName: 'Zoe Ray', contactEmail: 'zoe.r@example.org' });
    });
    expect(col.result.current).toHaveLength(12);
  });

  it('useRecord is undefined for unknown ids; useStore returns the provided store', () => {
    const store = make();
    expect(renderHook(() => useRecord('purchaseOrders', 'nope'), { wrapper: wrap(store) }).result.current).toBeUndefined();
    expect(renderHook(() => useStore(), { wrapper: wrap(store) }).result.current).toBe(store);
  });

  it('useStoreNotice exposes the corruption notice and dismiss', () => {
    const store = make('{broken');
    const { result } = renderHook(() => useStoreNotice(), { wrapper: wrap(store) });
    expect(result.current.notice?.kind).toBe('DATA_RESET');
    act(() => result.current.dismiss());
    expect(result.current.notice).toBeNull();
  });
});
