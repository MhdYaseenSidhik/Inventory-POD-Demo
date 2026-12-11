import { Component, type ReactNode } from 'react';
import { ErrorState } from './States';

export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (this.state.err) return <ErrorState message={this.state.err.message} onRetry={() => this.setState({ err: null })} />;
    return this.props.children;
  }
}
