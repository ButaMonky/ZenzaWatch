/**
 * Canonical TypeScript source for packages/zenza/src/videoPlayer/ScreenFilterGL.js (Task1184).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules

export type ScreenFilterGlRow = [number, number, number, number];
export interface ScreenFilterGlParams {
  matrix: [ScreenFilterGlRow, ScreenFilterGlRow, ScreenFilterGlRow] | null;
  tone: number[][] | null;
  sharpen: number;
  cas: number;
  vibrance: number;
  shadows: number;
  highlights: number;
  bloom: {k: number; slope: number; intercept: number; radius: number} | null;
  posterize: number;
  edge: {amount: number; style: string} | null;
  rgbShift: number;
  grain: {amount: number; size: number} | null;
  scanlines: {opacity: number; period: number} | null;
  blur: number;
}
export type ScreenFilterGlStatus = '' | 'off' | 'active' | 'waiting' | 'hidden' | 'unsupported' | 'unavailable';
export interface ScreenFilterGlOverlayOptions {enabled: boolean; params?: ScreenFilterGlParams; flipH?: boolean; flipV?: boolean}
/*
 * Task1184（バックログ D-38）: 画面フィルターを GPU（WebGL2）で描く。
 *
 * ・今の画面フィルター（CSS の filter と SVG フィルター）と同じ順番・同じ計算で、映像を GPU で描き直す。
 *   色の行列 → 明るさの曲線（65点の対応表）→ シャープ → ブルーム → ポスタライズ → 輪郭 → RGBずらし →
 *   フィルム粒子 → 走査線 → ぼかし（CSS の blur は SVG フィルターの後）。周辺減光は今までどおり上に重ねる影。
 * ・GPU でしかできない効果も足す：CAS シャープ・シャドウ／ハイライト・ヴァイブランス。
 * ・GPU が使えない（WebGL2 が無い・ソフトウェア描画・映像を読めない・途中で失われた）時は、
 *   呼び出し側（ScreenFilter）が今の CSS／SVG の方式に自動で戻す。ここは「描けたかどうか」を返すだけ。
 * ・<video> はそのまま再生し、その上に同じ大きさの <canvas> を重ねる（描けない時は canvas を隠すだけで、元の映像が見える）。
 */
/** Task1184: GPU で描く時の加工の中身（ScreenFilter が設定の値から作る）。null・0 は「その効果なし」。 */
const ScreenFilterGL = (() => {
  const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
  const CONTEXT_OPTIONS = {
    alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: false,
    // ソフトウェア描画（GPU 無し）なら作らない。作れても重くなるだけなので、今の方式に戻す
    failIfMajorPerformanceCaveat: true, powerPreference: 'default'
  };
  let probed: Loose = null;
  // 検査用：GPU の無い検査環境（ソフトウェア描画）でも描けるようにする。製品の中では使わない
  let allowSoftware = false;
  const contextOptions = () => allowSoftware ? Object.assign({}, CONTEXT_OPTIONS, {failIfMajorPerformanceCaveat: false}) : CONTEXT_OPTIONS;
  const setAllowSoftwareForTest = (flag: boolean) => { allowSoftware = !!flag; probed = null; };
  /** GPU（WebGL2）が使えるか。結果は1回だけ調べて覚える（GPU の名前は外へ出さない） */
  const probe = (doc = document) => {
    if (probed) { return probed; }
    try {
      const canvas = doc.createElement('canvas');
      const gl = canvas.getContext('webgl2', contextOptions());
      if (!gl) { return (probed = {ok: false, reason: 'no-webgl2'}); }
      const info = (gl as Loose).getExtension('WEBGL_debug_renderer_info');
      const renderer = String((info ? (gl as Loose).getParameter(info.UNMASKED_RENDERER_WEBGL) : (gl as Loose).getParameter((gl as Loose).RENDERER)) || '');
      const lose = (gl as Loose).getExtension('WEBGL_lose_context');
      lose && lose.loseContext();
      if (!allowSoftware && SOFTWARE_RENDERER.test(renderer)) { return (probed = {ok: false, reason: 'software'}); }
      return (probed = {ok: true, reason: ''});
    } catch (e) {
      return (probed = {ok: false, reason: 'error'});
    }
  };
  const resetProbe = () => { probed = null; };

  const VERTEX = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  // 1回目：色・明るさ・シャープ・新しい効果（周りの画素はここで直接読む）
  const BASE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_src;
uniform sampler2D u_tone;
uniform vec2 u_px;
uniform bool u_useMatrix;
uniform mat3 u_matrix;
uniform vec3 u_offset;
uniform bool u_useTone;
uniform float u_vibrance;
uniform float u_shadows;
uniform float u_highlights;
uniform float u_lod;
uniform float u_sharpen;
uniform int u_radius;
uniform float u_weights[3];
uniform float u_cas;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float g_local = 0.5;
vec3 tone(vec3 c) {
  if (!u_useTone) { return c; }
  vec3 t = clamp(c, 0.0, 1.0) * (64.0 / 65.0) + 0.5 / 65.0;
  return vec3(texture(u_tone, vec2(t.r, 0.5)).r, texture(u_tone, vec2(t.g, 0.5)).g, texture(u_tone, vec2(t.b, 0.5)).b);
}
vec3 base(vec2 uv) {
  vec3 c = textureLod(u_src, uv, 0.0).rgb;
  if (u_useMatrix) { c = clamp(u_matrix * c + u_offset, 0.0, 1.0); }
  if (u_vibrance != 0.0) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float amount = u_vibrance * (1.0 - (mx - mn));
    // 肌の色（赤 > 緑 > 青）は強く掛けない
    if (c.r > c.g && c.g > c.b) { amount *= 0.5; }
    c = clamp(mix(vec3(dot(c, LUMA)), c, 1.0 + amount), 0.0, 1.0);
  }
  if (u_shadows > 0.0) {
    float dark = 1.0 - g_local;
    c = pow(c, vec3(1.0 / (1.0 + u_shadows * 1.5 * dark * dark)));
  }
  if (u_highlights > 0.0) {
    float bright = g_local;
    c = pow(c, vec3(1.0 + u_highlights * 1.2 * bright * bright));
  }
  return tone(c);
}
void main() {
  if (u_shadows > 0.0 || u_highlights > 0.0) {
    g_local = dot(textureLod(u_src, v_uv, u_lod).rgb, LUMA);
  }
  vec3 c = base(v_uv);
  if (u_radius > 0 && u_sharpen != 0.0) {
    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int dy = -2; dy <= 2; dy++) {
      for (int dx = -2; dx <= 2; dx++) {
        if (abs(dx) > u_radius || abs(dy) > u_radius) { continue; }
        float w = u_weights[abs(dx)] * u_weights[abs(dy)];
        vec3 s = (dx == 0 && dy == 0) ? c : base(v_uv + vec2(float(dx), float(dy)) * u_px);
        sum += s * w;
        total += w;
      }
    }
    vec3 blurred = sum / total;
    c = clamp((1.0 + u_sharpen) * c - u_sharpen * blurred, 0.0, 1.0);
  }
  if (u_cas > 0.0) {
    vec3 n = base(v_uv + vec2(0.0, u_px.y)), s = base(v_uv - vec2(0.0, u_px.y));
    vec3 e = base(v_uv + vec2(u_px.x, 0.0)), w = base(v_uv - vec2(u_px.x, 0.0));
    vec3 mn = min(c, min(min(n, s), min(e, w)));
    vec3 mx = max(c, max(max(n, s), max(e, w)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
    vec3 weight = amp * (-1.0 / mix(8.0, 5.0, u_cas));
    c = clamp((c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), 0.0, 1.0);
  }
  outColor = vec4(c, 1.0);
}`;

  // ブルームの明るい所だけを取り出す（半分の大きさへ）
  const BRIGHT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform float u_slope;
uniform float u_intercept;
void main() {
  outColor = vec4(clamp(texture(u_tex, v_uv).rgb * u_slope + u_intercept, 0.0, 1.0), 1.0);
}`;

  // ガウスぼかし（横・縦の2回に分ける）
  const BLUR_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform vec2 u_dir;
uniform float u_sigma;
uniform int u_radius;
void main() {
  vec3 sum = texture(u_tex, v_uv).rgb;
  float total = 1.0;
  for (int i = 1; i <= 64; i++) {
    if (i > u_radius) { break; }
    float w = exp(-float(i * i) / (2.0 * u_sigma * u_sigma));
    sum += (texture(u_tex, v_uv + u_dir * float(i)).rgb + texture(u_tex, v_uv - u_dir * float(i)).rgb) * w;
    total += 2.0 * w;
  }
  outColor = vec4(sum / total, 1.0);
}`;

  // 2回目：ブルームを足す → ポスタライズ → 輪郭（周りの3×3）
  const STYLE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform sampler2D u_bloom;
uniform vec2 u_px;
uniform float u_bloomK;
uniform float u_levels;
uniform float u_edge;
uniform bool u_mono;
uniform float u_kernel[9];
uniform float u_bias;
const vec3 SAT0 = vec3(0.213, 0.715, 0.072);
vec3 pre(vec2 uv) {
  vec3 v = texture(u_tex, uv).rgb;
  if (u_bloomK > 0.0) { v = clamp(v + u_bloomK * texture(u_bloom, uv).rgb, 0.0, 1.0); }
  if (u_levels > 1.0) { v = min(floor(v * u_levels), u_levels - 1.0) / (u_levels - 1.0); }
  return v;
}
void main() {
  vec3 c = pre(v_uv);
  if (u_edge > 0.0) {
    vec3 acc = vec3(0.0);
    for (int dy = -1; dy <= 1; dy++) {
      for (int dx = -1; dx <= 1; dx++) {
        vec3 s = (dx == 0 && dy == 0) ? c : pre(v_uv + vec2(float(dx), float(dy)) * u_px);
        if (u_mono) { s = vec3(dot(s, SAT0)); }
        // SVG の feConvolveMatrix と同じ向き（下向きが正の座標で 180 度回した核）
        acc += s * u_kernel[(1 + dy) * 3 + (1 - dx)];
      }
    }
    acc = clamp(acc + u_bias, 0.0, 1.0);
    c = clamp((1.0 - u_edge) * c + u_edge * acc, 0.0, 1.0);
  }
  outColor = vec4(c, 1.0);
}`;

  // 3回目：RGBずらし → フィルム粒子 → 走査線
  const POST_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform vec2 u_px;
uniform float u_shift;
uniform float u_grain;
uniform float u_grainCell;
uniform float u_scan;
uniform float u_scanPeriod;
uniform float u_scanThick;
uniform float u_height;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float softLight(float b, float s) {
  if (s <= 0.5) { return b - (1.0 - 2.0 * s) * b * (1.0 - b); }
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}
void main() {
  vec3 c;
  if (u_shift != 0.0) {
    vec2 o = vec2(u_shift * u_px.x, 0.0);
    c = vec3(texture(u_tex, v_uv - o).r, texture(u_tex, v_uv).g, texture(u_tex, v_uv + o).b);
  } else {
    c = texture(u_tex, v_uv).rgb;
  }
  if (u_grain > 0.0) {
    float n = 0.5 + (noise(gl_FragCoord.xy / u_grainCell) - 0.5) * 0.6;
    c = mix(c, vec3(softLight(c.r, n), softLight(c.g, n), softLight(c.b, n)), u_grain);
  }
  if (u_scan > 0.0) {
    float y = u_height - gl_FragCoord.y;
    if (mod(y, u_scanPeriod) < u_scanThick) { c *= 1.0 - u_scan; }
  }
  outColor = vec4(c, 1.0);
}`;

  const PROGRAMS = {
    base: BASE_FRAGMENT, bright: BRIGHT_FRAGMENT, blur: BLUR_FRAGMENT, style: STYLE_FRAGMENT, post: POST_FRAGMENT
  };
  const KERNELS = {
    emboss: [-2, -1, 0, -1, 1, 1, 0, 1, 2],
    neon: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
    sketch: [1, 1, 1, 1, -8, 1, 1, 1, 1]
  };

  /** 1次元のガウスの重み（中心・1つ隣・2つ隣）と、使う半径 */
  const gaussianWeights = (sigma: number) => {
    const s = Math.max(0.05, sigma);
    const w = [0, 1, 2].map(i => Math.exp(-(i * i) / (2 * s * s)));
    const radius = s * 3 > 1.5 ? 2 : 1;
    return {weights: w, radius};
  };

  /**
   * 1つの canvas に WebGL2 で描く部品。
   * render(source, width, height, params, scale) は source（<video>・<canvas>・画像）を加工して canvas に描く。
   *   scale … 画面の 1px（CSS）が canvas の何 px か。ぼかしの半径・ずらし量・走査線の間隔に掛ける。
   * 失敗したら例外を投げる（呼び出し側が今の方式に戻す）。
   */
  const createProcessor = ({canvas = null, doc = document}: {canvas?: HTMLCanvasElement | null; doc?: Document} = {}) => {
    const target = canvas || doc.createElement('canvas');
    const gl = target.getContext('webgl2', contextOptions());
    if (!gl) { throw new Error('WebGL2 unavailable'); }
    let lost = false;
    const onLost = (e?: Loose) => { e.preventDefault(); lost = true; };
    target.addEventListener('webglcontextlost', onLost);
    const compile = (type?: Loose, source?: Loose) => {
      const shader = (gl as Loose).createShader(type);
      (gl as Loose).shaderSource(shader, source);
      (gl as Loose).compileShader(shader);
      if (!(gl as Loose).getShaderParameter(shader, (gl as Loose).COMPILE_STATUS)) {
        const log = (gl as Loose).getShaderInfoLog(shader);
        (gl as Loose).deleteShader(shader);
        throw new Error('shader: ' + log);
      }
      return shader;
    };
    const vertex = compile((gl as Loose).VERTEX_SHADER, VERTEX);
    const programs = {};
    const program = (name?: Loose) => {
      if ((programs as Loose)[name]) { return (programs as Loose)[name]; }
      const p = (gl as Loose).createProgram();
      (gl as Loose).attachShader(p, vertex);
      (gl as Loose).attachShader(p, compile((gl as Loose).FRAGMENT_SHADER, (PROGRAMS as Loose)[name]));
      (gl as Loose).bindAttribLocation(p, 0, 'a_pos');
      (gl as Loose).linkProgram(p);
      if (!(gl as Loose).getProgramParameter(p, (gl as Loose).LINK_STATUS)) { throw new Error('link: ' + (gl as Loose).getProgramInfoLog(p)); }
      const uniforms = {};
      const count = (gl as Loose).getProgramParameter(p, (gl as Loose).ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const info = (gl as Loose).getActiveUniform(p, i);
        const key = info.name.replace(/\[0\]$/, '');
        (uniforms as Loose)[key] = (gl as Loose).getUniformLocation(p, info.name);
      }
      return ((programs as Loose)[name] = {p, u: uniforms});
    };
    const quad = (gl as Loose).createBuffer();
    (gl as Loose).bindBuffer((gl as Loose).ARRAY_BUFFER, quad);
    (gl as Loose).bufferData((gl as Loose).ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), (gl as Loose).STATIC_DRAW);
    (gl as Loose).enableVertexAttribArray(0);
    (gl as Loose).vertexAttribPointer(0, 2, (gl as Loose).FLOAT, false, 0, 0);

    // 作る・大きさを変える時は使っていない番号（7）に付ける。描く時に読む番号へ付けると、
    // 書き込み先を同時に読むことになって描けない（INVALID_OPERATION）
    const SPARE_UNIT = 7;
    const makeTexture = (filter = (gl as Loose).LINEAR) => {
      (gl as Loose).activeTexture((gl as Loose).TEXTURE0 + SPARE_UNIT);
      const t = (gl as Loose).createTexture();
      (gl as Loose).bindTexture((gl as Loose).TEXTURE_2D, t);
      (gl as Loose).texParameteri((gl as Loose).TEXTURE_2D, (gl as Loose).TEXTURE_MIN_FILTER, filter);
      (gl as Loose).texParameteri((gl as Loose).TEXTURE_2D, (gl as Loose).TEXTURE_MAG_FILTER, (gl as Loose).LINEAR);
      (gl as Loose).texParameteri((gl as Loose).TEXTURE_2D, (gl as Loose).TEXTURE_WRAP_S, (gl as Loose).CLAMP_TO_EDGE);
      (gl as Loose).texParameteri((gl as Loose).TEXTURE_2D, (gl as Loose).TEXTURE_WRAP_T, (gl as Loose).CLAMP_TO_EDGE);
      return t;
    };
    const srcTexture = makeTexture();
    const toneTexture = makeTexture();
    let toneKey = '';
    const targets = {};
    const renderTarget = (name?: Loose, w?: Loose, h?: Loose) => {
      let t = (targets as Loose)[name];
      if (t && t.w === w && t.h === h) { return t; }
      if (!t) { t = (targets as Loose)[name] = {tex: makeTexture(), fb: (gl as Loose).createFramebuffer(), w: 0, h: 0}; }
      (gl as Loose).activeTexture((gl as Loose).TEXTURE0 + SPARE_UNIT);
      (gl as Loose).bindTexture((gl as Loose).TEXTURE_2D, t.tex);
      (gl as Loose).texImage2D((gl as Loose).TEXTURE_2D, 0, (gl as Loose).RGBA8, w, h, 0, (gl as Loose).RGBA, (gl as Loose).UNSIGNED_BYTE, null);
      (gl as Loose).bindFramebuffer((gl as Loose).FRAMEBUFFER, t.fb);
      (gl as Loose).framebufferTexture2D((gl as Loose).FRAMEBUFFER, (gl as Loose).COLOR_ATTACHMENT0, (gl as Loose).TEXTURE_2D, t.tex, 0);
      t.w = w; t.h = h;
      return t;
    };
    const bind = (unit?: Loose, texture?: Loose) => {
      (gl as Loose).activeTexture((gl as Loose).TEXTURE0 + unit);
      (gl as Loose).bindTexture((gl as Loose).TEXTURE_2D, texture);
    };
    const draw = (out?: Loose, w?: Loose, h?: Loose) => {
      (gl as Loose).activeTexture((gl as Loose).TEXTURE0 + SPARE_UNIT);
      (gl as Loose).bindTexture((gl as Loose).TEXTURE_2D, null);
      (gl as Loose).bindFramebuffer((gl as Loose).FRAMEBUFFER, out ? out.fb : null);
      (gl as Loose).viewport(0, 0, w, h);
      (gl as Loose).drawArrays((gl as Loose).TRIANGLE_STRIP, 0, 4);
    };
    const blur = (input?: Loose, temp?: Loose, w?: Loose, h?: Loose, sigma?: Loose) => {
      const prog = program('blur');
      (gl as Loose).useProgram(prog.p);
      (gl as Loose).uniform1i(prog.u.u_tex, 0);
      (gl as Loose).uniform1f(prog.u.u_sigma, sigma);
      (gl as Loose).uniform1i(prog.u.u_radius, Math.min(64, Math.max(1, Math.ceil(sigma * 3))));
      bind(0, input.tex);
      (gl as Loose).uniform2f(prog.u.u_dir, 1 / w, 0);
      draw(temp, w, h);
      bind(0, temp.tex);
      (gl as Loose).uniform2f(prog.u.u_dir, 0, 1 / h);
      draw(input, w, h);
    };

    const render = (source: TexImageSource & {videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number; height?: number}, width: number, height: number, params: ScreenFilterGlParams, scale = 1): boolean => {
      if (lost || (gl as Loose).isContextLost()) { throw new Error('WebGL context lost'); }
      const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
      if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
      const sw = source.videoWidth || source.naturalWidth || source.width || w;
      const sh = source.videoHeight || source.naturalHeight || source.height || h;
      const useLocal = params.shadows > 0 || params.highlights > 0;
      // 映像を GPU へ（映像の許可が無いと SecurityError になる → 呼び出し側で今の方式へ）
      bind(0, srcTexture);
      (gl as Loose).pixelStorei((gl as Loose).UNPACK_FLIP_Y_WEBGL, true);
      (gl as Loose).texImage2D((gl as Loose).TEXTURE_2D, 0, (gl as Loose).RGBA, (gl as Loose).RGBA, (gl as Loose).UNSIGNED_BYTE, source);
      (gl as Loose).pixelStorei((gl as Loose).UNPACK_FLIP_Y_WEBGL, false);
      (gl as Loose).texParameteri((gl as Loose).TEXTURE_2D, (gl as Loose).TEXTURE_MIN_FILTER, useLocal ? (gl as Loose).LINEAR_MIPMAP_LINEAR : (gl as Loose).LINEAR);
      if (useLocal) { (gl as Loose).generateMipmap((gl as Loose).TEXTURE_2D); }
      if (params.tone) {
        const key = params.tone.map((t?: Loose) => t.join(',')).join('|');
        if (key !== toneKey) {
          toneKey = key;
          const data = new Uint8Array(65 * 4);
          for (let i = 0; i < 65; i++) {
            for (let ch = 0; ch < 3; ch++) { data[i * 4 + ch] = Math.round(Math.max(0, Math.min(1, params.tone[ch]?.[i] ?? 0)) * 255); }
            data[i * 4 + 3] = 255;
          }
          bind(1, toneTexture);
          (gl as Loose).texImage2D((gl as Loose).TEXTURE_2D, 0, (gl as Loose).RGBA8, 65, 1, 0, (gl as Loose).RGBA, (gl as Loose).UNSIGNED_BYTE, data);
        }
      }
      const needStyle = !!(params.bloom || params.posterize > 1 || params.edge);
      const needPost = !!(params.rgbShift || params.grain || params.scanlines);
      const needBlur = params.blur > 0;
      const passes = 1 + (needStyle ? 1 : 0) + (needPost ? 1 : 0);
      let remaining = passes;
      const ping = () => renderTarget('a', w, h), pong = () => renderTarget('b', w, h);
      let current: Loose = null;
      const nextTarget = () => {
        remaining--;
        if (remaining === 0 && !needBlur) { return null; }
        return current === (targets as Loose).a ? pong() : ping();
      };

      // 1回目
      {
        const prog = program('base');
        (gl as Loose).useProgram(prog.p);
        (gl as Loose).uniform1i(prog.u.u_src, 0);
        (gl as Loose).uniform1i(prog.u.u_tone, 1);
        (gl as Loose).uniform2f(prog.u.u_px, 1 / w, 1 / h);
        const m = params.matrix;
        (gl as Loose).uniform1i(prog.u.u_useMatrix, m ? 1 : 0);
        if (m) {
          // mat3 は列ごとに並べる
          (gl as Loose).uniformMatrix3fv(prog.u.u_matrix, false, [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);
          (gl as Loose).uniform3f(prog.u.u_offset, m[0][3], m[1][3], m[2][3]);
        }
        (gl as Loose).uniform1i(prog.u.u_useTone, params.tone ? 1 : 0);
        (gl as Loose).uniform1f(prog.u.u_vibrance, params.vibrance || 0);
        (gl as Loose).uniform1f(prog.u.u_shadows, params.shadows || 0);
        (gl as Loose).uniform1f(prog.u.u_highlights, params.highlights || 0);
        (gl as Loose).uniform1f(prog.u.u_lod, Math.max(0, Math.log2(Math.max(sw, sh) / 24)));
        const g = gaussianWeights(0.6 * scale);
        (gl as Loose).uniform1f(prog.u.u_sharpen, params.sharpen || 0);
        (gl as Loose).uniform1i(prog.u.u_radius, params.sharpen ? g.radius : 0);
        (gl as Loose).uniform1fv(prog.u.u_weights, g.weights);
        (gl as Loose).uniform1f(prog.u.u_cas, params.cas || 0);
        bind(0, srcTexture);
        bind(1, toneTexture);
        const out = nextTarget();
        draw(out, w, h);
        current = out;
      }
      if (needStyle) {
        let bloomTex = null;
        if (params.bloom) {
          const hw = Math.max(1, Math.round(w / 2)), hh = Math.max(1, Math.round(h / 2));
          const bright = renderTarget('half', hw, hh), temp = renderTarget('halfTemp', hw, hh);
          const prog = program('bright');
          (gl as Loose).useProgram(prog.p);
          (gl as Loose).uniform1i(prog.u.u_tex, 0);
          (gl as Loose).uniform1f(prog.u.u_slope, params.bloom.slope);
          (gl as Loose).uniform1f(prog.u.u_intercept, params.bloom.intercept);
          bind(0, current.tex);
          draw(bright, hw, hh);
          blur(bright, temp, hw, hh, Math.max(0.5, params.bloom.radius * scale / 2));
          bloomTex = bright.tex;
        }
        const prog = program('style');
        (gl as Loose).useProgram(prog.p);
        (gl as Loose).uniform1i(prog.u.u_tex, 0);
        (gl as Loose).uniform1i(prog.u.u_bloom, 1);
        (gl as Loose).uniform2f(prog.u.u_px, 1 / w, 1 / h);
        (gl as Loose).uniform1f(prog.u.u_bloomK, params.bloom ? params.bloom.k : 0);
        (gl as Loose).uniform1f(prog.u.u_levels, params.posterize > 1 ? params.posterize : 0);
        const edge = params.edge;
        (gl as Loose).uniform1f(prog.u.u_edge, edge ? edge.amount : 0);
        (gl as Loose).uniform1i(prog.u.u_mono, edge && edge.style === 'sketch' ? 1 : 0);
        (gl as Loose).uniform1fv(prog.u.u_kernel, (KERNELS as Loose)[edge ? edge.style : 'sketch'] || KERNELS.sketch);
        (gl as Loose).uniform1f(prog.u.u_bias, edge ? (edge.style === 'emboss' ? 0.5 : edge.style === 'sketch' ? 1 : 0) : 0);
        bind(0, current.tex);
        bind(1, bloomTex || current.tex);
        const out = nextTarget();
        draw(out, w, h);
        current = out;
      }
      if (needPost) {
        const prog = program('post');
        (gl as Loose).useProgram(prog.p);
        (gl as Loose).uniform1i(prog.u.u_tex, 0);
        (gl as Loose).uniform2f(prog.u.u_px, 1 / w, 1 / h);
        (gl as Loose).uniform1f(prog.u.u_shift, (params.rgbShift || 0) * scale);
        (gl as Loose).uniform1f(prog.u.u_grain, params.grain ? params.grain.amount : 0);
        (gl as Loose).uniform1f(prog.u.u_grainCell, params.grain ? Math.max(1, params.grain.size / 0.8 * scale) : 1);
        (gl as Loose).uniform1f(prog.u.u_scan, params.scanlines ? params.scanlines.opacity : 0);
        (gl as Loose).uniform1f(prog.u.u_scanPeriod, params.scanlines ? Math.max(1, params.scanlines.period * scale) : 1);
        (gl as Loose).uniform1f(prog.u.u_scanThick, Math.max(1, scale));
        (gl as Loose).uniform1f(prog.u.u_height, h);
        bind(0, current.tex);
        const out = nextTarget();
        draw(out, w, h);
        current = out;
      }
      if (needBlur) {
        // CSS の blur(px) は SVG フィルターの後。最後の結果をぼかして画面へ
        const temp = current === (targets as Loose).a ? pong() : ping();
        const prog = program('blur');
        const sigma = params.blur * scale;
        (gl as Loose).useProgram(prog.p);
        (gl as Loose).uniform1i(prog.u.u_tex, 0);
        (gl as Loose).uniform1f(prog.u.u_sigma, sigma);
        (gl as Loose).uniform1i(prog.u.u_radius, Math.min(64, Math.max(1, Math.ceil(sigma * 3))));
        bind(0, current.tex);
        (gl as Loose).uniform2f(prog.u.u_dir, 1 / w, 0);
        draw(temp, w, h);
        bind(0, temp.tex);
        (gl as Loose).uniform2f(prog.u.u_dir, 0, 1 / h);
        draw(null, w, h);
      }
      const error = (gl as Loose).getError();
      if (error !== (gl as Loose).NO_ERROR && error !== (gl as Loose).CONTEXT_LOST_WEBGL) { throw new Error('WebGL error ' + error); }
      return true;
    };
    const dispose = () => {
      target.removeEventListener('webglcontextlost', onLost);
      const lose = (gl as Loose).getExtension('WEBGL_lose_context');
      lose && lose.loseContext();
    };
    return {canvas: target, render, dispose, get lost() { return lost || (gl as Loose).isContextLost(); }};
  };

  /**
   * 再生中の動画の上に canvas を重ねて、コマが来るたびに描く。
   * onStatus: 'active'（描いている）/ 'waiting'（映像待ち）/ 'hidden'（タブが裏）/
   *           'unsupported'（この映像は読めない）/ 'unavailable'（GPU を使えない）/ 'off'
   */
  const createOverlay = ({getVideo, onStatus = () => {}, doc = document, win = window}: {getVideo: () => Loose; onStatus?: (status: ScreenFilterGlStatus) => void; doc?: Document; win?: Window & typeof globalThis}) => {
    let options = {enabled: false}, running = false, video: Loose = null, source: Loose = null;
    let canvas: Loose = null, processor: Loose = null, status = '', failedKey = '', sourceKey = '';
    let frameHandle = 0, frameKind = '', attached: Loose = [], resizer: Loose = null, observer: Loose = null, broken = false;
    const MAX_W = 3840, MAX_H = 2160;
    const events = ['play', 'pause', 'seeked', 'loadeddata', 'loadedmetadata', 'emptied', 'resize'];
    const report = (next?: Loose) => { if (next !== status) { status = next; (onStatus as Loose)(next); } };
    const cancel = () => {
      if (!frameHandle) { return; }
      if (frameKind === 'video' && source && source.cancelVideoFrameCallback) { source.cancelVideoFrameCallback(frameHandle); }
      else if (frameKind === 'raf') { win.cancelAnimationFrame(frameHandle); }
      else { win.clearTimeout(frameHandle); }
      frameHandle = 0;
    };
    const hide = () => { if (canvas) { canvas.style.display = 'none'; } };
    const detach = () => {
      cancel();
      resizer && resizer.disconnect();
      resizer = null;
      attached.forEach(([el, type, fn]: Loose) => el.removeEventListener(type, fn));
      attached = [];
      video = source = null;
    };
    const sync = () => {
      const found = getVideo();
      const next = found && found.isConnected !== false && found.parentNode ? found : null;
      const drawable = next && (next.drawableElement || next);
      if (next !== video || drawable !== source || (canvas && next && canvas.parentNode !== next.parentNode)) {
        detach();
        video = next; source = drawable;
        if (video) {
          const wakeUp = () => wake();
          events.forEach(type => { video.addEventListener(type, wakeUp); attached.push([video, type, wakeUp]); });
          if (source && source !== video) {
            events.forEach(type => { source.addEventListener(type, wakeUp); attached.push([source, type, wakeUp]); });
          }
          if (win.ResizeObserver) { resizer = new win.ResizeObserver(wakeUp); resizer.observe(video); }
          if (canvas && canvas.parentNode !== video.parentNode) { video.after(canvas); }
        }
      }
      const key = source ? (source.currentSrc || source.src || '') : '';
      if (key !== sourceKey) { sourceKey = key; hide(); }
      return !!video;
    };
    const schedule = () => {
      if (!running || frameHandle || broken || doc.hidden || !source || source.tagName !== 'VIDEO') { return; }
      if (source.paused || source.ended) { return; }
      if (typeof source.requestVideoFrameCallback === 'function') {
        frameKind = 'video';
        frameHandle = source.requestVideoFrameCallback(() => { frameHandle = 0; drawFrame(); });
      } else {
        frameKind = 'raf';
        frameHandle = win.requestAnimationFrame(() => { frameHandle = 0; drawFrame(); });
      }
    };
    const drawFrame = () => {
      if (!running || doc.hidden || broken || !sync()) { return; }
      if (!source || source.tagName !== 'VIDEO') { hide(); report('unsupported'); return; }
      if (failedKey && failedKey === sourceKey) { hide(); report('unsupported'); return; }
      if (!source.videoWidth || !source.videoHeight || source.readyState < 2) { hide(); report('waiting'); return; }
      const vw = source.videoWidth, vh = source.videoHeight;
      const ew = video.offsetWidth, eh = video.offsetHeight;
      if (!ew || !eh) { hide(); report('waiting'); return; }
      const fit = Math.min(ew / vw, eh / vh), cw = vw * fit, ch = vh * fit;
      const dpr = Math.max(1, win.devicePixelRatio || 1);
      const pixel = Math.min(dpr, MAX_W / cw, MAX_H / ch);
      try {
        if (!canvas) {
          canvas = doc.createElement('canvas');
          canvas.className = 'zenzaScreenFilterGpu';
          canvas.setAttribute('aria-hidden', 'true');
          canvas.style.cssText = 'position:absolute;z-index:5;pointer-events:none;display:none;';
          video.after(canvas);
          processor = createProcessor({canvas, doc});
        }
        processor.render(source, cw * pixel, ch * pixel, (options as Loose).params, pixel);
      } catch (error) {
        hide();
        const message = String(error && ((error as Loose).name || '') + ' ' + ((error as Loose).message || ''));
        if (/SecurityError|cross-origin|tainted/i.test(message)) {
          // この映像だけ読めない（配信元の許可が無い）。映像が変われば試し直す
          failedKey = sourceKey;
          report('unsupported');
        } else {
          broken = true;
          cancel();
          report('unavailable');
        }
        return;
      }
      Object.assign(canvas.style, {
        display: 'block',
        left: `${video.offsetLeft + (ew - cw) / 2}px`, top: `${video.offsetTop + (eh - ch) / 2}px`,
        width: `${cw}px`, height: `${ch}px`,
        transform: `scale(${(options as Loose).flipH ? -1 : 1}, ${(options as Loose).flipV ? -1 : 1})`
      });
      report('active');
      schedule();
    };
    const wake = () => {
      if (!running) { return; }
      if (!sync()) { report('waiting'); return; }
      if (doc.hidden) { cancel(); hide(); report('hidden'); return; }
      cancel();
      drawFrame();
    };
    const onVisibility = () => wake();
    const stop = () => {
      running = false;
      observer && observer.disconnect();
      observer = null;
      doc.removeEventListener('visibilitychange', onVisibility);
      detach();
      hide();
      report('off');
    };
    const update = (next: Partial<ScreenFilterGlOverlayOptions>) => {
      options = Object.assign({}, options, next);
      if (!options.enabled) { if (running) { stop(); } return; }
      if (broken) { report('unavailable'); return; }
      if (!running) {
        running = true;
        doc.addEventListener('visibilitychange', onVisibility);
        if (win.MutationObserver && doc.body) {
          // 動画の要素が入れ替わったら付け直す
          observer = new win.MutationObserver(() => {
            const found = getVideo();
            if (found !== video || (video && (video.drawableElement || video) !== source)) { wake(); }
          });
          observer.observe(doc.body, {childList: true, subtree: true});
        }
      }
      wake();
    };
    const destroy = () => {
      stop();
      processor && processor.dispose();
      processor = null;
      canvas && canvas.remove();
      canvas = null;
    };
    return {update, destroy, get status() { return status; }};
  };

  return {probe, resetProbe, setAllowSoftwareForTest, createProcessor, createOverlay, gaussianWeights, KERNELS};
})();

export {ScreenFilterGL};
