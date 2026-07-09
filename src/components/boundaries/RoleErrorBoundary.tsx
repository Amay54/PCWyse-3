import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Button } from '../ui/Button';
import { authService } from '@/services/api/auth';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
}

export class RoleErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Role initialization failure:', error, errorInfo);
  }

  private handleSignOut = async () => {
    try {
      await authService.signOut();
      window.location.href = '/login';
    } catch (err) {
      console.error(err);
      window.location.href = '/login';
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
          <h2 className="text-2xl font-bold text-slate-800">Portal Initialization Failed</h2>
          <p className="mt-2 text-sm text-neutral max-w-sm">
            We encountered an error setting up your dashboard portal. Please try reloading or signing in again.
          </p>
          <div className="mt-6 flex space-x-3">
            <Button onClick={() => window.location.reload()}>Reload Page</Button>
            <Button variant="outline" onClick={this.handleSignOut}>
              Sign Out
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
export default RoleErrorBoundary;
