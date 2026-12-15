/** Fullscreen triangle vertex shader (WebGL1). */
export const GRADIENT_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Soft ribbon / aura field — original fragment work for SKMNG.
 * Uniforms mirror `GradientParams` + theme colours in config.ts.
 */
export const GRADIENT_FRAG = `
precision mediump float;

varying vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_width;
uniform float u_twist;
uniform float u_wave;
uniform float u_glow;
uniform float u_grain;
uniform float u_blur;
uniform float u_pools;
uniform float u_streak;
uniform vec3 u_bg;
uniform vec3 u_core;
uniform vec3 u_rim;
uniform vec3 u_accent;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = uv - 0.5;
  p.x *= aspect;

  float t = u_time;

  // Diagonal ribbon axis with slow drift + twist shear.
  float axis = p.x * 0.72 + p.y * 0.95;
  float across = p.x * 0.95 - p.y * 0.55;

  float wave =
    sin(axis * (2.4 + u_wave * 2.0) + t * 0.55) * (0.08 + u_wave * 0.14) +
    sin(axis * 0.9 - t * 0.28) * (0.04 + u_wave * 0.06);

  float twistShear = across * (0.15 + u_twist * 0.35) * sin(axis * 1.1 + t * 0.2);
  float ribbonCoord = across - wave - twistShear;

  float soft = max(u_blur, 0.35);
  float halfW = max(u_width, 0.04) * (1.0 + 0.12 * sin(axis * 1.7 + t * 0.35));
  float d = abs(ribbonCoord);

  // Soft body + wider outer bloom (acts like heavy gaussian blur).
  float body = 1.0 - smoothstep(halfW * 0.35, halfW * soft, d);
  float bloom = 1.0 - smoothstep(halfW * 0.8, halfW * (2.4 + soft), d);
  float rimBand = exp(-pow((d - halfW * 0.55) / max(halfW * 0.55, 0.001), 2.0) * 4.0);

  // Length falloff so the form pinches / fades at the ends.
  float reach = 1.0 - smoothstep(0.55, 1.35 + u_streak * 0.4, abs(axis));
  body *= reach;
  bloom *= reach;
  rimBand *= reach;

  // Secondary colour pools (Aura-leaning).
  vec2 poolA = p - vec2(-0.35 + sin(t * 0.17) * 0.05, -0.2);
  vec2 poolB = p - vec2(0.3, 0.25 + cos(t * 0.14) * 0.06);
  float pools =
    exp(-dot(poolA, poolA) * (3.5 - u_pools)) * u_pools * 0.55 +
    exp(-dot(poolB, poolB) * (4.2 - u_pools * 0.5)) * u_pools * 0.4;

  // Long streak wash along the diagonal.
  float streak =
    exp(-abs(ribbonCoord) * (2.2 - u_streak)) *
    (0.15 + u_streak * 0.55) *
    reach;

  float field = clamp(body * 0.95 + bloom * 0.55 * u_glow + streak, 0.0, 1.5);
  float rim = clamp(rimBand * u_glow + bloom * 0.25, 0.0, 1.0);

  vec3 col = u_bg;
  col = mix(col, u_accent, pools * 0.65);
  col = mix(col, u_core, field);
  col = mix(col, u_rim, rim * (0.55 + 0.45 * body));
  col += u_rim * bloom * 0.12 * u_glow;
  col += u_core * body * 0.08;

  // Fine film grain over the whole frame (incl. void).
  float g =
    noise(uv * u_resolution * 0.55 + t * 12.0) * 2.0 - 1.0;
  col += g * u_grain * 0.08;

  // Mild vignette so edges stay quiet behind chrome.
  float vig = smoothstep(1.25, 0.35, length(p * vec2(0.9, 1.0)));
  col = mix(u_bg, col, 0.88 + 0.12 * vig);

  gl_FragColor = vec4(col, 1.0);
}
`;
