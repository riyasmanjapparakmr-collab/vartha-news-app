import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something went wrong while loading your reading desk.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        readable = `Could not complete ${parsed.operationType ?? 'sync'}: ${parsed.error}`;
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--t-canvas)] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[var(--t-surface)] border border-[var(--t-border)] rounded-2xl p-6 text-center">
            <div className="w-11 h-11 mx-auto mb-4 rounded-xl bg-[var(--t-danger-soft)] text-[var(--t-danger-ink)] flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-semibold text-[var(--t-ink)]">
              Unable to load Vartha
            </h1>
            <p className="mt-2 text-sm text-[var(--t-ink-muted)] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--t-accent)] text-[var(--t-accent-on)] text-sm font-medium hover:bg-[var(--t-accent-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
