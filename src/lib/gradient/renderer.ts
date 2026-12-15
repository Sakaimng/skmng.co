import {
  GRADIENT_MAX_DPR,
  GRADIENT_RESOLUTION_SCALE,
  type GradientParams,
  type GradientRgb,
  type GradientRuntimeConfig,
} from "@/lib/gradient/config";
import { GRADIENT_FRAG, GRADIENT_VERT } from "@/lib/gradient/shaders";

export type GradientThemeMode = "dark" | "light";

export type GradientRendererOptions = {
  canvas: HTMLCanvasElement;
  runtime: GradientRuntimeConfig;
  getTheme: () => GradientThemeMode;
  /** Multiplies opacity (route dimming). */
  getOpacityFactor: () => number;
  /** When true, draw one frame and stop the clock. */
  reducedMotion: boolean;
  resolutionScale?: number;
  maxDpr?: number;
};

type GlProgram = {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): GlProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, GRADIENT_VERT);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, GRADIENT_FRAG);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const names = [
    "u_resolution",
    "u_time",
    "u_width",
    "u_twist",
    "u_wave",
    "u_glow",
    "u_grain",
    "u_blur",
    "u_pools",
    "u_streak",
    "u_bg",
    "u_core",
    "u_rim",
    "u_accent",
  ] as const;

  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of names) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  return { gl, program, uniforms };
}

function setRgb(
  gl: WebGLRenderingContext,
  loc: WebGLUniformLocation | null,
  rgb: GradientRgb,
) {
  if (!loc) return;
  gl.uniform3f(loc, rgb[0], rgb[1], rgb[2]);
}

function setParams(
  gl: WebGLRenderingContext,
  uniforms: Record<string, WebGLUniformLocation | null>,
  params: GradientParams,
) {
  gl.uniform1f(uniforms.u_width, params.width);
  gl.uniform1f(uniforms.u_twist, params.twist);
  gl.uniform1f(uniforms.u_wave, params.wave);
  gl.uniform1f(uniforms.u_glow, params.glow);
  gl.uniform1f(uniforms.u_grain, params.grain);
  gl.uniform1f(uniforms.u_blur, params.blur);
  gl.uniform1f(uniforms.u_pools, params.pools);
  gl.uniform1f(uniforms.u_streak, params.streak);
}

export class GradientRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly runtime: GradientRuntimeConfig;
  private readonly getTheme: () => GradientThemeMode;
  private readonly getOpacityFactor: () => number;
  private readonly reducedMotion: boolean;
  private readonly resolutionScale: number;
  private readonly maxDpr: number;

  private glProgram: GlProgram | null = null;
  private raf = 0;
  private startMs = 0;
  private elapsed = 0;
  private running = false;
  private disposed = false;
  private visible = true;
  private pageVisible = true;

  constructor(options: GradientRendererOptions) {
    this.canvas = options.canvas;
    this.runtime = options.runtime;
    this.getTheme = options.getTheme;
    this.getOpacityFactor = options.getOpacityFactor;
    this.reducedMotion = options.reducedMotion;
    this.resolutionScale = options.resolutionScale ?? GRADIENT_RESOLUTION_SCALE;
    this.maxDpr = options.maxDpr ?? GRADIENT_MAX_DPR;
  }

  /** Returns false when WebGL is unavailable. */
  init(): boolean {
    if (this.disposed) return false;
    const gl =
      this.canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      }) ||
      (this.canvas.getContext("experimental-webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      }) as WebGLRenderingContext | null);

    if (!gl) return false;

    const built = createProgram(gl);
    if (!built) return false;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    // Fullscreen triangle
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );

    const loc = gl.getAttribLocation(built.program, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(built.program);
    this.glProgram = built;
    this.resize();
    this.applyThemeUniforms();
    setParams(gl, built.uniforms, this.runtime.params);
    this.paint(0);

    if (this.reducedMotion) {
      this.applyCanvasOpacity();
      return true;
    }

    this.startMs = performance.now();
    this.running = true;
    this.raf = requestAnimationFrame(this.tick);
    return true;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    this.syncPlayback();
  }

  setPageVisible(visible: boolean) {
    this.pageVisible = visible;
    this.syncPlayback();
  }

  /** Call after debug / preset edits. */
  refreshUniforms() {
    const gp = this.glProgram;
    if (!gp) return;
    this.applyThemeUniforms();
    setParams(gp.gl, gp.uniforms, this.runtime.params);
    this.applyCanvasOpacity();
    if (this.reducedMotion || !this.running) {
      this.paint(this.elapsed);
    }
  }

  resize() {
    const gp = this.glProgram;
    if (!gp) return;
    const { gl } = gp;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    const scale = this.resolutionScale * dpr;
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * scale));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(gp.uniforms.u_resolution, w, h);
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    const gp = this.glProgram;
    if (gp) {
      gp.gl.deleteProgram(gp.program);
      const ext = gp.gl.getExtension("WEBGL_lose_context");
      ext?.loseContext();
    }
    this.glProgram = null;
  }

  private syncPlayback() {
    if (this.disposed || this.reducedMotion || !this.glProgram) return;
    const shouldRun = this.visible && this.pageVisible;
    if (shouldRun && !this.running) {
      this.running = true;
      this.startMs = performance.now() - this.elapsed * 1000;
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    if (!shouldRun && this.running) {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private applyThemeUniforms() {
    const gp = this.glProgram;
    if (!gp) return;
    const theme = this.getTheme() === "light" ? this.runtime.light : this.runtime.dark;
    setRgb(gp.gl, gp.uniforms.u_bg, theme.background);
    setRgb(gp.gl, gp.uniforms.u_core, theme.core);
    setRgb(gp.gl, gp.uniforms.u_rim, theme.rim);
    setRgb(gp.gl, gp.uniforms.u_accent, theme.accent);
  }

  private applyCanvasOpacity() {
    const factor = this.getOpacityFactor();
    const opacity = Math.max(
      0,
      Math.min(1, this.runtime.params.opacity * factor),
    );
    this.canvas.style.opacity = String(opacity);
  }

  private paint(timeSec: number) {
    const gp = this.glProgram;
    if (!gp) return;
    const { gl, uniforms } = gp;
    gl.uniform1f(uniforms.u_time, timeSec * this.runtime.params.speed);
    setParams(gl, uniforms, this.runtime.params);
    this.applyThemeUniforms();
    this.applyCanvasOpacity();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private tick = (now: number) => {
    if (!this.running || this.disposed) return;
    this.elapsed = (now - this.startMs) / 1000;
    this.paint(this.elapsed);
    this.raf = requestAnimationFrame(this.tick);
  };
}

/** Static CSS fallback when WebGL cannot start. */
export function cssFallbackBackground(
  mode: GradientThemeMode,
  runtime: GradientRuntimeConfig,
): string {
  const theme = mode === "light" ? runtime.light : runtime.dark;
  const bg = rgbCss(theme.background);
  const core = rgbCss(theme.core);
  const rim = rgbCss(theme.rim);
  return [
    `radial-gradient(120% 80% at 20% 85%, ${core} 0%, transparent 55%)`,
    `radial-gradient(90% 70% at 78% 18%, ${rim} 0%, transparent 50%)`,
    `linear-gradient(145deg, ${bg} 0%, ${bg} 100%)`,
  ].join(", ");
}

function rgbCss(rgb: GradientRgb): string {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return `rgb(${r} ${g} ${b})`;
}
