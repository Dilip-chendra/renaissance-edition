import { useEffect, useRef } from 'react';
import { ClosingSection } from './components/ClosingSection';
import { EditionHeader } from './components/EditionHeader';
import {
  ASSETS,
  CAPTIONS,
  FILM_FPS,
  FILM_TOTAL_FRAMES,
  TRACK_VIEWPORTS,
  computeCaptionState,
  computeCloudParallaxVh,
  computeFilmCanvasWidth,
  computeFittedFontSize,
  computeTopMaskPercent,
  findNearestFrameIndex,
  scrollToFilmState,
} from './lib/editionLogic';
import { TrackingOverlayRenderer } from './lib/trackingOverlay';

const LOOP_LEAD_SEC = 0.75;
const LOOP_FADE_SEC = 0.6;
const BITMAP_CACHE_LIMIT = 48;

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);

  // Film layer
  const filmCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filmVideoRef = useRef<HTMLVideoElement | null>(null);

  // Hero stage & videos
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const heroVideoARef = useRef<HTMLVideoElement | null>(null);
  const heroVideoBRef = useRef<HTMLVideoElement | null>(null);
  const trackingCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Hero text layer
  const heroTextLayerRef = useRef<HTMLDivElement | null>(null);
  const heroLedeRef = useRef<HTMLParagraphElement | null>(null);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);
  const heroTitleHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const heroTitleInnerRef = useRef<HTMLSpanElement | null>(null);
  const heroTitleShiftRef = useRef<HTMLSpanElement | null>(null);

  // Captions
  const captionLayerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const captionParaRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const captionLineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const captionInnerRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const captionShiftRefs = useRef<Array<HTMLSpanElement | null>>([]);

  // Closing section clouds
  const afterSectionRef = useRef<HTMLElement | null>(null);
  const frontCloudRef = useRef<HTMLImageElement | null>(null);
  const backCloudRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isPhone =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 760;

    // Trigger intro animation after first paint (or immediately if reduced motion)
    let introRaf = 0;
    if (prefersReduced) {
      rootRef.current?.classList.add('intro-ready');
    } else {
      introRaf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          rootRef.current?.classList.add('intro-ready');
        });
      });
    }

    // ---------- 1. Fit single-line display headings on desktop (> 760px) ----------
    const fitTextLine = (
      el: HTMLElement | null,
      inner: HTMLElement | null
    ) => {
      if (!el || !inner) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw <= 760) {
        el.style.fontSize = '';
        return;
      }

      const cs = window.getComputedStyle(el);
      const padLeft = parseFloat(cs.paddingLeft) || 0;
      const padRight = parseFloat(cs.paddingRight) || 0;
      const availableWidth = el.clientWidth - padLeft - padRight;
      if (availableWidth <= 0) return;

      // Measure at a deterministic reference font size so repeat resizes stay exact
      const baseSize = vw * 0.1;
      el.style.fontSize = `${baseSize}px`;

      const range = document.createRange();
      range.selectNodeContents(inner);
      const rect = range.getBoundingClientRect();
      const measuredWidth = rect.width || inner.getBoundingClientRect().width;
      const fitted = computeFittedFontSize(baseSize, measuredWidth, availableWidth, vw, vh);
      el.style.fontSize = `${fitted}px`;
    };

    const fitAllDisplayLines = () => {
      fitTextLine(heroTitleHeadingRef.current, heroTitleInnerRef.current);
      for (let i = 0; i < CAPTIONS.length; i++) {
        fitTextLine(captionLineRefs.current[i], captionInnerRefs.current[i]);
      }
    };

    fitAllDisplayLines();
    let fontsCancelled = false;
    document.fonts?.ready.then(() => {
      if (!fontsCancelled) {
        fitAllDisplayLines();
      }
    });

    // ---------- 2. Dual-copy seamless hero loop ----------
    let activeLoopIdx: 0 | 1 = 0; // 0 = A playing on top, 1 = B
    let isCrossfading = false;
    let fadeStartTime = 0;
    const loopVideos = [heroVideoARef.current, heroVideoBRef.current];

    const startHeroLoop = () => {
      const a = loopVideos[0];
      const b = loopVideos[1];
      if (!a || !b) return;
      a.style.opacity = '1';
      a.style.zIndex = '2';
      b.style.opacity = '0';
      b.style.zIndex = '1';
      if (prefersReduced) {
        a.pause();
        b.pause();
        return;
      }
      a.play().catch(() => {});
    };
    startHeroLoop();

    const updateHeroLoop = (now: number) => {
      if (prefersReduced) return;
      const current = loopVideos[activeLoopIdx];
      const next = loopVideos[activeLoopIdx === 0 ? 1 : 0];
      if (!current || !next) return;

      if (!isCrossfading) {
        const dur = current.duration;
        if (Number.isFinite(dur) && dur > LOOP_LEAD_SEC && current.currentTime >= dur - LOOP_LEAD_SEC) {
          isCrossfading = true;
          fadeStartTime = now;
          try {
            next.currentTime = 0;
          } catch {
            // ignore seek error before ready
          }
          next.style.zIndex = '3';
          current.style.zIndex = '2';
          next.style.opacity = '0';
          next.play().catch(() => {});
        }
      } else {
        const progress = Math.min(1, (now - fadeStartTime) / (LOOP_FADE_SEC * 1000));
        next.style.opacity = String(progress);
        if (progress >= 1) {
          current.pause();
          current.style.opacity = '0';
          current.style.zIndex = '1';
          next.style.zIndex = '2';
          activeLoopIdx = activeLoopIdx === 0 ? 1 : 0;
          isCrossfading = false;
        }
      }
    };

    // ---------- 3. Tracking overlay canvas ----------
    const trackingRenderer = new TrackingOverlayRenderer();
    let lastTrackingDraw = 0;

    const resizeTrackingCanvas = () => {
      const canvas = trackingCanvasRef.current;
      const stage = heroStageRef.current;
      if (!canvas || !stage) return;
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const drawTrackingOnce = () => {
      const canvas = trackingCanvasRef.current;
      if (!canvas) return;
      resizeTrackingCanvas();
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const activeVideo = loopVideos[activeLoopIdx];
      trackingRenderer.draw(ctx, canvas.width / dpr, canvas.height / dpr, activeVideo);
      ctx.restore();
    };

    // Initial static draw once hero frame arrives (and immediately for layout)
    drawTrackingOnce();
    const onHeroData = () => {
      drawTrackingOnce();
    };
    loopVideos[0]?.addEventListener('loadeddata', onHeroData);
    loopVideos[1]?.addEventListener('loadeddata', onHeroData);

    // ---------- 4. Hidden film video frame extractor (15fps, 451 JPEG blobs @ 0.84) ----------
    const filmCanvas = filmCanvasRef.current;
    const filmCtx = filmCanvas?.getContext('2d', { alpha: false }) ?? null;
    const filmVideo = filmVideoRef.current;

    const frameBlobs = new Array<Blob | null>(FILM_TOTAL_FRAMES).fill(null);
    const framePending = new Uint8Array(FILM_TOTAL_FRAMES);
    const bitmapCache = new Map<number, ImageBitmap>();
    let framesCapturedCount = 0;
    let lastDrawnFrameIdx = -1;
    let activeDrawReq = 0;
    let captureStarted = false;
    let captureFinished = false;
    let captureTimer: number | null = null;
    let lastDisplayedTime = 0;

    const extractCanvas = document.createElement('canvas');
    extractCanvas.width = 1280;
    extractCanvas.height = 720;
    const extractCtx = extractCanvas.getContext('2d', { alpha: false });

    const paintBitmap = (bitmap: ImageBitmap) => {
      if (!filmCtx || !filmCanvas) return;
      filmCtx.drawImage(bitmap, 0, 0, filmCanvas.width, filmCanvas.height);
    };

    const showFilmFrameForTime = (timeSec: number, force = false) => {
      const targetIdx = Math.floor(timeSec * FILM_FPS);
      const nearestIdx = findNearestFrameIndex(
        (i) => frameBlobs[i] !== null,
        targetIdx,
        FILM_TOTAL_FRAMES
      );
      if (nearestIdx < 0) return;
      if (!force && nearestIdx === lastDrawnFrameIdx) return;

      const cached = bitmapCache.get(nearestIdx);
      if (cached) {
        // Refresh LRU position
        bitmapCache.delete(nearestIdx);
        bitmapCache.set(nearestIdx, cached);
        paintBitmap(cached);
        lastDrawnFrameIdx = nearestIdx;
        return;
      }

      const blob = frameBlobs[nearestIdx];
      if (!blob) return;

      const reqId = ++activeDrawReq;
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(blob)
          .then((bmp) => {
            if (bitmapCache.size >= BITMAP_CACHE_LIMIT) {
              const oldestKey = bitmapCache.keys().next().value;
              if (oldestKey !== undefined) {
                bitmapCache.get(oldestKey)?.close();
                bitmapCache.delete(oldestKey);
              }
            }
            bitmapCache.set(nearestIdx, bmp);
            if (reqId === activeDrawReq) {
              paintBitmap(bmp);
              lastDrawnFrameIdx = nearestIdx;
            }
          })
          .catch(() => {});
      } else {
        const img = new Image();
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          if (reqId === activeDrawReq && filmCtx && filmCanvas) {
            filmCtx.drawImage(img, 0, 0, filmCanvas.width, filmCanvas.height);
            lastDrawnFrameIdx = nearestIdx;
          }
          URL.revokeObjectURL(url);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      }
    };

    const captureFrameAtIndex = (index: number) => {
      if (
        !filmVideo ||
        !extractCtx ||
        index < 0 ||
        index >= FILM_TOTAL_FRAMES ||
        frameBlobs[index] !== null ||
        framePending[index] === 1 ||
        filmVideo.readyState < 2
      ) {
        return;
      }

      framePending[index] = 1;
      try {
        extractCtx.drawImage(filmVideo, 0, 0, extractCanvas.width, extractCanvas.height);

        // Paint frame 0 directly right away so the hand-over is instantaneous
        if (index === 0 && filmCtx && filmCanvas && lastDrawnFrameIdx < 0) {
          filmCtx.drawImage(extractCanvas, 0, 0, filmCanvas.width, filmCanvas.height);
          lastDrawnFrameIdx = 0;
        }

        extractCanvas.toBlob(
          (blob) => {
            framePending[index] = 0;
            if (!blob) return;
            frameBlobs[index] = blob;
            framesCapturedCount++;
            rootRef.current?.setAttribute('data-frames-ready', String(framesCapturedCount));

            // If user is waiting on or near this frame, paint immediately
            const targetIdx = Math.floor(lastDisplayedTime * FILM_FPS);
            if (
              lastDrawnFrameIdx < 0 ||
              (index <= targetIdx && index > lastDrawnFrameIdx) ||
              (lastDrawnFrameIdx > targetIdx && Math.abs(index - targetIdx) < Math.abs(lastDrawnFrameIdx - targetIdx))
            ) {
              showFilmFrameForTime(lastDisplayedTime, true);
            }
          },
          'image/jpeg',
          0.84
        );
      } catch {
        framePending[index] = 0;
      }
    };

    const onFilmLoadedData = () => {
      // Always paint frame 0 immediately when available
      captureFrameAtIndex(0);
    };
    filmVideo?.addEventListener('loadeddata', onFilmLoadedData);

    const startFilmCapture = () => {
      if (captureStarted || !filmVideo) return;
      captureStarted = true;
      filmVideo.playbackRate = 3;
      filmVideo.muted = true;
      filmVideo.play().catch(() => {
        captureStarted = false;
      });

      const captureCurrentFrame = () => {
        if (captureFinished || !filmVideo) return;
        const idx = Math.min(
          FILM_TOTAL_FRAMES - 1,
          Math.floor(filmVideo.currentTime * FILM_FPS)
        );
        captureFrameAtIndex(idx);

        if (
          filmVideo.ended ||
          (Number.isFinite(filmVideo.duration) &&
            filmVideo.currentTime >= filmVideo.duration - 0.04)
        ) {
          captureFrameAtIndex(FILM_TOTAL_FRAMES - 1);
          captureFinished = true;
          filmVideo.pause();
          if (captureTimer !== null) {
            window.clearInterval(captureTimer);
            captureTimer = null;
          }
        }
      };

      // Use requestVideoFrameCallback when supported so we capture every decoded frame
      const rvfcVideo = filmVideo as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      const scheduleRvfc = () => {
        if (captureFinished || typeof rvfcVideo.requestVideoFrameCallback !== 'function') {
          return;
        }
        rvfcVideo.requestVideoFrameCallback(() => {
          captureCurrentFrame();
          scheduleRvfc();
        });
      };
      scheduleRvfc();

      if (captureTimer === null) {
        captureTimer = window.setInterval(captureCurrentFrame, 20);
      }
    };

    // If the 3x pass ended with sparse frames (e.g. slow software decoder),
    // seek lazily only when the user stops near a gap > 0.35s so bidirectional
    // scrubbing always shows the exact scene.
    let seekInFlight = false;
    let lastSeekTargetIdx = -1;
    const ensureFrameNearTime = (timeSec: number) => {
      if (!captureFinished || !filmVideo || seekInFlight) return;
      const targetIdx = Math.min(
        FILM_TOTAL_FRAMES - 1,
        Math.max(0, Math.floor(timeSec * FILM_FPS))
      );
      if (frameBlobs[targetIdx] !== null || targetIdx === lastSeekTargetIdx) return;
      const nearestIdx = findNearestFrameIndex(
        (i) => frameBlobs[i] !== null,
        targetIdx,
        FILM_TOTAL_FRAMES
      );
      if (nearestIdx >= 0 && Math.abs(nearestIdx - targetIdx) <= 5) return;

      seekInFlight = true;
      lastSeekTargetIdx = targetIdx;
      const onSeeked = () => {
        filmVideo.removeEventListener('seeked', onSeeked);
        captureFrameAtIndex(targetIdx);
        seekInFlight = false;
      };
      filmVideo.addEventListener('seeked', onSeeked, { once: true });
      try {
        filmVideo.currentTime = Math.min(
          Math.max(0, (filmVideo.duration || 30) - 0.05),
          targetIdx / FILM_FPS
        );
      } catch {
        filmVideo.removeEventListener('seeked', onSeeked);
        seekInFlight = false;
      }
    };

    if (!isPhone) {
      startFilmCapture();
    } else {
      const onFirstTouch = () => {
        startFilmCapture();
        window.removeEventListener('touchstart', onFirstTouch);
        window.removeEventListener('pointerdown', onFirstTouch);
      };
      window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
      window.addEventListener('pointerdown', onFirstTouch, { passive: true, once: true });
    }

    // ---------- 5. Main scroll & animation loop ----------
    let displayTime = 0;
    let mainRaf = 0;

    const applyVisuals = (now: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const trackEl = trackRef.current;
      const trackHeight = trackEl ? trackEl.offsetHeight : vh * TRACK_VIEWPORTS;
      const scrollY = window.scrollY;

      const state = scrollToFilmState(scrollY, vh, trackHeight);

      // Ease displayed film time toward target by 14% per frame (instant with reduced motion)
      if (prefersReduced) {
        displayTime = state.targetFilmTime;
      } else {
        const diff = state.targetFilmTime - displayTime;
        if (Math.abs(diff) < 0.002) {
          displayTime = state.targetFilmTime;
        } else {
          displayTime += diff * 0.14;
        }
      }
      lastDisplayedTime = displayTime;

      // Update hero stage & text hand-over
      if (heroStageRef.current) {
        heroStageRef.current.style.opacity = state.heroStageOpacity.toFixed(4);
        heroStageRef.current.style.visibility = state.heroHidden ? 'hidden' : 'visible';
      }
      if (heroTextLayerRef.current) {
        heroTextLayerRef.current.style.visibility = state.heroHidden ? 'hidden' : 'visible';
      }
      if (heroLedeRef.current) {
        heroLedeRef.current.style.opacity = state.heroTextOpacity.toFixed(4);
      }
      if (scrollCueRef.current) {
        scrollCueRef.current.style.opacity = state.heroTextOpacity.toFixed(4);
      }
      if (heroTitleShiftRef.current) {
        heroTitleShiftRef.current.style.transform = `translate3d(0, ${state.heroTitleShiftPct.toFixed(2)}%, 0)`;
      }

      // Film canvas growth (0..2.4s smoothstep) & top mask shrink (0.96s..2.4s)
      if (filmCanvasRef.current) {
        const targetW = computeFilmCanvasWidth(vw, vh, displayTime);
        filmCanvasRef.current.style.width = `${targetW.toFixed(1)}px`;
        const maskPct = computeTopMaskPercent(displayTime);
        const maskValue =
          maskPct <= 0.05
            ? 'none'
            : `linear-gradient(to bottom, transparent 0%, black ${maskPct.toFixed(2)}%)`;
        filmCanvasRef.current.style.webkitMaskImage = maskValue;
        filmCanvasRef.current.style.maskImage = maskValue;
      }

      // Show nearest captured frame for current film time
      showFilmFrameForTime(displayTime);
      ensureFrameNearTime(displayTime);

      // Update 5 film-time-synchronized captions
      let activeCaptionId = '';
      for (let i = 0; i < CAPTIONS.length; i++) {
        const spec = CAPTIONS[i];
        const cState = computeCaptionState(displayTime, spec);
        const layer = captionLayerRefs.current[i];
        const para = captionParaRefs.current[i];
        const shift = captionShiftRefs.current[i];
        if (!layer || !para || !shift) continue;

        if (!cState.active) {
          layer.style.visibility = 'hidden';
          para.style.opacity = '0';
          shift.style.transform = 'translate3d(0, 105%, 0)';
        } else {
          if (cState.opacity > 0.25) activeCaptionId = spec.id;
          layer.style.visibility = 'visible';
          para.style.opacity = cState.opacity.toFixed(4);
          para.style.transform = `translate3d(0, ${((1 - cState.opacity) * 18).toFixed(1)}px, 0)`;
          shift.style.transform = `translate3d(0, ${cState.translateYPct.toFixed(2)}%, 0)`;
        }
      }

      // Cloud parallax as closing section approaches
      if (afterSectionRef.current) {
        const rect = afterSectionRef.current.getBoundingClientRect();
        const { frontOffsetVh, backOffsetVh } = computeCloudParallaxVh(rect.top, vh);
        if (frontCloudRef.current) {
          frontCloudRef.current.style.transform = `translate3d(-50%, calc(-52% + ${frontOffsetVh.toFixed(2)}vh), 0)`;
        }
        if (backCloudRef.current) {
          backCloudRef.current.style.transform = `translate3d(-50%, calc(-70% + ${backOffsetVh.toFixed(2)}vh), 0) scaleX(-1)`;
        }
      }

      // Hero loop crossfade & 40ms tracking canvas redraw while hero is visible
      if (!state.heroHidden) {
        updateHeroLoop(now);
        if (!prefersReduced && now - lastTrackingDraw >= 40) {
          trackingRenderer.tick(now);
          drawTrackingOnce();
          lastTrackingDraw = now;
        }
      }

      // Expose testable state attributes (invisible to user)
      if (rootRef.current) {
        rootRef.current.setAttribute('data-film-time', displayTime.toFixed(2));
        rootRef.current.setAttribute('data-target-time', state.targetFilmTime.toFixed(2));
        rootRef.current.setAttribute('data-active-caption', activeCaptionId);
      }

      mainRaf = requestAnimationFrame(applyVisuals);
    };

    mainRaf = requestAnimationFrame(applyVisuals);

    const onResize = () => {
      fitAllDisplayLines();
      resizeTrackingCanvas();
      if (prefersReduced) {
        drawTrackingOnce();
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      fontsCancelled = true;
      cancelAnimationFrame(introRaf);
      cancelAnimationFrame(mainRaf);
      if (captureTimer !== null) window.clearInterval(captureTimer);
      window.removeEventListener('resize', onResize);
      loopVideos[0]?.removeEventListener('loadeddata', onHeroData);
      loopVideos[1]?.removeEventListener('loadeddata', onHeroData);
      filmVideo?.removeEventListener('loadeddata', onFilmLoadedData);
      bitmapCache.forEach((bmp) => bmp.close());
      bitmapCache.clear();
    };
  }, []);

  return (
    <div
      id="top"
      ref={rootRef}
      data-film-time="0.00"
      data-target-time="0.00"
      data-frames-ready="0"
      data-active-caption=""
      style={{
        backgroundColor: 'var(--ink)',
        color: 'var(--bone)',
        minHeight: '100svh',
      }}
    >
      {/* Hidden film source video (2px, 1% opacity) used solely for 15fps canvas frame extraction */}
      <video
        ref={filmVideoRef}
        src={ASSETS.film}
        crossOrigin="anonymous"
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
        style={{
          position: 'fixed',
          left: 0,
          bottom: 0,
          width: '2px',
          height: '2px',
          opacity: 0.01,
          pointerEvents: 'none',
          zIndex: -1,
        }}
      />

      {/* 13 viewport-heights scroll track */}
      <div
        ref={trackRef}
        style={{
          position: 'relative',
          height: `calc(100svh * ${TRACK_VIEWPORTS})`,
          backgroundColor: 'var(--red)',
        }}
      >
        {/* Sticky single-viewport red screen */}
        <div
          ref={screenRef}
          style={{
            position: 'sticky',
            top: 0,
            width: '100%',
            height: '100svh',
            overflow: 'hidden',
            backgroundColor: 'var(--red)',
          }}
        >
          {/* Film canvas underneath hero stage */}
          <canvas
            ref={filmCanvasRef}
            width={1280}
            height={720}
            data-testid="film-canvas"
            className="media-stage-box film-canvas-filter hero-video-mask"
            style={{
              zIndex: 1,
              display: 'block',
            }}
          />

          {/* Hero stage: dual crossfading loop videos + tracking canvas */}
          <div
            ref={heroStageRef}
            className="media-stage-box hero-stage-filter"
            style={{
              zIndex: 2,
              willChange: 'opacity',
            }}
          >
            <video
              ref={heroVideoARef}
              src={ASSETS.heroLoop}
              crossOrigin="anonymous"
              muted
              playsInline
              preload="auto"
              aria-hidden="true"
              className="hero-video-mask"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                opacity: 1,
                zIndex: 2,
              }}
            />
            <video
              ref={heroVideoBRef}
              src={ASSETS.heroLoop}
              crossOrigin="anonymous"
              muted
              playsInline
              preload="auto"
              aria-hidden="true"
              className="hero-video-mask"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                opacity: 0,
                zIndex: 1,
              }}
            />
            <canvas
              ref={trackingCanvasRef}
              data-testid="tracking-canvas"
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: 3,
              }}
            />
          </div>

          {/* Five film-time-synchronized captions */}
          {CAPTIONS.map((caption, idx) => (
            <div
              key={caption.id}
              ref={(el) => {
                captionLayerRefs.current[idx] = el;
              }}
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 4,
                pointerEvents: 'none',
                visibility: 'hidden',
              }}
            >
              <p
                ref={(el) => {
                  captionParaRefs.current[idx] = el;
                }}
                className="edition-lede"
                style={{
                  position: 'absolute',
                  top: '96px',
                  left: 'var(--pad)',
                  maxWidth: '300px',
                  margin: 0,
                  fontSize: '16px',
                  lineHeight: 1.45,
                  color: 'var(--bone)',
                  opacity: 0,
                  willChange: 'opacity, transform',
                }}
              >
                {caption.paragraph}
              </p>

              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
              >
                <p
                  ref={(el) => {
                    captionLineRefs.current[idx] = el;
                  }}
                  className="edition-display-line caption-display-line"
                >
                  <span className="edition-clip">
                    <span
                      ref={(el) => {
                        captionShiftRefs.current[idx] = el;
                      }}
                      style={{
                        display: 'inline-block',
                        willChange: 'transform',
                        transform: 'translate3d(0, 105%, 0)',
                      }}
                    >
                      <span
                        ref={(el) => {
                          captionInnerRefs.current[idx] = el;
                        }}
                      >
                        {caption.segments.map((seg, sIdx) =>
                          seg.italic ? (
                            <em key={sIdx}>{seg.text}</em>
                          ) : (
                            <span key={sIdx}>{seg.text}</span>
                          )
                        )}
                      </span>
                    </span>
                  </span>
                </p>
              </div>
            </div>
          ))}

          {/* Hero text layer: lede, scroll cue, and massive bottom title */}
          <div
            ref={heroTextLayerRef}
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 5,
              pointerEvents: 'none',
            }}
          >
            <p
              ref={heroLedeRef}
              className="edition-lede intro-fade"
              style={{
                position: 'absolute',
                top: '96px',
                left: 'var(--pad)',
                maxWidth: '300px',
                margin: 0,
                fontSize: '16px',
                lineHeight: 1.45,
                color: 'var(--bone)',
                willChange: 'opacity',
              }}
            >
              A curated edition where old masters meet new machines. Each work is
              painted five centuries late, and right on time.
            </p>

            <div
              ref={scrollCueRef}
              className="edition-scroll-cue intro-fade"
              style={{
                position: 'absolute',
                right: 'var(--pad)',
                top: '22vh',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                willChange: 'opacity',
              }}
            >
              <span
                style={{
                  fontSize: '14px',
                  lineHeight: 1,
                  color: 'var(--bone)',
                  marginBottom: '8px',
                }}
              >
                scroll
              </span>
              <span className="scroll-cue-line" aria-hidden="true" />
            </div>

            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
              }}
            >
              <h1
                ref={heroTitleHeadingRef}
                className="edition-display-line hero-title-line"
              >
                <span className="edition-clip">
                  <span
                    ref={heroTitleShiftRef}
                    style={{
                      display: 'inline-block',
                      willChange: 'transform',
                    }}
                  >
                    <span ref={heroTitleInnerRef}>
                      <span className="hero-title-word intro-word intro-word-1">
                        The
                      </span>{' '}
                      <span className="hero-title-word intro-word intro-word-2">
                        Ren<em>ai</em>ssance
                      </span>{' '}
                      <span className="hero-title-word intro-word intro-word-3">
                        Edition
                      </span>
                    </span>
                  </span>
                </span>
              </h1>
            </div>
          </div>

          {/* Sticky header always on top inside screen */}
          <EditionHeader />
        </div>
      </div>

      {/* Closing section on red with dual cloud parallax layers */}
      <ClosingSection
        sectionRef={afterSectionRef}
        frontCloudRef={frontCloudRef}
        backCloudRef={backCloudRef}
      />
    </div>
  );
}
