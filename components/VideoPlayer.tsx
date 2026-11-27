"use client";

import React, { useEffect, useRef, useState } from "react";
import { Maximize, Pause, Play, Subtitles, Volume2 } from "lucide-react";
import { EcgLine } from "@/components/EcgLine";
import { useI18n } from "@/components/I18nProvider";
import { trackEvent } from "@/lib/analytics";

interface VideoPlayerProps {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  hasVideo: boolean;
  hasAudioDubAr: boolean;
  hasSubtitlesEn: boolean;
  hasSubtitlesAr: boolean;
  durationSec: number;
  buyerEmail?: string | null;
  isLoggedIn: boolean;
}

export function VideoPlayer({
  courseId,
  lessonId,
  lessonTitle,
  hasVideo,
  hasAudioDubAr,
  hasSubtitlesEn,
  hasSubtitlesAr,
  durationSec,
  buyerEmail,
  isLoggedIn,
}: VideoPlayerProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dubAudioRef = useRef<HTMLAudioElement>(null);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [subEnUrl, setSubEnUrl] = useState<string | null>(null);
  const [subArUrl, setSubArUrl] = useState<string | null>(null);
  const [dubArUrl, setDubArUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(durationSec || 60);
  const [speed, setSpeed] = useState(1);
  const [captionMode, setCaptionMode] = useState<"off" | "en" | "ar">("off");
  const [audioMode, setAudioMode] = useState<"orig" | "ar">("orig");
  const lastTrackedPct = useRef(0);
  const playTracked = useRef(false);

  useEffect(() => {
    setVideoUrl(null);
    setSubEnUrl(null);
    setSubArUrl(null);
    setDubArUrl(null);
    setPlaying(false);
    setCurrentTime(0);
    lastTrackedPct.current = 0;
    playTracked.current = false;

    if (!hasVideo) return;
    let cancelled = false;
    setLoadingUrl(true);

    const fetchSigned = (kind: string) =>
      fetch(`/api/media/signed-url?lessonId=${encodeURIComponent(lessonId)}&kind=${kind}`).then(
        async (r) => (r.ok ? ((await r.json()) as { url?: string }) : null)
      );

    fetchSigned("video")
      .then((data) => {
        if (!cancelled && data?.url) {
          setVideoUrl(data.url);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUrl(false);
      });

    if (hasSubtitlesEn) {
      fetchSigned("subtitles_en").then((d) => {
        if (!cancelled && d?.url) setSubEnUrl(d.url);
      });
    }
    if (hasSubtitlesAr) {
      fetchSigned("subtitles_ar").then((d) => {
        if (!cancelled && d?.url) setSubArUrl(d.url);
      });
    }
    if (hasAudioDubAr) {
      fetchSigned("audio_ar").then((d) => {
        if (!cancelled && d?.url) setDubArUrl(d.url);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [lessonId, hasVideo, hasSubtitlesEn, hasSubtitlesAr, hasAudioDubAr]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const tracks = vid.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      if (captionMode === "off") {
        track.mode = "disabled";
      } else if (track.language === captionMode) {
        track.mode = "showing";
      } else {
        track.mode = "disabled";
      }
    }
  }, [captionMode, subEnUrl, subArUrl]);

  useEffect(() => {
    const vid = videoRef.current;
    const dub = dubAudioRef.current;
    if (!vid) return;
    vid.playbackRate = speed;
    if (dub) {
      dub.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    const vid = videoRef.current;
    const dub = dubAudioRef.current;
    if (!vid || !dub) return;
    if (audioMode === "ar" && dubArUrl) {
      vid.muted = true;
      dub.currentTime = vid.currentTime;
      if (!vid.paused) {
        dub.play().catch(() => {});
      }
    } else {
      vid.muted = false;
      dub.pause();
    }
  }, [audioMode, dubArUrl]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      if (audioMode === "ar" && dubAudioRef.current) {
        dubAudioRef.current.currentTime = vid.currentTime;
        dubAudioRef.current.play().catch(() => {});
      }
      setPlaying(true);
      if (!playTracked.current) {
        playTracked.current = true;
        trackEvent("video_play", { lesson_id: lessonId, course_id: courseId });
      }
    } else {
      vid.pause();
      dubAudioRef.current?.pause();
      setPlaying(false);
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setCurrentTime(vid.currentTime);
    const dur = vid.duration || totalTime || 1;
    const pct = Math.min(100, Math.round((vid.currentTime / dur) * 100));

    if (isLoggedIn && pct >= lastTrackedPct.current + 25) {
      lastTrackedPct.current = pct >= 80 ? 100 : pct;
      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "video",
          courseId,
          lessonId,
          watchedPct: pct >= 80 ? 100 : pct,
        }),
      }).catch(() => {});
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = nextTime;
      if (dubAudioRef.current && audioMode === "ar") {
        dubAudioRef.current.currentTime = nextTime;
      }
      setCurrentTime(nextTime);
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const fmt = (sec: number) => {
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  };

  const availableSubModes: Array<"off" | "en" | "ar"> = [
    "off",
    ...(hasSubtitlesEn ? (["en"] as const) : []),
    ...(hasSubtitlesAr ? (["ar"] as const) : []),
  ];
  const hasAnySubtitles = hasSubtitlesEn || hasSubtitlesAr;

  const progressPct = totalTime > 0 ? Math.min(100, (currentTime / totalTime) * 100) : 0;

  return (
    <div
      id="course-video-player"
      ref={containerRef}
      className="relative aspect-video w-full overflow-hidden rounded-[18px] bg-[#0F2640] shadow-[0_8px_24px_rgba(15,38,64,0.16)] select-none"
    >
      {/* Top Overlay Header */}
      <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-b from-[#0F2640]/85 to-transparent">
        <p className="text-xs sm:text-sm font-semibold text-white truncate">
          {lessonTitle}
        </p>

        {/* CC & Audio Selector Pill (only shown when real subtitle/dub files exist) */}
        {(hasAnySubtitles || hasAudioDubAr) && (
          <div className="flex items-center gap-1.5">
            {hasAnySubtitles && (
              <div className="inline-flex items-center rounded-full bg-[#C9A84C] px-2.5 py-1 text-[11px] font-bold text-[#0F2640] gap-1.5">
                <Subtitles className="h-3.5 w-3.5" />
                <button
                  type="button"
                  onClick={() =>
                    setCaptionMode((m) => {
                      const idx = availableSubModes.indexOf(m);
                      return availableSubModes[(idx + 1) % availableSubModes.length] ?? "off";
                    })
                  }
                  title={t.course.subtitles}
                  className="cursor-pointer hover:underline"
                >
                  CC{" "}
                  {captionMode === "off"
                    ? [hasSubtitlesEn ? "EN" : "", hasSubtitlesAr ? "عربي" : ""].filter(Boolean).join(" • ")
                    : captionMode.toUpperCase()}
                </button>
              </div>
            )}

            {hasAudioDubAr && (
              <button
                type="button"
                onClick={() => setAudioMode((m) => (m === "orig" ? "ar" : "orig"))}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span>{audioMode === "ar" ? t.course.audioArabic : "EN"}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Video Element or Fallback */}
      {hasVideo && videoUrl ? (
        <>
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            preload="metadata"
            crossOrigin="anonymous"
            onClick={togglePlay}
            onLoadedMetadata={() => {
              if (videoRef.current?.duration) {
                setTotalTime(videoRef.current.duration);
              }
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => setPlaying(false)}
            className="h-full w-full object-contain cursor-pointer"
          >
            {subEnUrl && (
              <track kind="subtitles" src={subEnUrl} srcLang="en" label="English" />
            )}
            {subArUrl && (
              <track kind="subtitles" src={subArUrl} srcLang="ar" label="العربية" />
            )}
          </video>
          {dubArUrl && <audio ref={dubAudioRef} src={dubArUrl} preload="metadata" />}
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
          <EcgLine className="w-3/4 h-16 mb-4" opacity={0.5} />
          <p className="text-sm text-[#B8C6D4]">
            {loadingUrl ? "Loading video..." : t.course.noVideoYet}
          </p>
        </div>
      )}

      {/* Subtle Buyer Email Watermark Overlay */}
      {buyerEmail && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-14 right-4 z-20 rounded bg-[#0F2640]/40 px-2 py-0.5 text-[11px] font-latin text-white/40"
        >
          {buyerEmail}
        </div>
      )}

      {/* Center Play Overlay when paused */}
      {hasVideo && videoUrl && !playing && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0F2640]/20 transition hover:bg-[#0F2640]/10 cursor-pointer"
        >
          <EcgLine className="w-4/5 h-16 absolute bottom-12" opacity={0.5} />
          <span className="h-16 w-16 rounded-full bg-[#C9A84C] text-[#0F2640] flex items-center justify-center shadow-xl transition-transform hover:scale-105">
            <Play className="h-7 w-7 fill-current ml-0.5" />
          </span>
        </button>
      )}

      {/* Bottom Controls Bar */}
      <div className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-[#0F2640]/95 via-[#0F2640]/75 to-transparent px-4 pt-5 pb-3 space-y-2">
        <div className="relative flex items-center">
          <input
            type="range"
            min={0}
            max={totalTime || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            aria-label="Seek video"
            className="w-full h-1.5 appearance-none rounded-full bg-white/25 accent-[#C9A84C] cursor-pointer"
            style={{
              background: `linear-gradient(to right, #C9A84C ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
            }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-white font-latin">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
              className="hover:text-[#C9A84C] transition cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <span className="tabular-nums text-[#B8C6D4]">
              {fmt(currentTime)} / {fmt(totalTime)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label={t.course.videoSpeed}
              className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-white outline-none cursor-pointer"
            >
              <option value={0.75} className="text-[#0F2640]">0.75x</option>
              <option value={1} className="text-[#0F2640]">1x</option>
              <option value={1.25} className="text-[#0F2640]">1.25x</option>
              <option value={1.5} className="text-[#0F2640]">1.5x</option>
              <option value={2} className="text-[#0F2640]">2x</option>
            </select>

            <button
              type="button"
              onClick={handleFullscreen}
              aria-label="Fullscreen"
              className="hover:text-[#C9A84C] transition cursor-pointer"
            >
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
