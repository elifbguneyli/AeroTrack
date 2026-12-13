import { useState, useSyncExternalStore } from 'react';
import { applyServiceWorkerUpdate, isUpdateAvailable, subscribeUpdate } from './registration';

/** Update prompt. The new version only activates when the user chooses Reload; "Later" hides it for this visit. */
export function UpdatePrompt() {
  const available = useSyncExternalStore(subscribeUpdate, isUpdateAvailable, () => false);
  const [dismissed, setDismissed] = useState(false);
  if (!available || dismissed) return null;
  return (
    <div className="update-prompt" role="status" data-testid="update-prompt">
      <span>A new version is available — Reload</span>
      <button type="button" className="btn btn-primary" onClick={applyServiceWorkerUpdate}>Reload</button>
      <button type="button" className="btn" onClick={() => setDismissed(true)}>Later</button>
    </div>
  );
}
