import React from 'react';
import { reminderStorage } from '../storage/reminderStorage';

interface ErrorBoundaryState {
  hasError: boolean;
  confirmReset: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    confirmReset: false,
  };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentionally do not log reminder content to the console
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, confirmReset: false });
    }
  };

  private handleResetData = async () => {
    try {
      reminderStorage.resetEverything();
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cache/storage errors during emergency reset
    }
    this.handleReload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="app-main" role="alert">
        <div className="calm-card empty-card">
          <span className="pill-badge">Something went wrong</span>
          <h1 className="section-heading">We hit an unexpected pause</h1>
          <p className="muted-text">
            Your saved reminders are still on this device. Try reloading first.
          </p>
          <div className="settings-btn-row">
            <button
              type="button"
              className="primary-btn"
              onClick={this.handleReload}
            >
              Reload
            </button>
            {!this.state.confirmReset ? (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => this.setState({ confirmReset: true })}
              >
                Reset app data
              </button>
            ) : (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void this.handleResetData()}
              >
                Confirm reset &amp; reload
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }
}
