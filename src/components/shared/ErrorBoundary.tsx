'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  handleReload = () => {
    this.setState({ hasError: false, message: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--status-lost)]/30 bg-[var(--surface)] p-6 text-center shadow-sm"
        >
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--status-lost)]/10 text-[var(--status-lost)]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {this.props.title ?? 'Something went wrong'}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {this.props.description ??
              this.state.message ??
              'An unexpected rendering error occurred.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={this.handleReload}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Reload
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
