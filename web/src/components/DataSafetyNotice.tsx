import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useStore, useStoreNotice } from '../hooks';

/**
 * Banner for local-data safety states (ADR-0013 D1): read-only (newer schema or failed migration), backup failure,
 * external change ignored, plus the other load notices. Read-only and backup-failure banners cannot be dismissed
 * while the condition holds. Wording is neutral; no data is changed by this component.
 */
export function DataSafetyNotice() {
  const store = useStore();
  const { notice, dismiss } = useStoreNotice();
  const readOnly = useSyncExternalStore(store.subscribe, store.isReadOnly, store.isReadOnly);

  if (!notice && !readOnly) return null;
  const kind = notice?.kind;
  const migrationFailed = kind === 'MIGRATION_FAILED';

  if (readOnly) {
    return (
      <div className="store-notice" role="alert" data-kind={kind ?? 'READ_ONLY_NEWER_SCHEMA'}>
        <span>
          <strong>Read-only mode.</strong>{' '}
          {notice?.message ?? 'Stored data was saved by a newer version of AeroTrack. Changes are disabled and nothing is overwritten.'}{' '}
          {migrationFailed ? 'Export a backup now and report the problem.' : 'Reload to update to the latest version.'}{' '}
          <Link to="/settings">Export a backup in Settings</Link>.
        </span>
        {!migrationFailed && (
          <button type="button" className="btn" onClick={() => window.location.reload()}>Reload to update</button>
        )}
      </div>
    );
  }
  if (!notice) return null;
  if (kind === 'BACKUP_FAILED') {
    return (
      <div className="store-notice" role="alert" data-kind={kind}>
        <span>
          {notice.message} <Link to="/settings">Export a backup now</Link>.
        </span>
        <button type="button" className="btn" onClick={dismiss}>Dismiss</button>
      </div>
    );
  }
  return (
    <div className="store-notice" role="status" data-kind={kind}>
      <span>{notice.message}</span>
      <button type="button" className="btn" onClick={dismiss}>Dismiss</button>
    </div>
  );
}
