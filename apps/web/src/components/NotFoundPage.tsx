import React from 'react';
import { ArrowLeft, Compass } from 'lucide-react';

interface Props {
  pathname: string;
  onReturnHome: () => void;
}

/** Branded 404 fallback page for unrecognized client routes. */
export function NotFoundPage({ pathname, onReturnHome }: Props) {
  return (
    <div className="min-h-[100dvh] bg-[#090C0B] text-[#F2F5F4] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl sg-card-elevated p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-2xl border border-[#34D399]/30 bg-[#34D399]/10 flex items-center justify-center text-[#34D399]">
          <Compass className="h-6 w-6" />
        </div>

        <div className="space-y-2">
          <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#34D399]">
            Error 404 · Route Offline
          </div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Page Not Found
          </h1>
          <p className="text-sm text-[#9AA8A2] leading-relaxed">
            The path <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-xs text-white">{pathname}</code> does not exist in SinagGrid PH.
          </p>
        </div>

        <button
          type="button"
          onClick={onReturnHome}
          className="w-full rounded-xl bg-white hover:bg-[#E6ECE9] py-2.5 px-4 text-sm font-medium text-[#090C0B] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to SinagGrid PH</span>
        </button>

        <div className="pt-2 border-t border-white/[0.08] flex items-center justify-center gap-4 text-xs text-[#8C9892]">
          <a href="/privacy" className="hover:text-white transition-colors">
            Privacy Policy
          </a>
          <span aria-hidden="true">·</span>
          <a href="/terms" className="hover:text-white transition-colors">
            Terms of Service
          </a>
        </div>
      </div>
    </div>
  );
}
