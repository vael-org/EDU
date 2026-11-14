'use client';
import type Hls from 'hls.js';
import { Captions, Gauge } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export interface VideoPlayerProps {
  src: string;
  subtitles?: { language: string; label: string; url: string }[];
  startAt?: number;
  /** Anti-piracy: the viewer's email/ID drifts across the frame. */
  watermark?: string;
  labels?: { speed: string; subtitles: string; off: string };
  onProgress?: (positionSec: number, durationSec: number) => void;
  onEnded?: () => void;
  autoPlay?: boolean;
  className?: string;
}

/**
 * HLS player: native HLS on Safari/iOS, hls.js elsewhere (adaptive bitrate, so slow
 * connections drop to 360p instead of stalling). Speed 0.5×–2×, VTT subtitles, resume.
 */
export function VideoPlayer({ src, subtitles = [], startAt = 0, watermark, labels = { speed: 'Speed', subtitles: 'Subtitles', off: 'Off' }, onProgress, onEnded, autoPlay, className }: VideoPlayerProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);
  const [track, setTrack] = useState<string>('off');
  const [error, setError] = useState(false);
  const lastReport = useRef(0);
  const cb = useRef({ onProgress, onEnded });
  cb.current = { onProgress, onEnded };

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: Hls | null = null;
    setError(false);
    const seek = () => {
      if (startAt > 5 && video.duration && startAt < video.duration - 5) video.currentTime = startAt;
    };
    video.addEventListener('loadedmetadata', seek, { once: true });

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else {
      void import('hls.js').then(({ default: HlsCtor }) => {
        if (!HlsCtor.isSupported()) {
          video.src = src;
          return;
        }
        hls = new HlsCtor({ capLevelToPlayerSize: true, maxBufferLength: 30, renderTextTracksNatively: true });
        hls.on(HlsCtor.Events.ERROR, (_e, data) => {
          if (data.fatal) setError(true);
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      });
    }
    return () => {
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, startAt]);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const tracks = ref.current?.textTracks;
    if (!tracks) return;
    for (const t of Array.from(tracks)) {
      if (t.kind === 'subtitles' || t.kind === 'captions') t.mode = t.language === track ? 'showing' : 'disabled';
    }
  }, [track, subtitles]);

  const report = (force = false) => {
    const v = ref.current;
    if (!v || !v.duration || !Number.isFinite(v.duration)) return;
    const now = Date.now();
    if (!force && now - lastReport.current < 15_000) return;
    lastReport.current = now;
    cb.current.onProgress?.(Math.floor(v.currentTime), Math.floor(v.duration));
  };

  return (
    <div className={cn('overflow-hidden rounded-xl bg-black', className)}>
      <div className="relative aspect-video w-full select-none" onContextMenu={(e) => e.preventDefault()}>
        <video
          ref={ref}
          className="h-full w-full"
          controls
          playsInline
          autoPlay={autoPlay}
          crossOrigin="anonymous"
          controlsList="nodownload"
          onTimeUpdate={() => report()}
          onPause={() => report(true)}
          onEnded={() => {
            report(true);
            cb.current.onEnded?.();
          }}
        >
          {subtitles.map((s) => (
            <track key={s.language} kind="subtitles" src={s.url} srcLang={s.language} label={s.label} />
          ))}
        </video>
        {watermark && (
          <span aria-hidden className="pointer-events-none absolute left-[8%] top-[10%] animate-[drift_40s_linear_infinite] text-xs font-medium text-white/30 mix-blend-difference">
            {watermark}
          </span>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center text-sm text-white">
            The video could not be loaded. Check your connection and try again.
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-white/10 bg-zinc-950 px-4 py-2 text-xs text-zinc-300">
        <div className="flex items-center gap-1.5" role="group" aria-label={labels.speed}>
          <Gauge className="h-3.5 w-3.5" aria-hidden />
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={cn('rounded px-1.5 py-0.5 tabular-nums transition-colors hover:bg-white/10', speed === s && 'bg-white/15 font-semibold text-white')}
            >
              {s}×
            </button>
          ))}
        </div>
        {subtitles.length > 0 && (
          <label className="flex items-center gap-1.5">
            <Captions className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">{labels.subtitles}</span>
            <select value={track} onChange={(e) => setTrack(e.target.value)} className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-200 focus:outline-none focus:ring-1 focus:ring-white/40">
              <option value="off">{labels.subtitles}: {labels.off}</option>
              {subtitles.map((s) => <option key={s.language} value={s.language}>{s.label}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
