import { useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '@/lib/supabase';

/** Telegram-style round video note: no bubble, no native controls,
 *  tap to play/pause (with a fading pause icon), interactive progress
 *  ring for seeking while paused. Mobile-safe: always plays inline. */
export default function VideoBubble({ url, duration, mine }: { url: string; duration: number; mine: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ringRef = useRef<SVGSVGElement>(null);
  const seekingRef = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showPauseFlash, setShowPauseFlash] = useState(false);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
      setShowPauseFlash(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setShowPauseFlash(false), 500);
    }
  };

  const seekFromEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const v = videoRef.current;
    const ring = ringRef.current;
    if (!v || !ring || !v.duration || v.duration <= 0) return;
    const rect = ring.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
    const fraction = ((angle + 360) % 360) / 360;
    v.currentTime = fraction * v.duration;
    setProgress(fraction);
  };

  void mine;
  const R = 118;
  const C = 2 * Math.PI * R;

  return (
    <div className="relative mb-1.5 will-change-transform" onClick={toggle}>
      <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden relative z-0 bg-transparent">
        <video
          ref={videoRef}
          src={url}
          playsInline
          muted={false}
          preload="metadata"
          disablePictureInPicture
          controlsList="nodownload nofullscreen noremoteplayback"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={() => {
            if (seekingRef.current) return;
            const v = videoRef.current;
            if (v && v.duration > 0) setProgress(v.currentTime / v.duration);
          }}
          className="w-full h-full object-cover"
          {...({ 'webkit-playsinline': 'true', 'x5-playsinline': 'true' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
        />
        {(!playing || showPauseFlash) && (
          <span className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${showPauseFlash && playing ? 'opacity-100' : ''}`}>
            <span className="w-14 h-14 rounded-full bg-black/50 flex items-center justify-center">
              {playing && showPauseFlash ? (
                <Pause className="w-7 h-7 text-white fill-white" />
              ) : (
                !playing && <Play className="w-7 h-7 text-white fill-white ml-1" />
              )}
            </span>
          </span>
        )}
      </div>
      <svg
        ref={ringRef}
        viewBox="0 0 260 260"
        className={`absolute inset-0 w-full h-full -rotate-90 ${playing ? 'pointer-events-none' : 'cursor-pointer touch-none'}`}
        onPointerDown={(e) => {
          if (playing) return;
          e.stopPropagation();
          seekingRef.current = true;
          seekFromEvent(e);
        }}
        onPointerMove={(e) => {
          if (playing || !seekingRef.current) return;
          seekFromEvent(e);
        }}
        onPointerUp={() => {
          seekingRef.current = false;
        }}
        onPointerLeave={() => {
          seekingRef.current = false;
        }}
      >
        <circle cx="130" cy="130" r={R} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="4" />
        <circle
          cx="130"
          cy="130"
          r={R}
          fill="none"
          stroke="#22D3EE"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
        />
      </svg>
      <span className="absolute -bottom-1 right-2 rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] font-medium text-white/90">
        {formatDuration(duration || videoRef.current?.duration || 0)}
      </span>
    </div>
  );
}
