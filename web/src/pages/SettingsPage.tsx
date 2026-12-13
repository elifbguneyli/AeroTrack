import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/useToast';
import { useStore } from '../hooks';
import { BackupFailedError, type ImportErrorCode, type ImportResult } from '../data';
import { DISCLAIMER_TEXT } from '../domain/labels';
import { useTheme } from '../theme/useTheme';
import { errMsg } from './shared/format';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

const IMPORT_MESSAGES: Record<ImportErrorCode, string> = {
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

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error ?? new Error('The file could not be read.'));
    r.readAsText(file);
  });
}

const mb = (n: number) => `${(n / 1_048_576).toFixed(1)} MB`;

function StorageStatus() {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const canPersist = typeof storage?.persist === 'function';
  const refresh = () => {
    void storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => undefined);
    void storage?.persisted?.().then(setPersisted).catch(() => undefined);
  };
  useEffect(refresh, []); // eslint-disable-line react-hooks/exhaustive-deps
  const request = () => void storage!.persist().then((ok) => { setPersisted(ok); refresh(); }).catch(() => setPersisted(false));
  return (
    <div className="field-hint" data-testid="storage-status">
      {storage ? (
        <>
          <span>Browser storage: {usage ? `${mb(usage.used)} used${usage.quota ? ` of about ${mb(usage.quota)}` : ''}` : 'usage unavailable'}. </span>
          <span>{persisted === null ? 'Persistence status unknown.' : persisted ? 'Persistent storage granted.' : 'Storage is not persistent; the browser may clear it under pressure.'} </span>
          {canPersist && persisted !== true && (
            <button type="button" className="btn" onClick={request}>Request persistent storage</button>
          )}
        </>
      ) : (
        'Storage status is not available in this browser.'
      )}
    </div>
  );
}

export default function SettingsPage() {
  const store = useStore();
  const { notify } = useToast();
  const { preference, setPreference } = useTheme();
  const readOnly = useSyncExternalStore(store.subscribe, store.isReadOnly, store.isReadOnly);
  const [confirming, setConfirming] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; text: string } | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [readError, setReadError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(store.exportBackup(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aerotrack-backup-${store.today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify({ tone: 'success', title: 'Backup downloaded', message: a.download });
  };

  const reset = async () => {
    setConfirming(false);
    setResetError(null);
    try {
      await store.resetDemoData();
      notify({ tone: 'success', title: 'Demo data reset', message: 'The synthetic sample data was restored. A safety backup of the previous data was kept in this browser.' });
    } catch (e) {
      const msg = errMsg(e);
      if (e instanceof BackupFailedError) setResetError(msg);
      notify({ tone: 'error', title: 'Reset failed', message: msg });
    }
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportResult(null);
    setReadError(false);
    try {
      setPending({ name: file.name, text: await readFileText(file) });
    } catch {
      setReadError(true);
    }
  };

  const runImport = async () => {
    const text = pending?.text ?? '';
    setPending(null);
    const result = await store.importBackup(text);
    setImportResult(result);
    if (result.ok) notify({ tone: 'success', title: 'Backup imported', message: 'Your data was replaced by the backup.' });
    else notify({ tone: 'error', title: 'Import failed', message: IMPORT_MESSAGES[result.code] });
  };

  return (
    <>
      <PageHeader title="Settings" description="Appearance, backup and demo data." />
      <section className="card section" aria-labelledby="set-theme">
        <h2 id="set-theme">Appearance</h2>
        <fieldset className="radio-group">
          <legend>Theme</legend>
          {THEMES.map((t) => (
            <label key={t.value}>
              <input type="radio" name="theme" value={t.value} checked={preference === t.value} onChange={() => setPreference(t.value)} />
              {t.label}
            </label>
          ))}
        </fieldset>
      </section>
      <section className="card section" aria-labelledby="set-data">
        <h2 id="set-data">Demo data</h2>
        <p>All records are synthetic. They are stored only in this browser (local storage); nothing is sent to a server, and clearing browser data removes them. Data is stored unencrypted in this browser and can be changed by anyone using it; there are no accounts or approvals.</p>
        {readOnly && (
          <p className="field-hint" role="note">Data is read-only (saved by a newer version or not upgradable). Export stays available; import and reset are disabled.</p>
        )}
        <div className="action-row">
          <button type="button" className="btn" onClick={exportData}>Export backup</button>
          <button type="button" className="btn" disabled={readOnly} onClick={() => fileRef.current?.click()}>Import backup</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file" data-testid="backup-file" onChange={(e) => void onPickFile(e)} />
          <button type="button" className="btn btn-danger-outline" disabled={readOnly} onClick={() => setConfirming(true)}>Reset demo data</button>
        </div>
        <p className="field-hint">Backups are JSON files you download and keep. Import checks the file, keeps a safety copy of your current data in this browser, then replaces it.</p>
        {resetError && (
          <p role="alert" className="field-error">
            {resetError} <button type="button" className="btn" onClick={exportData}>Export backup now</button>
          </p>
        )}
        {readError && <p role="alert" className="field-error">The file could not be read. Nothing was changed. Choose the file again or try another one.</p>}
        {importResult && (
          <div role={importResult.ok ? 'status' : 'alert'} data-testid="import-result">
            {importResult.ok ? (
              <>
                <p><strong>Backup imported.</strong> {Object.entries(importResult.counts).filter(([k, n]) => k !== 'activity' && n > 0).reduce((t, [, n]) => t + n, 0)} records and {importResult.counts.activity} activity entries restored.</p>
                {importResult.droppedCount > 0 && <p>{importResult.droppedCount} invalid record(s) were skipped.</p>}
                {importResult.migrated && <p>The backup was upgraded from schema {importResult.fromSchemaVersion}.</p>}
                <p className="field-hint">{importResult.safetyBackupKey ? `Your previous data was kept as a safety backup (${importResult.safetyBackupKey}).` : 'There was no readable previous data to back up.'}</p>
              </>
            ) : (
              <p className="field-error">{IMPORT_MESSAGES[importResult.code]}</p>
            )}
          </div>
        )}
        <StorageStatus />
      </section>
      <section className="card section" aria-labelledby="set-about">
        <h2 id="set-about">About this prototype</h2>
        <p>{DISCLAIMER_TEXT}</p>
        <p>AeroTrack is a learning project. It does not issue or verify certificates and makes no airworthiness, customs or export determinations. Do not enter real company, part or personal data.</p>
      </section>
      <ConfirmDialog
        open={confirming}
        title="Reset demo data?"
        tone="danger"
        confirmLabel="Reset demo data"
        message={
          <>
            <p>All changes you made are replaced by the original synthetic sample data. A safety backup of your current data is taken first; if it cannot be taken, nothing is changed.</p>
            <p><button type="button" className="btn" onClick={exportData}>Export first</button></p>
          </>
        }
        onConfirm={() => void reset()}
        onCancel={() => setConfirming(false)}
      />
      <ConfirmDialog
        open={pending !== null}
        title="Import backup?"
        tone="danger"
        confirmLabel="Import backup"
        message={
          <>
            <p>Importing <strong>{pending?.name}</strong> replaces all current data in this browser with the contents of the file. The file is validated first and a safety backup of your current data is kept.</p>
            <p><button type="button" className="btn" onClick={exportData}>Export current data first</button></p>
          </>
        }
        onConfirm={() => void runImport()}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
