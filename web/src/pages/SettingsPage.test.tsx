import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createStore, createMemoryStorage, STORAGE_KEYS, BackupFailedError, type SafeStore, type ImportErrorCode } from '../data';
import { StoreProvider } from '../hooks';
import { DataSafetyNotice } from '../components/DataSafetyNotice';
import { renderWithStore } from '../test/renderApp';

const mk = (storage = createMemoryStorage()): SafeStore => createStore({ storage, today: () => '2026-11-30', now: () => '2026-11-30T10:00:00.000Z' });
const MESSAGES: Record<ImportErrorCode, string> = {
  TOO_LARGE: 'This file is too large to import (limit about 5 MB). Nothing was changed.',
  NOT_JSON: 'This file is not a valid JSON file. Nothing was changed.',
  BAD_ENVELOPE: 'This file is not an AeroTrack backup. Nothing was changed.',
  WRONG_KIND: 'This file is an AeroTrack file, but not a backup. Nothing was changed.',
  NEWER_SCHEMA: 'This backup was made by a newer version of AeroTrack. Reload to update, then import it again. Nothing was changed.',
  INVALID_DATA: 'The backup contains no valid AeroTrack data. Nothing was changed.',
  READ_ONLY: 'Import is disabled while data is read-only. Export a backup, reload to update, then retry. Nothing was changed.',
  BACKUP_FAILED: 'Your current data could not be backed up first, so nothing was changed. Export a backup now, free browser storage, then retry.',
  STORAGE_FAILED: 'The browser could not store the imported data (storage may be full or blocked). Nothing was changed.',
};
const pick = (text: string, name = 'backup.json') =>
  fireEvent.change(screen.getByTestId('backup-file'), { target: { files: [new File([text], name, { type: 'application/json' })] } });

describe('Settings backup and restore', () => {
  it('imports a valid backup after confirmation and shows counts and safety backup', async () => {
    const source = mk();
    const supplier = source.suppliers.list()[0]!;
    await source.suppliers.update(supplier.id, { city: 'Importville' });
    const text = JSON.stringify(source.exportBackup());
    const store = mk();
    renderWithStore('/settings', store);
    pick(text);
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByText('backup.json')).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Import backup' }));
    const result = await screen.findByTestId('import-result');
    expect(result).toHaveTextContent('Backup imported');
    expect(result).toHaveTextContent(/records and \d+ activity entries restored/);
    expect(result).toHaveTextContent(/safety backup/);
    expect(store.suppliers.list().find((s) => s.id === supplier.id)!.city).toBe('Importville');
  });

  it.each([
    ['not json {', /not a valid JSON/],
    [JSON.stringify({ hello: 'world' }), /not an AeroTrack backup|no valid/],
    [JSON.stringify({ app: 'aerotrack', kind: 'other', schemaVersion: 1, data: {} }), /not a backup/],
    [JSON.stringify({ app: 'aerotrack', kind: 'backup', schemaVersion: 999, data: {} }), /newer version/],
  ])('shows a safe message and keeps data on failure (%#)', async (text, msg) => {
    const store = mk();
    const before = store.getSnapshot();
    renderWithStore('/settings', store);
    pick(text);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Import backup' }));
    expect(await screen.findByTestId('import-result')).toHaveTextContent(msg);
    expect(store.getSnapshot()).toBe(before);
  });

  it('cancelling the import dialog changes nothing', async () => {
    const store = mk();
    const spy = vi.spyOn(store, 'importBackup');
    renderWithStore('/settings', store);
    pick('{}');
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('reset dialog offers Export first and states a backup is taken', async () => {
    renderWithStore('/settings', mk());
    await userEvent.click(screen.getByRole('button', { name: 'Reset demo data' }));
    const dlg = screen.getByRole('alertdialog');
    expect(dlg).toHaveTextContent(/safety backup/);
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(within(dlg).getByRole('button', { name: 'Export first' }));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('shows the BackupFailedError message and an export action when reset is refused', async () => {
    const store = mk();
    const before = store.getSnapshot();
    vi.spyOn(store, 'resetDemoData').mockRejectedValue(new BackupFailedError());
    renderWithStore('/settings', store);
    await userEvent.click(screen.getByRole('button', { name: 'Reset demo data' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset demo data' }));
    await waitFor(() => expect(screen.getAllByText(/could not be backed up/).length).toBeGreaterThan(0));
    const alert = (await screen.findAllByRole('alert')).find((a) => a.textContent?.includes('Export backup now'))!;
    expect(alert).toHaveTextContent(/could not be backed up/);
    expect(within(alert).getByRole('button', { name: 'Export backup now' })).toBeInTheDocument();
    expect(store.getSnapshot()).toBe(before);
  });

  it('reports unsupported storage API gracefully', () => {
    vi.stubGlobal('navigator', { ...navigator, storage: undefined });
    try {
      renderWithStore('/settings', mk());
      expect(screen.getByTestId('storage-status')).toHaveTextContent('Storage status is not available in this browser.');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(Object.entries(MESSAGES))('maps import code %s to its exact UI-safe message', async (code, expected) => {
    const store = mk();
    vi.spyOn(store, 'importBackup').mockResolvedValue({ ok: false, code: code as ImportErrorCode, message: 'RAW-INTERNAL' });
    renderWithStore('/settings', store);
    pick('{}');
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Import backup' }));
    const result = await screen.findByTestId('import-result');
    expect(result).toHaveTextContent(expected);
    expect(result.textContent).toBe(expected);
    expect(screen.queryByText(/RAW-INTERNAL/)).toBeNull();
  });

  it('shows a dedicated message when the file cannot be read', async () => {
    renderWithStore('/settings', mk());
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
      queueMicrotask(() => this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>));
    });
    pick('{}');
    expect(await screen.findByText('The file could not be read. Nothing was changed. Choose the file again or try another one.')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('Read-only data safety notice', () => {
  const newer = () => {
    const storage = createMemoryStorage();
    const raw = JSON.stringify({ schemaVersion: 999, suppliers: [] });
    storage.setItem(STORAGE_KEYS.db, raw);
    return { storage, raw };
  };

  it('shows the read-only banner, keeps export, disables import/reset, never overwrites', async () => {
    const { storage, raw } = newer();
    const store = mk(storage);
    expect(store.isReadOnly()).toBe(true);
    renderWithStore('/settings', store);
    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent(/Read-only mode/);
    expect(banner).toHaveTextContent(/Reload to update/);
    expect(within(banner).queryByRole('button', { name: 'Dismiss' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reload to update' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export backup' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Import backup' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset demo data' })).toBeDisabled();
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });

  it('banner stays shown after interaction', async () => {
    renderWithStore('/settings', mk(newer().storage));
    await userEvent.click(screen.getByRole('button', { name: 'Export backup' }));
    expect(screen.getAllByRole('alert').some((a) => /Read-only mode/.test(a.textContent ?? ''))).toBe(true);
  });

  it('shows no banner for normal data', () => {
    renderWithStore('/settings', mk());
    expect(screen.queryByText(/Read-only mode/)).toBeNull();
  });
});

describe('BACKUP_FAILED notice', () => {
  it('is an alert with an export link and a Dismiss button', async () => {
    const store = mk();
    const dismiss = vi.spyOn(store, 'dismissNotice');
    const notice = { kind: 'BACKUP_FAILED' as const, message: 'Backup failed. Export a backup now.' };
    vi.spyOn(store, 'getNotice').mockReturnValue(notice);
    render(
      <StoreProvider store={store}>
        <MemoryRouter><DataSafetyNotice /></MemoryRouter>
      </StoreProvider>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Backup failed. Export a backup now.');
    expect(within(alert).getByRole('link', { name: 'Export a backup now' })).toHaveAttribute('href', '/settings');
    await userEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }));
    expect(dismiss).toHaveBeenCalled();
  });
});
