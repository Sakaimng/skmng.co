"use client";

import { useMemo, useState } from "react";

import {
  GRADIENT_PRESETS,
  applyPresetToRuntime,
  type GradientPresetId,
  type GradientRuntimeConfig,
} from "@/lib/gradient/config";
import type { ThemeMode } from "@/lib/theme";

type Props = {
  runtime: GradientRuntimeConfig;
  theme: ThemeMode;
  reducedMotion: boolean;
  onChange: () => void;
};

const PARAM_FIELDS: {
  key: keyof GradientRuntimeConfig["params"];
  label: string;
  min: number;
  max: number;
  step: number;
}[] = [
  { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.01 },
  { key: "speed", label: "Speed", min: 0, max: 1, step: 0.01 },
  { key: "width", label: "Width", min: 0.04, max: 0.55, step: 0.01 },
  { key: "twist", label: "Twist", min: 0, max: 2, step: 0.01 },
  { key: "wave", label: "Wave", min: 0, max: 1, step: 0.01 },
  { key: "glow", label: "Glow", min: 0, max: 2, step: 0.01 },
  { key: "grain", label: "Grain", min: 0, max: 0.5, step: 0.01 },
  { key: "blur", label: "Blur", min: 0.4, max: 2.5, step: 0.01 },
  { key: "pools", label: "Pools", min: 0, max: 1.2, step: 0.01 },
  { key: "streak", label: "Streak", min: 0, max: 1, step: 0.01 },
];

/**
 * Live tweak UI — only mounted when `?gradient=debug` is present.
 * Edits stay in memory; copy values into `src/lib/gradient/config.ts` to keep them.
 */
export function GradientDebugPanel({
  runtime,
  theme,
  reducedMotion,
  onChange,
}: Props) {
  const [open, setOpen] = useState(true);
  const colours = theme === "light" ? runtime.light : runtime.dark;
  const presetList = useMemo(
    () => Object.values(GRADIENT_PRESETS),
    [],
  );

  if (!open) {
    return (
      <button
        type="button"
        className="skmng-gradient-debug-launch"
        onClick={() => setOpen(true)}
      >
        Gradient
      </button>
    );
  }

  return (
    <aside className="skmng-gradient-debug" aria-label="Gradient debug panel">
      <header className="skmng-gradient-debug__head">
        <strong>Gradient</strong>
        <span>
          {theme}
          {reducedMotion ? " · reduced motion" : ""}
        </span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Minimise">
          –
        </button>
      </header>

      <label className="skmng-gradient-debug__row">
        <span>Preset</span>
        <select
          value={runtime.presetId}
          onChange={(event) => {
            applyPresetToRuntime(
              runtime,
              event.target.value as GradientPresetId,
            );
            onChange();
          }}
        >
          {presetList.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
      <p className="skmng-gradient-debug__blurb">
        {GRADIENT_PRESETS[runtime.presetId].blurb}
      </p>

      {PARAM_FIELDS.map((field) => (
        <label key={field.key} className="skmng-gradient-debug__row">
          <span>
            {field.label}
            <em>{runtime.params[field.key].toFixed(2)}</em>
          </span>
          <input
            type="range"
            min={field.min}
            max={field.max}
            step={field.step}
            value={runtime.params[field.key]}
            onChange={(event) => {
              runtime.params[field.key] = Number(event.target.value);
              onChange();
            }}
          />
        </label>
      ))}

      <div className="skmng-gradient-debug__swatches">
        {(
          [
            ["Bg", colours.background],
            ["Core", colours.core],
            ["Rim", colours.rim],
            ["Accent", colours.accent],
          ] as const
        ).map(([label, rgb]) => (
          <label key={label} className="skmng-gradient-debug__swatch">
            <span>{label}</span>
            <input
              type="color"
              value={rgbToHex(rgb)}
              onChange={(event) => {
                const next = hexToRgb(event.target.value);
                if (theme === "light") {
                  runtime.light = { ...runtime.light, [labelKey(label)]: next };
                } else {
                  runtime.dark = { ...runtime.dark, [labelKey(label)]: next };
                }
                onChange();
              }}
            />
          </label>
        ))}
      </div>

      <p className="skmng-gradient-debug__hint">
        Session only — paste winners into{" "}
        <code>src/lib/gradient/config.ts</code>.
      </p>
    </aside>
  );
}

function labelKey(label: string): "background" | "core" | "rim" | "accent" {
  if (label === "Bg") return "background";
  if (label === "Core") return "core";
  if (label === "Rim") return "rim";
  return "accent";
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  const to = (n: number) =>
    Math.round(Math.max(0, Math.min(1, n)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(rgb[0])}${to(rgb[1])}${to(rgb[2])}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  const n = Number.parseInt(raw, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
