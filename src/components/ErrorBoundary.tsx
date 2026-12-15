import { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  label?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep diagnostic visible in dev console without polluting UI
    console.error(
      `[FOCUS ErrorBoundary${this.props.label ? `:${this.props.label}` : ''}]`,
      error,
      info.componentStack
    );
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="focus-canvas flex min-h-[100dvh] items-center justify-center px-4 py-10">
          <div className="glass-surface w-full max-w-md rounded-[26px] p-7 text-center">
            <p className="text-xs font-medium tracking-wide text-[#0D6E8D] dark:text-[#69C8E8]">
              Recovery Mode
            </p>
            <h1 className="mt-2 font-display text-xl font-semibold text-[#17191F] dark:text-[#F5F6F8]">
              Something interrupted the view
            </h1>
            <p className="mt-2 text-sm text-[#474D5C] dark:text-[#A6ADBB]">
              Your saved focus sessions and preferences remain safe in local storage.
            </p>
            {this.state.errorMessage && (
              <p className="mt-3 rounded-xl border border-[#17191F]/10 bg-black/[0.03] px-3 py-2 font-mono-tabular text-xs text-[#474D5C] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#A6ADBB]">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleRetry}
              className="depth-btn-primary mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.985]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Restore FOCUS</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
