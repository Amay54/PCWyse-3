import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Button } from '../ui/Button';
import { monitoringEngine } from '@/services/monitoringEngine';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class GlobalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught global error:', error, errorInfo);
    monitoringEngine.captureException(error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
          <div className="text-danger h-16 w-16 flex items-center justify-center bg-danger-light rounded-full border border-danger/20 mb-6">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">System Error</h1>
          <p className="mt-2 text-sm text-neutral max-w-md">
            An unexpected error has occurred and halted the application. 
          </p>
          
          {this.state.error && (
            <div className="mt-4 max-w-lg bg-slate-100 rounded-md border p-3 text-left font-mono text-xs text-slate-700 overflow-auto max-h-40">
              {this.state.error.toString()}
            </div>
          )}
          
          <div className="mt-6 flex space-x-3">
            <Button onClick={this.handleReset}>Reload Application</Button>
            <a href="mailto:support@pcwyse.com">
              <Button variant="outline">Contact Support</Button>
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
export default GlobalErrorBoundary;
