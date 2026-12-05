'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, X } from 'lucide-react';

export type ExportModalState =
  | { open: false }
  | {
      open: true;
      status: 'rendering';
      progress: number;
      stageLabel: string;
    }
  | {
      open: true;
      status: 'complete';
      videoUrl: string;
      downloadUrl: string;
      downloadFilename: string;
      sizeBytes: number;
      codecLabel: string;
      savedRelativePath: string | null;
    };

interface ExportModalProps {
  state: ExportModalState;
  onCancel: () => void;
  onClose: () => void;
}

export function ExportModal({ state, onCancel, onClose }: ExportModalProps) {
  return (
    <AnimatePresence>
      {state.open && (
        <motion.div
          key="export-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            key={state.status}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-[460px] rounded-2xl bg-[#0D1320] border border-slate-800 shadow-2xl p-6 flex flex-col gap-5"
          >
            {state.status === 'rendering' ? (
              <>
                <h2
                  className="text-lg font-bold text-white tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Rendering 1080×1920 Video
                </h2>

                <div className="flex flex-col gap-2.5">
                  <div className="h-2.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-[width] duration-150"
                      style={{
                        width: `${Math.max(2, Math.min(100, Math.round(state.progress * 100)))}%`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs text-slate-300 font-mono tabular-nums">
                    <span className="truncate">{state.stageLabel}</span>
                    <span className="text-slate-200 font-semibold shrink-0">
                      {Math.round(state.progress * 100)}%
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCancel}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Cancel Render
                </button>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h2
                      className="text-lg font-bold text-white tracking-tight"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Video Export Complete
                    </h2>
                    <p className="text-xs text-slate-400 font-mono tabular-nums">
                      1080×1920 · 30fps · {state.codecLabel} ·{' '}
                      {(state.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close export modal"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-col items-center gap-2">
                  <video
                    key={state.videoUrl}
                    src={state.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-[340px] sm:h-[380px] aspect-[9/16] rounded-xl border border-slate-800 bg-black object-contain shadow-lg"
                  />
                  {state.savedRelativePath && (
                    <p className="text-[11px] font-mono text-slate-400 text-center break-all">
                      Saved in {state.savedRelativePath}
                    </p>
                  )}
                </div>

                <a
                  href={state.downloadUrl}
                  download={state.downloadFilename}
                  className="w-full py-3 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download .MP4 Video
                </a>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
