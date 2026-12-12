import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[SinagGrid UI Boundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090C0B] text-[#F2F5F4] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.10] bg-[#111514] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center">
                <ShieldAlert className="h-4.5 w-4.5 text-red-400" />
              </div>
              <div>
                <h1 className="text-sm font-medium text-white">SinagGrid PH Recovery Mode</h1>
                <p className="font-mono text-[10px] text-[#7C8883]">FAIL-SAFE INTERFACE GUARD</p>
              </div>
            </div>
            <p className="text-xs text-[#9AA8A2] leading-relaxed">
              The dashboard caught an unexpected error to prevent data loss. Your microgrid hardware and database remain safely running.
            </p>
            <div className="rounded-xl bg-[#090C0B] border border-white/[0.08] px-3 py-2 font-mono text-[10.5px] text-red-300 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full rounded-xl bg-white hover:bg-[#E6ECE9] py-2.5 px-4 text-xs font-semibold text-[#090C0B] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload SinagGrid Console
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
