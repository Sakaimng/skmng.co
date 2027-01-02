"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

type Box = { x: number; y: number; w: number; h: number; r: number };
type Geometry = {
  bar: Box;
  pill: Box;
  /** Horizontal extents of the side controls' content. */
  controls: { left: number; right: number }[];
  /** Distance from the bar's left edge to the viewport edge. */
  bleed: number;
};
type Stroke = { d: string; delay: number; duration: number; weight?: number };

const f = (n: number) => n.toFixed(2);

/** Deterministic noise so the sketch looks the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}

function cornerRadius({ w, h, r }: Box) {
  return Math.max(0, Math.min(r, w / 2, h / 2));
}

/** Point on a rounded-rect perimeter; t = 0 is the top-left tangent, clockwise. */
function roundRectPoint(
  box: Box,
  t: number,
): [number, number, number, number] {
  const { x, y, w, h } = box;
  const r = cornerRadius(box);
  const top = Math.max(w - 2 * r, 0);
  const side = Math.max(h - 2 * r, 0);
  const quarter = (Math.PI / 2) * r;
  const total = 2 * top + 2 * side + 4 * quarter;
  let d = (((t % 1) + 1) % 1) * total;
  if (d <= top) return [x + r + d, y, 0, -1];
  d -= top;
  if (d <= quarter && r > 0) {
    const a = -Math.PI / 2 + d / r;
    return [x + w - r + Math.cos(a) * r, y + r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
  }
  d -= quarter;
  if (d <= side) return [x + w, y + r + d, 1, 0];
  d -= side;
  if (d <= quarter && r > 0) {
    const a = d / r;
    return [x + w - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
  }
  d -= quarter;
  if (d <= top) return [x + w - r - d, y + h, 0, 1];
  d -= top;
  if (d <= quarter && r > 0) {
    const a = Math.PI / 2 + d / r;
    return [x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
  }
  d -= quarter;
  if (d <= side) return [x, y + h - r - d, -1, 0];
  d -= side;
  const a = Math.PI + (r > 0 ? d / r : 0);
  return [x + r + Math.cos(a) * r, y + r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
}

/** A pen stroke along part of a rounded rect, with a gentle hand wobble. */
function trace(box: Box, from: number, span: number, wobble: number, seed: number) {
  const rand = seeded(seed);
  const p1 = rand() * Math.PI;
  const p2 = rand() * Math.PI;
  const drift = rand() * wobble;
  const r = cornerRadius(box);
  const perimeter = 2 * Math.max(box.w - 2 * r, 0) + 2 * Math.max(box.h - 2 * r, 0) + 2 * Math.PI * r;
  const steps = Math.max(24, Math.ceil((perimeter * Math.abs(span)) / 5));
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const [px, py, nx, ny] = roundRectPoint(box, from + span * k);
    const off =
      drift * (k - 0.5) * 2 +
      wobble * (0.7 * Math.sin(k * 6 + p1) + 0.3 * Math.sin(k * 13 + p2));
    d += `${i ? "L" : "M"}${f(px + nx * off)} ${f(py + ny * off)}`;
  }
  return d;
}

/** A ruled line that bows very slightly, as if drawn by hand. */
function rule(x1: number, y1: number, x2: number, y2: number, bow = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const mx = (x1 + x2) / 2 - ((y2 - y1) / len) * bow;
  const my = (y1 + y2) / 2 + ((x2 - x1) / len) * bow;
  return `M${f(x1)} ${f(y1)}Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}`;
}

function circle(cx: number, cy: number, r: number) {
  return `M${f(cx)} ${f(cy - r)}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}`;
}

function cross(cx: number, cy: number, s = 3.5) {
  return `M${f(cx - s)} ${f(cy)}h${2 * s}M${f(cx)} ${f(cy - s)}v${2 * s}`;
}

function buildSketch({ bar, pill, controls, bleed }: Geometry) {
  const rand = seeded(42);
  const guides: Stroke[] = [];
  const marks: Stroke[] = [];
  const outlines: Stroke[] = [];
  const cy = bar.h / 2;
  const r = cornerRadius(bar);
  const left = -bleed - 4;
  const right = bar.w + bleed + 4;

  // Horizontal construction lines sweep across the full screen width.
  const rows: [number, number][] = [
    [0, 0.34],
    [bar.h, 0.34],
    [pill.y, 0.2],
    [pill.y + pill.h, 0.2],
    [cy - 4, 0.16],
    [cy + 4, 0.16],
  ];
  rows.forEach(([y, weight], i) => {
    guides.push({
      d: i % 2 ? rule(right, y, left, y, rand() * 0.8) : rule(left, y, right, y, rand() * 0.8),
      delay: i * 60,
      duration: 750,
      weight,
    });
  });

  // Vertical guides drop in from above, left to right.
  const cols: [number, number][] = [
    [0, 0.34],
    [pill.x, 0.3],
    [bar.w / 2, 0.14],
    [pill.x + pill.w, 0.3],
    [bar.w, 0.34],
  ];
  for (const c of controls) {
    for (const x of [c.left, c.right]) {
      if (cols.every(([cx]) => Math.abs(cx - x) > 8)) cols.push([x, 0.18]);
    }
  }
  cols.sort((a, b) => a[0] - b[0]);
  cols.forEach(([x, weight], i) => {
    const top = -34 - Math.abs(rand()) * 46;
    guides.push({
      d: rule(x, top, x, bar.h + 60, rand() * 0.6),
      delay: 140 + i * 40,
      duration: 600,
      weight,
    });
  });

  // Dimension line above the dock, with drafting ticks.
  const dimY = -18;
  marks.push({ d: rule(bar.w / 2, dimY, 0, dimY), delay: 420, duration: 550 });
  marks.push({ d: rule(bar.w / 2, dimY, bar.w, dimY), delay: 420, duration: 550 });
  [0, pill.x, pill.x + pill.w, bar.w].forEach((x, i) => {
    marks.push({ d: rule(x - 3, dimY + 3, x + 3, dimY - 3), delay: 620 + i * 50, duration: 200 });
  });

  // Compass circles on the corner centres.
  [
    [r, r],
    [bar.w - r, r],
    [r, bar.h - r],
    [bar.w - r, bar.h - r],
  ].forEach(([cx, cornerY], i) => {
    guides.push({
      d: circle(cx, cornerY, r),
      delay: 380 + i * 80,
      duration: 600,
      weight: 0.22,
    });
  });
  for (const [x, y] of [
    [0, 0],
    [bar.w, 0],
    [0, bar.h],
    [bar.w, bar.h],
  ]) {
    marks.push({ d: cross(x, y, 4), delay: 350, duration: 250 });
  }

  // Two pens trace the dock from opposite sides, then a looser second pass.
  outlines.push({ d: trace(bar, 0.02, 0.53, 0.25, 3), delay: 320, duration: 800 });
  outlines.push({ d: trace(bar, 0.52, 0.53, 0.25, 7), delay: 380, duration: 800 });
  outlines.push({ d: trace(bar, 0.62, -0.62, 1.1, 11), delay: 520, duration: 850, weight: 0.45 });
  outlines.push({ d: trace(bar, 0.12, -0.5, 1.1, 19), delay: 600, duration: 750, weight: 0.4 });

  // The button is drawn in one continuous loop that overshoots its start.
  outlines.push({ d: trace(pill, 0.85, 1.08, 0.2, 23), delay: 720, duration: 650 });
  outlines.push({ d: trace(pill, 0.3, 1.12, 0.9, 29), delay: 860, duration: 700, weight: 0.5 });

  return { guides, marks, outlines };
}

function measure(anchor: HTMLElement): Geometry | null {
  const bar = anchor.querySelector<HTMLElement>(".mobile-nav-dock__bar");
  const pill = bar?.querySelector<HTMLElement>(".mobile-nav-dock__bar-pill");
  if (!bar || !pill || !bar.offsetWidth) return null;
  const origin = bar.getBoundingClientRect();
  const pillRect = pill.getBoundingClientRect();
  const controls: Geometry["controls"] = [];
  anchor
    .querySelectorAll<HTMLElement>(".language-menu__trigger, .sound-toggle, .theme-toggle")
    .forEach((el) => {
      const boxes = Array.from(el.children)
        .map((child) => child.getBoundingClientRect())
        .filter((b) => b.width > 0);
      if (!boxes.length) return;
      controls.push({
        left: Math.min(...boxes.map((b) => b.left)) - origin.left,
        right: Math.max(...boxes.map((b) => b.right)) - origin.left,
      });
    });
  const radius = (el: HTMLElement) =>
    Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return {
    bar: { x: 0, y: 0, w: origin.width, h: origin.height, r: radius(bar) },
    pill: {
      x: pillRect.left - origin.left,
      y: pillRect.top - origin.top,
      w: pillRect.width,
      h: pillRect.height,
      r: radius(pill),
    },
    controls,
    bleed: origin.left,
  };
}

function Strokes({ strokes, className }: { strokes: Stroke[]; className: string }) {
  return (
    <g className={className}>
      {strokes.map((s, i) => (
        <path
          key={i}
          d={s.d}
          pathLength={1}
          strokeOpacity={s.weight ?? 1}
          style={{ "--d": `${s.delay}ms`, "--t": `${s.duration}ms` } as CSSProperties}
        />
      ))}
    </g>
  );
}

/** Temporary construction drawing shown while the dock's landing intro plays. */
export function MobileDockSketch() {
  const ref = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState<{
    bar: Box;
    sketch: ReturnType<typeof buildSketch>;
  } | null>(null);

  useLayoutEffect(() => {
    const anchor = ref.current?.parentElement;
    if (!anchor) return;
    let width = 0;
    const draw = () => {
      const geometry = measure(anchor);
      if (!geometry || Math.abs(geometry.bar.w - width) < 1) return;
      width = geometry.bar.w;
      setDrawing({ bar: geometry.bar, sketch: buildSketch(geometry) });
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, []);

  return (
    <div ref={ref} className="mobile-dock-sketch" aria-hidden>
      {drawing ? (
        <svg width={drawing.bar.w} height={drawing.bar.h}>
          <Strokes strokes={drawing.sketch.guides} className="mobile-dock-sketch__guides" />
          <Strokes strokes={drawing.sketch.marks} className="mobile-dock-sketch__marks" />
          <Strokes strokes={drawing.sketch.outlines} className="mobile-dock-sketch__outlines" />
        </svg>
      ) : null}
    </div>
  );
}
