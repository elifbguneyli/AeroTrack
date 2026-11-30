import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/useToast';
import { useStore } from '../hooks';
import { DISCLAIMER_TEXT } from '../domain/labels';
import { useTheme } from '../theme/useTheme';
import { errMsg } from './shared/format';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

export default function SettingsPage() {
  const store = useStore();
  const { notify } = useToast();
  const { preference, setPreference } = useTheme();
  const [confirming, setConfirming] = useState(false);

  const reset = async () => {
    setConfirming(false);
    try {
      await store.resetDemoData();
      notify({ tone: 'success', title: 'Demo data reset', message: 'The synthetic sample data was restored.' });
    } catch (e) {
      notify({ tone: 'error', title: 'Reset failed', message: errMsg(e) });
    }
  };
  const exportData = () => {
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aerotrack-export-${store.today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify({ tone: 'success', title: 'Export downloaded', message: a.download });
  };

  return (
    <>
      <PageHeader title="Settings" description="Appearance and demo data." />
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
        <div className="action-row">
          <button type="button" className="btn" onClick={exportData}>Export data as JSON</button>
          <button type="button" className="btn btn-danger-outline" onClick={() => setConfirming(true)}>Reset demo data</button>
        </div>
        <p className="field-hint">Export is a download only; this prototype has no import.</p>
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
        message="All changes you made are replaced by the original synthetic sample data. This cannot be undone."
        onConfirm={() => void reset()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
