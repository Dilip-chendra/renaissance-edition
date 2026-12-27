import {
  TRACKING_PAIRS,
  TRACKING_POINTS,
  clamp,
  pickNextTrackingPoint,
} from './editionLogic';

export interface TrackingBox {
  pointIndex: number;
  xNorm: number; // jittered center x (0..1)
  yNorm: number; // jittered center y (0..1)
  scaleFactor: number; // 0.8..1.25
  sizePct: number; // 0.04..0.05 of stage width
  label: string; // random 0.3..2.6 to 4 decimals
  nextHopAt: number; // ms timestamp
}

const BOX_COUNT = 9;

function formatLabel(): string {
  const val = 0.3 + Math.random() * 2.3;
  return val.toFixed(4);
}

function jitterPoint(pointIndex: number): { xNorm: number; yNorm: number } {
  const pt = TRACKING_POINTS[pointIndex] ?? TRACKING_POINTS[0];
  const jx = (Math.random() - 0.5) * 0.028; // ±1.4%
  const jy = (Math.random() - 0.5) * 0.04; // ±2.0%
  return {
    xNorm: clamp(pt.x + jx, 0.04, 0.96),
    yNorm: clamp(pt.y + jy, 0.08, 0.92),
  };
}

function randomHopDelay(): number {
  return 350 + Math.random() * 1150; // 350–1500ms
}

export class TrackingOverlayRenderer {
  private boxes: TrackingBox[] = [];
  private sampleCanvas: HTMLCanvasElement;
  private sampleCtx: CanvasRenderingContext2D | null;

  constructor() {
    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = 5;
    this.sampleCanvas.height = 5;
    this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: false });
    this.initBoxes(performance.now());
  }

  private initBoxes(now: number): void {
    const occupied = new Set<number>();
    this.boxes = [];
    for (let i = 0; i < BOX_COUNT; i++) {
      const pointIndex = pickNextTrackingPoint(occupied);
      occupied.add(pointIndex);
      const { xNorm, yNorm } = jitterPoint(pointIndex);
      this.boxes.push({
        pointIndex,
        xNorm,
        yNorm,
        sizePct: 0.04 + Math.random() * 0.01,
        scaleFactor: 0.8 + Math.random() * 0.45,
        label: formatLabel(),
        nextHopAt: now + randomHopDelay(),
      });
    }
  }

  public tick(now: number): void {
    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      if (now >= box.nextHopAt) {
        const occupied = new Set<number>();
        for (let j = 0; j < this.boxes.length; j++) {
          if (j !== i) occupied.add(this.boxes[j].pointIndex);
        }
        const nextIdx = pickNextTrackingPoint(occupied);
        const { xNorm, yNorm } = jitterPoint(nextIdx);
        box.pointIndex = nextIdx;
        box.xNorm = xNorm;
        box.yNorm = yNorm;
        box.sizePct = 0.04 + Math.random() * 0.01;
        box.scaleFactor = 0.8 + Math.random() * 0.45;
        box.label = formatLabel();
        box.nextHopAt = now + randomHopDelay();
      }
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    videoEl: HTMLVideoElement | null
  ): void {
    if (canvasWidth <= 0 || canvasHeight <= 0) return;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const hasVideoFrame =
      !!videoEl &&
      videoEl.readyState >= 2 &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0;

    // Precompute screen-space box rectangles
    const rects = this.boxes.map((box) => {
      const side = Math.max(34, canvasWidth * box.sizePct * box.scaleFactor);
      const cx = box.xNorm * canvasWidth;
      const cy = box.yNorm * canvasHeight;
      return {
        x: clamp(cx - side / 2, 1, canvasWidth - side - 1),
        y: clamp(cy - side / 2, 1, canvasHeight - side - 1),
        cx,
        cy,
        side,
        label: box.label,
      };
    });

    // Draw 4 thin lines joining fixed pairs: 1-4, 2-7, 3-8, 5-9
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1;
    for (const [a, b] of TRACKING_PAIRS) {
      const rA = rects[a];
      const rB = rects[b];
      if (!rA || !rB) continue;
      ctx.beginPath();
      ctx.moveTo(rA.cx, rA.cy);
      ctx.lineTo(rB.cx, rB.cy);
      ctx.stroke();
    }
    ctx.restore();

    // Draw each pixelated box with white wash, 1px outline, and Manrope 600 decimal label
    for (const rect of rects) {
      const { x, y, side, label } = rect;

      if (hasVideoFrame && videoEl && this.sampleCtx) {
        try {
          const sx = (x / canvasWidth) * videoEl.videoWidth;
          const sy = (y / canvasHeight) * videoEl.videoHeight;
          const sw = Math.max(1, (side / canvasWidth) * videoEl.videoWidth);
          const sh = Math.max(1, (side / canvasHeight) * videoEl.videoHeight);

          this.sampleCtx.clearRect(0, 0, 5, 5);
          this.sampleCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, 5, 5);

          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(this.sampleCanvas, 0, 0, 5, 5, x, y, side, side);
          ctx.restore();
        } catch {
          // Ignore tainted/unready frame errors gracefully
        }
      }

      // 10% white wash
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(x, y, side, side);

      // 1px white outline
      ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(side), Math.round(side));

      // Centred white number in Manrope 600 (9-13px)
      const fontSize = clamp(Math.round(side * 0.18), 9, 13);
      ctx.font = `600 ${fontSize}px "Manrope", system-ui, sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + side / 2, y + side / 2);
    }
  }
}
