import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import { Modal } from '../ui/Modal';

export interface DemoVideoChapter {
  id: string;
  step: string;
  label: string;
  time: number;
  timeLabel: string;
}

export const DEMO_VIDEO_CHAPTERS: DemoVideoChapter[] = [
  { id: 'create', step: '01', label: 'Create & launch', time: 0, timeLabel: '0:00' },
  { id: 'route', step: '02', label: 'Route & explore', time: 16.5, timeLabel: '0:17' },
  { id: 'expenses', step: '03', label: 'Add expenses', time: 24.5, timeLabel: '0:25' },
  { id: 'settlement', step: '04', label: 'Balances & settle', time: 42.0, timeLabel: '0:42' },
];

interface DemoKickoffModalProps {
  open: boolean;
  onClose: () => void;
  onEnterDemo?: () => void;
  launchingDemo?: boolean;
  mode?: 'kickoff' | 'replay';
}

export function DemoKickoffModal({
  open,
  onClose,
  onEnterDemo,
  launchingDemo = false,
  mode = 'kickoff',
}: DemoKickoffModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoEnded, setVideoEnded] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrentTime(0);
    setVideoEnded(false);
    setVideoError(false);

    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay may be blocked in some browsers; native controls remain accessible.
        });
      }
    }
  }, [open]);

  const activeChapterId = useMemo(() => {
    let active = DEMO_VIDEO_CHAPTERS[0].id;
    for (const ch of DEMO_VIDEO_CHAPTERS) {
      if (currentTime >= ch.time - 0.3) {
        active = ch.id;
      }
    }
    return active;
  }, [currentTime]);

  const handleSeekChapter = (chapter: DemoVideoChapter) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = chapter.time;
    setCurrentTime(chapter.time);
    setVideoEnded(false);
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  };

  const handleReplay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    setCurrentTime(0);
    setVideoEnded(false);
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  };

  const isReplay = mode === 'replay';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Rajasthan Trip — 55s Interactive Walkthrough"
      subtitle={
        isReplay
          ? 'Jump to any section to see how routes, shared expenses, and deterministic splits work.'
          : 'Watch a quick tour of TripSplit in action, then jump straight into the live RAJ-DEMO workspace to edit stops and expenses yourself.'
      }
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* 16:9 Video Stage */}
        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-neutral-800">
          {!videoError ? (
            <video
              ref={videoRef}
              className="w-full h-full object-contain bg-slate-950"
              autoPlay
              muted
              playsInline
              controls
              preload="auto"
              poster="/assets/tripsplit-demo-poster.jpg"
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onPlay={() => setVideoEnded(false)}
              onEnded={() => setVideoEnded(true)}
              onError={() => setVideoError(true)}
            >
              <source src="/assets/tripsplit-demo-kickoff.mp4" type="video/mp4" />
              <source src="/assets/tripsplit-demo-kickoff.webm" type="video/webm" />
            </video>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-200">
              <p className="text-sm font-medium">Preview video could not be loaded in this browser.</p>
              <p className="text-xs text-slate-400 mt-1">
                You can jump directly into the live Rajasthan Trip workspace below.
              </p>
            </div>
          )}

          {/* Post-playback handoff overlay */}
          {videoEnded && !videoError && (
            <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-mono-num uppercase tracking-wider text-indigo-300 font-semibold">
                Walkthrough complete
              </p>
              <h3 className="mt-1.5 text-lg sm:text-xl font-semibold text-white">
                Now try changing anything live in RAJ-DEMO
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-300 max-w-md">
                Add new stops, log expenses with late-joiner filtering, switch traveler views, or reset the demo anytime.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {!isReplay && onEnterDemo ? (
                  <button
                    type="button"
                    onClick={onEnterDemo}
                    disabled={launchingDemo}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {launchingDemo ? 'Opening RAJ-DEMO...' : 'Try it live in Rajasthan Demo'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Back to live workspace
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-100 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Replay
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Chapter Seek Strip */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          role="group"
          aria-label="Walkthrough chapters"
        >
          {DEMO_VIDEO_CHAPTERS.map((chapter) => {
            const active = activeChapterId === chapter.id && !videoEnded;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => handleSeekChapter(chapter)}
                className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-950 dark:text-indigo-100'
                    : 'bg-slate-50 dark:bg-neutral-900/70 border-slate-200 dark:border-neutral-800 text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                  <span
                    className={
                      active
                        ? 'font-semibold text-indigo-700 dark:text-indigo-300'
                        : 'font-semibold text-slate-500 dark:text-neutral-400'
                    }
                  >
                    {chapter.step}
                  </span>
                  <span className="text-slate-500 dark:text-neutral-400">{chapter.timeLabel}</span>
                </div>
                <p className="mt-0.5 text-xs font-medium truncate flex items-center gap-1">
                  {active && <Play className="w-3 h-3 shrink-0 fill-current text-indigo-600 dark:text-indigo-400" />}
                  <span className="truncate">{chapter.label}</span>
                </p>
              </button>
            );
          })}
        </div>

        {/* Action Footer */}
        <div className="pt-3 border-t border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {!isReplay && onEnterDemo ? (
            <>
              <button
                type="button"
                onClick={onEnterDemo}
                disabled={launchingDemo}
                className="text-xs font-medium text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 transition-colors text-left whitespace-nowrap disabled:opacity-50"
              >
                Skip video &amp; open live demo directly
              </button>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onEnterDemo}
                  disabled={launchingDemo}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {launchingDemo ? 'Opening RAJ-DEMO...' : 'Try it live in Rajasthan Demo'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Everything you edit in <span className="font-mono-num font-medium text-slate-800 dark:text-neutral-200">RAJ-DEMO</span> updates live and can be reset anytime.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Back to live workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
