import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Placeholder } from './Placeholder.tsx';

interface NodeBoundaryProps {
  readonly component: string;
  readonly children: ReactNode;
}

interface NodeBoundaryState {
  readonly error: Error | undefined;
}

/**
 * Catches an error that one node throws while it renders, and shows a Placeholder instead.
 * React has error boundaries only as class components.
 */
export class NodeBoundary extends Component<NodeBoundaryProps, NodeBoundaryState> {
  override state: NodeBoundaryState = { error: undefined };

  static getDerivedStateFromError(error: Error): NodeBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`TreeRenderer: ${this.props.component} failed to render.`, error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (error !== undefined)
      return <Placeholder component={this.props.component} reasons={[error.message]} />;
    return this.props.children;
  }
}
