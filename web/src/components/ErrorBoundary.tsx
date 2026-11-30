import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { useStore } from '../hooks';

function RecoveryScreen({ onRecovered }: { onRecovered: () => void }) {
  const store = useStore();
  const [failed, setFailed] = useState(false);
  const reset = async () => {
    try {
      await store.resetDemoData();
      onRecovered();
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="card section" role="alert" style={{ margin: '2rem auto', maxWidth: 560 }}>
      <h1>Something went wrong</h1>
      <p>The page hit an unexpected error. You can reload, or reset the demo data if stored data may be the cause. Resetting replaces your changes with the synthetic sample data.</p>
      {failed && <p className="danger-text">Reset failed. Reload the page and try again.</p>}
      <div className="action-row">
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        <button type="button" className="btn btn-danger-outline" onClick={() => void reset()}>Reset demo data</button>
      </div>
    </div>
  );
}

interface State {
  failed: boolean;
}

/** Top-level boundary: a render error shows a recovery screen instead of a blank page (S-01). */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }
  render() {
    if (this.state.failed) return <RecoveryScreen onRecovered={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
