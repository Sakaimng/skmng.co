/**
 * Sitewide atmospheric gradient — tweak here first.
 *
 * Presets are inspired by the VANTA-style legend (Ribbon / Drift / Aura) but
 * written from scratch for this site. Switch the active preset with
 * `ACTIVE_PRESET`, or open `?gradient=debug` locally to live-tweak.
 *
 * Colours are [r, g, b] in 0–1. Opacity and scene dims keep photography
 * and type legible — raise them only if Kai asks for a stronger look.
 */

export type GradientPresetId = "ribbon" | "drift" | "aura";

export type GradientRgb = readonly [number, number, number];

export type GradientThemeColors = {
  /** Near-black / off-white void behind the form */
  background: GradientRgb;
  /** Saturated ribbon core */
  core: GradientRgb;
  /** Cool rim / atmospheric glow along the edge */
  rim: GradientRgb;
  /** Soft secondary pool / streak tint */
  accent: GradientRgb;
};

/** Shared motion / shape knobs (unitless unless noted). */
export type GradientParams = {
  /** Overall canvas opacity (0–1). Keep low so images stay dominant. */
  opacity: number;
  /** Animation speed multiplier. ~0.15–0.35 feels slow and editorial. */
  speed: number;
  /** Ribbon half-width in UV space. */
  width: number;
  /** How much the ribbon rotates / shears along its length. */
  twist: number;
  /** Lateral sine amplitude along the ribbon path. */
  wave: number;
  /** Rim glow strength (0–1+). */
  glow: number;
  /** Film-grain amount (0–1). */
  grain: number;
  /** Edge softness / blur falloff (higher = softer). */
  blur: number;
  /** Soft secondary pool strength (Aura-leaning). */
  pools: number;
  /** Diagonal streak bias (0 = pure ribbon, 1 = longer streaks). */
  streak: number;
};

export type GradientPreset = {
  id: GradientPresetId;
  label: string;
  /** Short note shown in the debug panel. */
  blurb: string;
  dark: GradientThemeColors;
  light: GradientThemeColors;
  params: GradientParams;
};

/** Change this to switch the default look sitewide. */
export const ACTIVE_PRESET: GradientPresetId = "ribbon";

/**
 * Extra opacity multipliers by route family.
 * Image-led stages stay dimmer; editorial text pages can read a touch more.
 */
export const SCENE_OPACITY_BY_ROUTE: {
  match: RegExp;
  /** Multiplies preset opacity (and debug overrides). */
  factor: number;
}[] = [
  // Home archive: keep the field quiet so photography stays dominant.
  { match: /^\/$/, factor: 0.38 },
  { match: /^\/project(\/|$)/, factor: 0.4 },
  { match: /^\/graph(\/|$)/, factor: 0.45 },
  { match: /^\/journal(\/|$)/, factor: 0.65 },
  { match: /^\/info-contact(\/|$)/, factor: 0.72 },
];

export const DEFAULT_SCENE_OPACITY_FACTOR = 0.7;

/**
 * Extra dim on small / touch viewports — fewer photos fill the home stage,
 * so the ribbon would otherwise dominate.
 */
export const MOBILE_SCENE_OPACITY_FACTOR = 0.72;

/** Light theme colours are paler — lift opacity so the ribbon still reads. */
export const LIGHT_SCENE_OPACITY_FACTOR = 1.45;

/** Cap devicePixelRatio — full retina is wasteful for a blurred field. */
export const GRADIENT_MAX_DPR = 1.25;

/** Render buffer scale vs CSS pixels (before DPR). Lower = cheaper. */
export const GRADIENT_RESOLUTION_SCALE = 0.55;

/** Pause drawing when the tab is hidden or the canvas leaves the viewport. */
export const GRADIENT_PAUSE_WHEN_HIDDEN = true;

/**
 * Defer WebGL boot until after first paint so LCP images are not contending
 * for main-thread / GPU. Milliseconds after mount.
 */
export const GRADIENT_START_DELAY_MS = 400;

export const GRADIENT_PRESETS: Record<GradientPresetId, GradientPreset> = {
  ribbon: {
    id: "ribbon",
    label: "Ribbon",
    blurb: "Width & twist — soft luminous band, close to the reference still.",
    dark: {
      background: [0.02, 0.02, 0.025],
      core: [0.92, 0.12, 0.08],
      rim: [0.18, 0.42, 0.95],
      accent: [0.55, 0.08, 0.35],
    },
    light: {
      background: [0.97, 0.96, 0.94],
      core: [0.9, 0.38, 0.28],
      rim: [0.36, 0.52, 0.86],
      accent: [0.78, 0.48, 0.42],
    },
    params: {
      opacity: 0.42,
      speed: 0.22,
      width: 0.22,
      twist: 0.85,
      wave: 0.28,
      glow: 0.9,
      grain: 0.14,
      blur: 1.35,
      pools: 0.25,
      streak: 0.2,
    },
  },
  drift: {
    id: "drift",
    label: "Drift",
    blurb: "Thickness & wave — slower, thicker, more oceanic motion.",
    dark: {
      background: [0.015, 0.018, 0.03],
      core: [0.78, 0.18, 0.22],
      rim: [0.2, 0.55, 0.88],
      accent: [0.35, 0.12, 0.45],
    },
    light: {
      background: [0.98, 0.97, 0.95],
      core: [0.78, 0.48, 0.42],
      rim: [0.48, 0.62, 0.78],
      accent: [0.68, 0.58, 0.62],
    },
    params: {
      opacity: 0.4,
      speed: 0.16,
      width: 0.3,
      twist: 0.45,
      wave: 0.48,
      glow: 0.75,
      grain: 0.12,
      blur: 1.55,
      pools: 0.4,
      streak: 0.15,
    },
  },
  aura: {
    id: "aura",
    label: "Aura",
    blurb: "Streak & pools — longer trails and soft colour blooms.",
    dark: {
      background: [0.02, 0.015, 0.02],
      core: [0.88, 0.22, 0.12],
      rim: [0.25, 0.48, 0.92],
      accent: [0.62, 0.1, 0.28],
    },
    light: {
      background: [0.96, 0.95, 0.93],
      core: [0.82, 0.45, 0.35],
      rim: [0.45, 0.55, 0.75],
      accent: [0.7, 0.5, 0.45],
    },
    params: {
      opacity: 0.38,
      speed: 0.2,
      width: 0.18,
      twist: 1.1,
      wave: 0.22,
      glow: 1.05,
      grain: 0.16,
      blur: 1.45,
      pools: 0.7,
      streak: 0.55,
    },
  },
};

export function getPreset(id: GradientPresetId = ACTIVE_PRESET): GradientPreset {
  return GRADIENT_PRESETS[id] ?? GRADIENT_PRESETS.ribbon;
}

export function sceneOpacityFactorForPath(pathname: string): number {
  let factor = DEFAULT_SCENE_OPACITY_FACTOR;
  for (const entry of SCENE_OPACITY_BY_ROUTE) {
    if (entry.match.test(pathname)) {
      factor = entry.factor;
      break;
    }
  }
  if (typeof window !== "undefined") {
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (narrow || coarse) factor *= MOBILE_SCENE_OPACITY_FACTOR;
    const light = !document.documentElement.classList.contains("dark");
    // Home already peeks through many gaps — skip the light-mode lift there so
    // difference-blend chrome and photography stay crisp.
    const isHome = pathname === "/" || pathname === "";
    if (light && !isHome) factor *= LIGHT_SCENE_OPACITY_FACTOR;
  }
  return factor;
}

/** Flat runtime state the renderer / debug panel mutate. */
export type GradientRuntimeConfig = {
  presetId: GradientPresetId;
  dark: GradientThemeColors;
  light: GradientThemeColors;
  params: GradientParams;
};

export function createRuntimeConfig(
  presetId: GradientPresetId = ACTIVE_PRESET,
): GradientRuntimeConfig {
  const preset = getPreset(presetId);
  return {
    presetId: preset.id,
    dark: { ...preset.dark },
    light: { ...preset.light },
    params: { ...preset.params },
  };
}

export function applyPresetToRuntime(
  runtime: GradientRuntimeConfig,
  presetId: GradientPresetId,
): void {
  const preset = getPreset(presetId);
  runtime.presetId = preset.id;
  runtime.dark = { ...preset.dark };
  runtime.light = { ...preset.light };
  runtime.params = { ...preset.params };
}
