import React from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { STORAGE_KEY } from '../domain/storage';
import { Button, Card } from './ui';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected display error.' };
  }

  private exportRawSnapshot = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) ?? '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bunkly-recovery-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Ignore if storage is inaccessible
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--text)]">
        <Card className="max-w-md w-full p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-lg font-bold">Something went wrong</h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your attendance data is still safe on this device. You can reload Bunkly or download a raw backup first.
            </p>
            <p className="text-[11px] font-mono-num text-[var(--text-muted)] pt-1 break-words">
              {this.state.message}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => window.location.reload()}>
              <RotateCcw className="h-4 w-4" />
              Reload app
            </Button>
            <Button variant="secondary" onClick={this.exportRawSnapshot}>
              <Download className="h-4 w-4" />
              Download raw backup
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
