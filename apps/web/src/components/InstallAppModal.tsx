import React from 'react';
import { CheckCircle2, Download, Laptop, Share, Smartphone, X } from 'lucide-react';

interface Props {
  open: boolean;
  isIos: boolean;
  canNativeInstall: boolean;
  onNativeInstall: () => Promise<void>;
  onClose: () => void;
}

export function InstallAppModal({
  open,
  isIos,
  canNativeInstall,
  onNativeInstall,
  onClose,
}: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl sg-card-elevated">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#090C0B] border border-white/[0.10] flex items-center justify-center">
              <Download className="h-4 w-4 text-[#34D399]" />
            </div>
            <div>
              <h2 className="text-sm font-medium text-white">Install SinagGrid PH App</h2>
              <p className="font-mono text-[10px] text-[#7C8883]">STANDALONE DESKTOP &amp; MOBILE APP</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#7C8883] hover:text-white cursor-pointer"
            aria-label="Close install dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {canNativeInstall ? (
            <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/[0.06] p-4 space-y-3">
              <p className="text-[#D4DFDA] leading-relaxed">
                Your device supports 1-click native installation. SinagGrid PH will appear as a standalone app with its own icon, fullscreen window, and automatic updates.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await onNativeInstall();
                  onClose();
                }}
                className="w-full rounded-xl bg-white hover:bg-[#E6ECE9] py-2.5 px-4 text-xs font-semibold text-[#090C0B] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Install Now
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {isIos ? (
                <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-white font-medium">
                    <Smartphone className="h-4 w-4 text-[#34D399]" />
                    <span>iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="space-y-1.5 text-[#9AA8A2] list-decimal list-inside leading-relaxed">
                    <li>
                      Tap the <Share className="inline h-3.5 w-3.5 text-white mx-0.5" /> <span className="text-white">Share</span> button at the bottom of Safari.
                    </li>
                    <li>
                      Scroll down and tap <span className="text-white">Add to Home Screen</span>.
                    </li>
                    <li>
                      Tap <span className="text-white">Add</span> — SinagGrid PH launches fullscreen like a native app.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-white font-medium">
                      <Laptop className="h-4 w-4 text-[#34D399]" />
                      <span>Windows Laptop (Chrome / Edge)</span>
                    </div>
                    <p className="text-[#9AA8A2] leading-relaxed">
                      Open the live HTTPS link (<span className="font-mono text-white">sinaggrid-ph.onrender.com</span>), then click the <span className="text-white">Install</span> icon in the right side of the address bar (or Menu <span className="text-white">⋮ → Cast, save, and share → Install SinagGrid PH</span>).
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-[#090C0B] p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-white font-medium">
                      <Smartphone className="h-4 w-4 text-[#34D399]" />
                      <span>Android Phone (Chrome)</span>
                    </div>
                    <p className="text-[#9AA8A2] leading-relaxed">
                      Open <span className="font-mono text-white">sinaggrid-ph.onrender.com</span> in Chrome, tap <span className="text-white">⋮ Menu → Install app</span> (or <span className="text-white">Add to Home screen</span>).
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono text-[10px] text-[#7C8883]">
            <div className="rounded-lg border border-white/[0.06] bg-[#090C0B] py-2 px-1.5 flex flex-col items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
              <span>App Icon</span>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#090C0B] py-2 px-1.5 flex flex-col items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
              <span>Fullscreen</span>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-[#090C0B] py-2 px-1.5 flex flex-col items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
              <span>Auto Update</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
