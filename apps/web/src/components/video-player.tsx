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
  // The resume point only matters when the video loads. Kept out of the load effect's dependencies, so a
  // change of it (e.g. the lesson completing mid-playback) doesn't reload the video.
  const resumeAt = useRef(startAt);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: Hls | null = null;
    // hls.js loads asynchronously: if this effect is cleaned up first (React strict mode mounts twice
    // in development, or the source changes), the late import must not attach a second player.
    let cancelled = false;
    setError(false);
    const startAt = resumeAt.current;
    const seek = () => {
      if (startAt > 5 && video.duration && startAt < video.duration - 5) video.currentTime = startAt;
    };
    video.addEventListener('loadedmetadata', seek, { once: true });

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else {
      void import('hls.js').then(({ default: HlsCtor }) => {
        if (cancelled) return;
        if (!HlsCtor.isSupported()) {
          video.src = src;
          return;
        }
        hls = new HlsCtor({ capLevelToPlayerSize: true, maxBufferLength: 30, renderTextTracksNatively: true });
        hls.on(HlsCtor.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          console.error(`Video playback failed (hls.js ${data.type}: ${data.details})`);
          setError(true);
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      });
    }
    return () => {
      cancelled = true;
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [src]);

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

  /** Last position reached by playing (not by seeking); null until playback starts. */
  const played = useRef<number | null>(null);

  const report = (force = false, positionSec?: number) => {
    const v = ref.current;
    if (!v || !v.duration || !Number.isFinite(v.duration)) return;
    const now = Date.now();
    if (!force && now - lastReport.current < 15_000) return;
    lastReport.current = now;
    cb.current.onProgress?.(Math.floor(positionSec ?? v.currentTime), Math.floor(v.duration));
  };

  // The server only counts forward movement that fits the time elapsed, so a seek earns nothing.
  // Report where playback was just before a seek (so the part watched counts) and where it landed
  // (so watching from there counts from the next report on).
  const onSeeking = () => {
    if (played.current !== null) report(true, played.current);
  };
  const onSeeked = () => {
    if (played.current !== null) report(true);
    played.current = ref.current?.currentTime ?? null;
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
          onTimeUpdate={() => {
            const v = ref.current;
            if (v && !v.seeking && !v.paused) played.current = v.currentTime;
            report();
          }}
          onSeeking={onSeeking}
          onSeeked={onSeeked}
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
