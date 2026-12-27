import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPTIONS,
  FILM_DURATION_SEC,
  FILM_GROW_END_SEC,
  TRACKING_POINTS,
  computeCaptionState,
  computeCloudParallaxVh,
  computeFilmCanvasWidth,
  computeFittedFontSize,
  computeTopMaskPercent,
  findNearestFrameIndex,
  pickNextTrackingPoint,
  scrollToFilmState,
  smoothstep,
} from './editionLogic';

test('smoothstep clamps and eases smoothly between edges', () => {
  assert.equal(smoothstep(0, 1, -0.5), 0);
  assert.equal(smoothstep(0, 1, 0), 0);
  assert.equal(smoothstep(0, 1, 0.5), 0.5);
  assert.equal(smoothstep(0, 1, 1), 1);
  assert.equal(smoothstep(0, 1, 2), 1);
});

test('scrollToFilmState handles hero hand-over and linear film mapping', () => {
  const vh = 1000;
  const trackHeight = 13 * vh; // 13000px

  const start = scrollToFilmState(0, vh, trackHeight);
  assert.equal(start.heroStageOpacity, 1);
  assert.equal(start.heroTextOpacity, 1);
  assert.equal(start.heroTitleShiftPct, 0);
  assert.equal(start.heroHidden, false);
  assert.equal(start.targetFilmTime, 0);

  const stageDone = scrollToFilmState(120, vh, trackHeight);
  assert.equal(stageDone.heroStageOpacity, 0);
  assert.equal(stageDone.targetFilmTime, 0);
  assert.equal(stageDone.heroHidden, false);

  const textDone = scrollToFilmState(550, vh, trackHeight);
  assert.equal(textDone.heroTextOpacity, 0);
  assert.ok(Math.abs(textDone.heroTitleShiftPct - 110) < 0.001);
  assert.equal(textDone.heroHidden, true);

  const end = scrollToFilmState(trackHeight - vh, vh, trackHeight);
  assert.equal(end.targetFilmTime, FILM_DURATION_SEC);
});

test('computeFilmCanvasWidth interpolates from hero width to full cover over 2.4s', () => {
  const vw = 1440;
  const vh = 900;
  const heroExpected = Math.max(vw, vh * 0.66 * (16 / 9));
  const fullExpected = Math.max(vw, vh * (16 / 9));

  assert.equal(computeFilmCanvasWidth(vw, vh, 0), heroExpected);
  assert.equal(computeFilmCanvasWidth(vw, vh, FILM_GROW_END_SEC), fullExpected);
  const mid = computeFilmCanvasWidth(vw, vh, FILM_GROW_END_SEC / 2);
  assert.ok(Math.abs(mid - (heroExpected + fullExpected) / 2) < 0.01);
});

test('computeTopMaskPercent stays 30% until 40% of 2.4s then shrinks to 0', () => {
  assert.equal(computeTopMaskPercent(0), 30);
  assert.equal(computeTopMaskPercent(FILM_GROW_END_SEC * 0.4), 30);
  assert.ok(Math.abs(computeTopMaskPercent(FILM_GROW_END_SEC * 0.7) - 15) < 0.01);
  assert.equal(computeTopMaskPercent(FILM_GROW_END_SEC), 0);
  assert.equal(computeTopMaskPercent(10), 0);
});

test('computeCaptionState enters, holds, exits, and keeps final caption visible', () => {
  const first = CAPTIONS[0]; // 3.2..8.4
  assert.equal(computeCaptionState(3.2, first).active, false);
  const midFirst = computeCaptionState(5.8, first);
  assert.equal(midFirst.active, true);
  assert.equal(midFirst.opacity, 1);
  assert.equal(midFirst.translateYPct, 0);
  assert.equal(computeCaptionState(8.3, first).active, false);

  const last = CAPTIONS[CAPTIONS.length - 1];
  const endLast = computeCaptionState(FILM_DURATION_SEC, last);
  assert.equal(endLast.active, true);
  assert.equal(endLast.opacity, 1);
  assert.equal(endLast.translateYPct, 0);
});

test('findNearestFrameIndex prefers frame at or before target, else closest after', () => {
  const stored = new Set([0, 5, 10, 20]);
  const has = (i: number) => stored.has(i);
  assert.equal(findNearestFrameIndex(has, 12, 30), 10);
  assert.equal(findNearestFrameIndex(has, 10, 30), 10);
  assert.equal(findNearestFrameIndex(has, 25, 30), 20);

  const delayed = new Set([7, 12]);
  assert.equal(findNearestFrameIndex((i) => delayed.has(i), 2, 30), 7);
  assert.equal(findNearestFrameIndex(() => false, 2, 30), -1);
});

test('pickNextTrackingPoint avoids occupied indices and respects 3x face weight', () => {
  const occupied = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  for (let k = 0; k < 20; k++) {
    const picked = pickNextTrackingPoint(occupied, TRACKING_POINTS, () => k / 20);
    assert.equal(occupied.has(picked), false);
  }
  // With deterministic low rand, faces dominate early cumulative weight
  const lowPicked = pickNextTrackingPoint(new Set(), TRACKING_POINTS, () => 0.05);
  assert.equal(TRACKING_POINTS[lowPicked].weight, 3);
});

test('computeFittedFontSize caps at min(19% vw, 34% vh)', () => {
  const vw = 1440;
  const vh = 900;
  const cap = Math.min(vw * 0.19, vh * 0.34); // 273.6
  assert.equal(computeFittedFontSize(100, 200, 1200, vw, vh), cap);
  assert.equal(computeFittedFontSize(100, 1000, 1200, vw, vh), 120);
});

test('computeCloudParallaxVh drifts front 9vh and back 22vh per viewport', () => {
  const result = computeCloudParallaxVh(900, 900);
  assert.equal(result.frontOffsetVh, 9);
  assert.equal(result.backOffsetVh, 22);
});
