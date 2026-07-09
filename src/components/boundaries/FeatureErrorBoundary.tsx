import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { ErrorState } from '../ui/ErrorState';

interface Props {
  children?: ReactNode;
  featureName?: string;
}

interface State {
  hasError: boolean;
}

export class FeatureErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`Failure in feature: ${this.props.featureName || 'unknown'}`, error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          title={`${this.props.featureName || 'Feature'} Error`}
          description="A localized component error occurred. The rest of the page remains active."
          onRetry={this.handleRetry}
        />
      );
    }

    return this.props.children;
  }
}
export default FeatureErrorBoundary;
