export const ASSETS = {
  heroLoop:
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261221_053718_ed777c2f-8f62-4310-89a4-a7ab6af6e625.mp4',
  film:
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261221_060927_773fc264-e244-4bbd-86e7-95969ef240a0.mp4',
  clouds:
    'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/351d62c3-b412-4235-94f2-2924e846d509.webp',
} as const;

export const FILM_DURATION_SEC = 30;
export const FILM_FPS = 15;
export const FILM_TOTAL_FRAMES = FILM_DURATION_SEC * FILM_FPS + 1; // 451 frames
export const FILM_GROW_END_SEC = 2.4;
export const TRACK_VIEWPORTS = 13;

export interface CaptionSpec {
  id: string;
  startSec: number;
  endSec: number;
  noExit?: boolean;
  paragraph: string;
  segments: Array<{ text: string; italic?: boolean }>;
}

export const CAPTIONS: readonly CaptionSpec[] = [
  {
    id: 'backdrop',
    startSec: 3.2,
    endSec: 8.4,
    paragraph: 'Take one step back and the red has edges. Someone hung it there.',
    segments: [{ text: 'The Backdrop' }],
  },
  {
    id: 'painter',
    startSec: 8.4,
    endSec: 13.8,
    paragraph: 'He has been at the easel since before the screen lit up. He is not finished.',
    segments: [{ text: 'The Painter' }],
  },
  {
    id: 'workshop',
    startSec: 13.8,
    endSec: 19.2,
    paragraph: 'Twelve easels, one subject. Every hand in the hall is copying the same astonishment.',
    segments: [{ text: 'The Workshop' }],
  },
  {
    id: 'doorway',
    startSec: 19.2,
    endSec: 24.6,
    paragraph: 'Leave the room and it is already a picture.',
    segments: [{ text: 'The ' }, { text: 'Doorway', italic: true }],
  },
  {
    id: 'edition',
    startSec: 24.6,
    endSec: FILM_DURATION_SEC,
    noExit: true,
    paragraph: 'Five centuries late, it hangs with the others.',
    segments: [
      { text: 'The Ren' },
      { text: 'ai', italic: true },
      { text: 'ssance Edition' },
    ],
  },
];

export interface EditorialNote {
  numeral: string;
  heading: string;
  body: string;
}

export const EDITORIAL_NOTES: readonly EditorialNote[] = [
  {
    numeral: 'I',
    heading: 'The patience is borrowed',
    body: 'Every plate starts from the rules of the workshop: one light, one subject, and nothing in the frame that has not earned its place.',
  },
  {
    numeral: 'II',
    heading: 'The speed is not',
    body: 'A machine lays in the picture in minutes. Then it is looked at, corrected and looked at again, until it holds as a painting.',
  },
  {
    numeral: 'III',
    heading: 'The hand signs it',
    body: 'Nothing joins the edition until a person has decided it is finished. That part has not changed in five hundred years.',
  },
];

export interface TrackingPoint {
  name: string;
  x: number; // normalized 0..1 of stage width
  y: number; // normalized 0..1 of stage height
  weight: number; // faces weighted 3x minor objects
}

// 13 points of interest: 3 faces, hands, laptop, armillary sphere, quill, books, atlas, scrolls, wax seal
export const TRACKING_POINTS: readonly TrackingPoint[] = [
  { name: 'Scholar Face Left', x: 0.40, y: 0.42, weight: 3 },
  { name: 'Scholar Face Center', x: 0.52, y: 0.30, weight: 3 },
  { name: 'Scholar Face Right', x: 0.60, y: 0.45, weight: 3 },
  { name: 'Hand Left', x: 0.29, y: 0.70, weight: 1 },
  { name: 'Hand Center', x: 0.54, y: 0.56, weight: 1 },
  { name: 'Hand Right', x: 0.58, y: 0.64, weight: 1 },
  { name: 'Laptop Screen', x: 0.43, y: 0.66, weight: 1 },
  { name: 'Armillary Sphere', x: 0.11, y: 0.56, weight: 1 },
  { name: 'Quill & Inkwell', x: 0.23, y: 0.68, weight: 1 },
  { name: 'Leather Books', x: 0.11, y: 0.78, weight: 1 },
  { name: 'Star Atlas', x: 0.87, y: 0.58, weight: 1 },
  { name: 'Scrolls', x: 0.86, y: 0.78, weight: 1 },
  { name: 'Wax Seal', x: 0.49, y: 0.90, weight: 1 },
];

// Fixed pairs joining box centres: 1-4, 2-7, 3-8, 5-9 (0-indexed)
export const TRACKING_PAIRS: readonly (readonly [number, number])[] = [
  [0, 3],
  [1, 6],
  [2, 7],
  [4, 8],
];

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function cubicOut(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export interface ScrollFilmState {
  heroStageOpacity: number;
  heroTextOpacity: number;
  heroTitleShiftPct: number;
  heroHidden: boolean;
  targetFilmTime: number;
}

/**
 * Maps page scroll position inside the 13*svh track to hero hand-over and film time.
 * - First 12% of a viewport fades hero stage out to reveal identical frame 0 underneath.
 * - First 55% of a viewport slides title down 110% and fades lede & scroll cue; then hides hero.
 * - From 12% of a viewport to the end of the track maps linearly to 0..30s of film.
 */
export function scrollToFilmState(
  scrollY: number,
  viewportHeight: number,
  trackHeight: number
): ScrollFilmState {
  const vh = Math.max(1, viewportHeight);
  const clampedScroll = Math.max(0, scrollY);

  const stageFadeEnd = 0.12 * vh;
  const heroFadeEnd = 0.55 * vh;

  const stageProgress = clamp(clampedScroll / stageFadeEnd, 0, 1);
  const textProgress = clamp(clampedScroll / heroFadeEnd, 0, 1);

  const maxScroll = Math.max(stageFadeEnd + 1, trackHeight - vh);
  const filmProgress = clamp((clampedScroll - stageFadeEnd) / (maxScroll - stageFadeEnd), 0, 1);

  return {
    heroStageOpacity: 1 - stageProgress,
    heroTextOpacity: 1 - textProgress,
    heroTitleShiftPct: textProgress * 110,
    heroHidden: clampedScroll >= heroFadeEnd,
    targetFilmTime: filmProgress * FILM_DURATION_SEC,
  };
}

/**
 * Computes film canvas width (px) interpolating from hero stage width
 * `max(vw, 66svh * 16/9)` to full-bleed cover `max(vw, 100svh * 16/9)`
 * during the first 2.4s of film time with smoothstep.
 */
export function computeFilmCanvasWidth(vw: number, vh: number, filmTime: number): number {
  const heroW = Math.max(vw, vh * 0.66 * (16 / 9));
  const fullW = Math.max(vw, vh * (16 / 9));
  const t = smoothstep(0, FILM_GROW_END_SEC, filmTime);
  return heroW + (fullW - heroW) * t;
}

/**
 * Top mask shrinks from 30% to 0% over the last 60% of the 2.4s grow span (0.96s .. 2.4s).
 */
export function computeTopMaskPercent(filmTime: number): number {
  const maskStart = FILM_GROW_END_SEC * 0.4; // 0.96s
  const progress = clamp((filmTime - maskStart) / (FILM_GROW_END_SEC - maskStart), 0, 1);
  return 30 * (1 - progress);
}

export interface CaptionVisualState {
  active: boolean;
  opacity: number;
  translateYPct: number;
}

/**
 * Caption enters from 6% to 22% of its window and exits from 83% to 95% (except last caption).
 */
export function computeCaptionState(filmTime: number, caption: CaptionSpec): CaptionVisualState {
  const duration = Math.max(0.001, caption.endSec - caption.startSec);
  const p = (filmTime - caption.startSec) / duration;

  if (p < 0.06) {
    return { active: false, opacity: 0, translateYPct: 105 };
  }

  if (p < 0.22) {
    const enterT = (p - 0.06) / (0.22 - 0.06);
    const eased = cubicOut(enterT);
    return { active: true, opacity: eased, translateYPct: (1 - eased) * 105 };
  }

  if (caption.noExit || p < 0.83) {
    return { active: true, opacity: 1, translateYPct: 0 };
  }

  if (p <= 0.95) {
    const exitT = (p - 0.83) / (0.95 - 0.83);
    const eased = cubicOut(exitT);
    return { active: true, opacity: 1 - eased, translateYPct: eased * 105 };
  }

  return { active: false, opacity: 0, translateYPct: 105 };
}

/**
 * Finds the nearest stored frame index at or before targetIndex.
 * If none exist at or before targetIndex, returns the closest available index.
 */
export function findNearestFrameIndex(
  hasFrame: (index: number) => boolean,
  targetIndex: number,
  totalFrames: number = FILM_TOTAL_FRAMES
): number {
  const clamped = clamp(Math.floor(targetIndex), 0, totalFrames - 1);
  for (let i = clamped; i >= 0; i--) {
    if (hasFrame(i)) return i;
  }
  for (let i = clamped + 1; i < totalFrames; i++) {
    if (hasFrame(i)) return i;
  }
  return -1;
}

/**
 * Picks a weighted random point index, avoiding points already occupied by other boxes.
 */
export function pickNextTrackingPoint(
  occupiedIndices: ReadonlySet<number>,
  points: readonly TrackingPoint[] = TRACKING_POINTS,
  rand: () => number = Math.random
): number {
  const candidates: Array<{ index: number; weight: number }> = [];
  for (let i = 0; i < points.length; i++) {
    if (!occupiedIndices.has(i)) {
      candidates.push({ index: i, weight: points[i].weight });
    }
  }
  const pool =
    candidates.length > 0
      ? candidates
      : points.map((pt, index) => ({ index, weight: pt.weight }));

  const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
  let r = rand() * totalWeight;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item.index;
  }
  return pool[pool.length - 1].index;
}

/**
 * Computes fitted single-line font size so measured text spans available width,
 * capped at min(19% of vw, 34% of vh).
 */
export function computeFittedFontSize(
  baseFontSize: number,
  measuredWidth: number,
  availableWidth: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  if (measuredWidth <= 0 || availableWidth <= 0 || baseFontSize <= 0) {
    return baseFontSize;
  }
  const scaled = baseFontSize * (availableWidth / measuredWidth);
  const cap = Math.min(viewportWidth * 0.19, viewportHeight * 0.34);
  return Math.min(scaled, cap);
}

/**
 * Computes vertical cloud drift offsets (in vh) for front (9vh) and back (22vh)
 * per viewport of distance from the top edge of the closing section.
 */
export function computeCloudParallaxVh(sectionTopPx: number, viewportHeight: number): {
  frontOffsetVh: number;
  backOffsetVh: number;
} {
  const vh = Math.max(1, viewportHeight);
  const distanceInViewports = clamp(sectionTopPx / vh, -1, 1.5);
  return {
    frontOffsetVh: distanceInViewports * 9,
    backOffsetVh: distanceInViewports * 22,
  };
}
