import React from 'react';

interface Props {
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared sculpted obsidian + silver-emerald + warm solar-amber silk backdrop
 * matching the landing screen & Power Control tab.
 */
export function GlassStage({ children, className = '' }: Props) {
  return (
    <div
      className={`relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#040605] flex flex-col p-3 sm:p-4 lg:p-5 ${className}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-[30%] -left-[16%] w-[115%] h-[55%] rounded-full blur-[64px] animate-ribbon-a opacity-80"
          style={{
            background:
              'linear-gradient(105deg, rgba(226, 242, 236, 0.22) 0%, rgba(110, 231, 183, 0.18) 32%, rgba(16, 48, 39, 0.10) 62%, transparent 90%)',
          }}
        />
        <div
          className="absolute top-[24%] left-[20%] w-[60%] h-[42%] rounded-full blur-[76px] animate-ribbon-b opacity-75"
          style={{
            background:
              'radial-gradient(ellipse 65% 50% at 50% 50%, rgba(245, 158, 11, 0.24) 0%, rgba(180, 83, 9, 0.12) 48%, transparent 78%)',
          }}
        />
        <div
          className="absolute -bottom-[28%] -right-[12%] w-[90%] h-[50%] rounded-full blur-[64px] animate-ribbon-a opacity-80"
          style={{
            background:
              'linear-gradient(125deg, transparent 15%, rgba(52, 211, 153, 0.16) 50%, rgba(226, 240, 236, 0.20) 78%, transparent 98%)',
          }}
        />
      </div>

      <div className="relative z-10 flex-1 min-h-0 flex flex-col animate-stage-in">{children}</div>
    </div>
  );
}
