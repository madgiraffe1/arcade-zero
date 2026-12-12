/** Arcade Zero · WebGL2 sprite renderer with instancing, generated normals,
 * optional bloom, color grading and an interactive layer inspector. */

export const MAX_LIGHTS = 12;
export type ColorGradePreset = 'hd2d-filmic' | 'gba-32bit' | 'neogeo-warm' | 'outrun-synth';
export type RetroFilterMode = 0 | 1 | 2; // 0=Clean HD-2D, 1=GBA LCD, 2=Arcade CRT

export interface Hd2dTexture {
  id: string;
  albedo: WebGLTexture;
  normal: WebGLTexture;
  emissive: WebGLTexture | null;
  width: number;
  height: number;
  hasGeneratedNormal: boolean;
  vramBytes: number;
}

export interface PointLight2D {
  x: number;
  y: number;
  z: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  intensity: number;
}

export interface SpriteDrawItem {
  tex: Hd2dTexture;
  x: number;
  y: number;
  z?: number;
  w: number;
  h: number;
  rot?: number;
  u0?: number;
  v0?: number;
  uW?: number;
  vH?: number;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  hitFlash?: number;
  grayscale?: number;
  flipX?: boolean;
  rimStrength?: number;
  emissiveBoost?: number;
  unlit?: boolean;
  additive?: boolean;
  order: number;
  // Secondary vertex motion (feet anchored on bottom!)
  squashX?: number;
  squashY?: number;
  shearX?: number;
  waveAmp?: number;
  // Optional X-RAY layer index (0..4)
  xrayLayer?: number;
}

export interface RendererStats {
  drawCalls: number;
  instanceCount: number;
  textureCount: number;
  vramMB: number; // Registered textures only, in MiB.
  renderTargetMB: number; // Logical scene + bloom storage, excludes the screen.
  gpuNormalGenMs: number;
  fps: number;
}

// ── MINIMAL 4x4 MATRIX MATH (35 LINES, ZERO THREE.JS!) ──────────────────────
function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4LookAt(eye: [number, number, number], target: [number, number, number]): Float32Array {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx; // up=(0,1,0) x z
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
  m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
  m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[15] = 1;
  return m;
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// ── FULLSCREEN QUAD VERTEX SHADER ───────────────────────────────────────────
const FS_VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) << 1, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// ── GPU LOAD-TIME INK-SUPPRESSED JFA-SDF NORMAL GENERATOR SHADERS ───────────
const JFA_SEED_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAlbedo;
out vec4 fragColor;
void main() {
  float a = texture(uAlbedo, vUv).a;
  // Seed transparent pixels as boundary targets so opaque pixels find distance to nearest silhouette edge!
  if (a < 0.12) fragColor = vec4(vUv, 0.0, 1.0);
  else fragColor = vec4(-1.0, -1.0, 0.0, 1.0);
}`;

const JFA_STEP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uStep;
out vec4 fragColor;
void main() {
  vec2 bestSeed = vec2(-1.0);
  float bestDist = 1e9;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 suv = clamp(vUv + vec2(float(dx), float(dy)) * uTexel * uStep, vec2(0.0), vec2(1.0));
      vec2 seed = texture(uPrev, suv).xy;
      if (seed.x >= 0.0) {
        vec2 d = seed - vUv;
        float dd = dot(d, d);
        if (dd < bestDist) {
          bestDist = dd;
          bestSeed = seed;
        }
      }
    }
  }
  fragColor = vec4(bestSeed, 0.0, 1.0);
}`;

const GPU_NORMAL_SYNTH_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAlbedo;
uniform sampler2D uSdfSeed;
uniform vec2 uTexel;
uniform float uIsSprite;   // 1.0 = transparent sprite (JFA pillow + ink-suppressed relief), 0.0 = opaque surface
uniform float uStrength;
out vec4 fragColor;

float inkSuppressedLuma(vec2 uv) {
  vec4 c = texture(uAlbedo, clamp(uv, vec2(0.0), vec2(1.0)));
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  // Smoothly lift jet-black comic ink outlines toward local mid-tone floor so ink lines don't carve plastic cliffs!
  return mix(0.28, l, smoothstep(0.06, 0.24, l)) * c.a;
}

float sdfDist(vec2 uv) {
  vec2 s = texture(uSdfSeed, clamp(uv, vec2(0.0), vec2(1.0))).xy;
  if (s.x < 0.0) return 0.12;
  return length((uv - s) / max(uTexel, vec2(1e-5)));
}

void main() {
  vec4 center = texture(uAlbedo, vUv);
  if (uIsSprite > 0.5 && center.a < 0.04) {
    fragColor = vec4(0.5, 0.5, 1.0, 0.0);
    return;
  }

  // Multi-scale ink-suppressed relief slopes (fine + medium + macro smoothing!)
  vec2 grad = vec2(0.0);
  float radii[3] = float[3](1.0, 2.5, 5.5);
  float weights[3] = float[3](0.45, 0.35, 0.20);
  for (int i = 0; i < 3; i++) {
    vec2 o = uTexel * radii[i];
    float gx = inkSuppressedLuma(vUv + vec2(o.x, 0.0)) - inkSuppressedLuma(vUv - vec2(o.x, 0.0));
    float gy = inkSuppressedLuma(vUv + vec2(0.0, o.y)) - inkSuppressedLuma(vUv - vec2(0.0, o.y));
    grad += vec2(gx, gy) * weights[i];
  }

  vec3 n;
  if (uIsSprite > 0.5) {
    // True smooth 3D rounded pillow dome from JFA Euclidean distance field!
    float dC = sdfDist(vUv);
    float dR = sdfDist(vUv + vec2(uTexel.x * 2.0, 0.0));
    float dL = sdfDist(vUv - vec2(uTexel.x * 2.0, 0.0));
    float dU = sdfDist(vUv + vec2(0.0, uTexel.y * 2.0));
    float dD = sdfDist(vUv - vec2(0.0, uTexel.y * 2.0));
    vec2 sdfGrad = vec2(dR - dL, dU - dD) * 0.25;
    // Dome slope tapers gracefully toward center so chest/helmets feel smoothly cylindrical/spherical!
    float domeFactor = exp(-dC * 0.055) * 1.15 + 0.24;
    vec2 pillow = -sdfGrad * domeFactor;
    // OpenGL +Y up (remember WebGL UV y=0 is bottom for flipped uploads)
    n = normalize(vec3(pillow.x - grad.x * uStrength, pillow.y - grad.y * uStrength, 1.0));
  } else {
    n = normalize(vec3(-grad.x * uStrength * 1.65, -grad.y * uStrength * 1.65, 1.0));
  }

  fragColor = vec4(n * 0.5 + 0.5, center.a);
}`;

// ── INSTANCED 2.5D HD-2D SPRITE SHADER (WITH VERTEX DEFORM + RIM + CEL-SPEC) ─
const SPRITE_INST_VERT = `#version 300 es
precision highp float;

// Base unit quad vertices [-0.5 .. +0.5]
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;

// Per-instance attributes (4 floats each x 5 = 20 floats/instance)
layout(location = 2) in vec4 iTransform;  // x, y, z, rot
layout(location = 3) in vec4 iSizeUvFlip; // w, h, flipX, flags (bit0=unlit)
layout(location = 4) in vec4 iUvRect;     // u0, v0, uW, vH
layout(location = 5) in vec4 iColor;      // r, g, b, a
layout(location = 6) in vec4 iFx;         // hitFlash, grayscale, rimStrength, emissiveBoost
layout(location = 7) in vec4 iDeform;     // squashX, squashY, shearX, waveAmp

uniform mat4 uViewProj;
uniform float uTime;

out vec2 vUv;
out vec3 vWorldPos;
out vec4 vColor;
out vec4 vFx;
out float vFlipX;
out float vUnlit;

void main() {
  vec2 local = aPos;
  // Anchor squash/stretch & shear cleanly at sprite bottom (aPos.y = -0.5) so feet NEVER float!
  float footH = local.y + 0.5; // 0 at feet -> 1 at head
  local.x *= iDeform.x;
  local.y = -0.5 + footH * iDeform.y;
  local.x += footH * iDeform.z;
  if (abs(iDeform.w) > 0.0001) {
    local.x += sin(uTime * 8.5 + footH * 5.0) * iDeform.w * footH;
  }

  vec2 scaled = local * iSizeUvFlip.xy;
  float c = cos(iTransform.w);
  float s = sin(iTransform.w);
  vec2 rotP = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
  vec3 wp = vec3(iTransform.xy + rotP, iTransform.z);

  float ux = iSizeUvFlip.z < 0.0 ? (1.0 - aUv.x) : aUv.x;
  vUv = iUvRect.xy + vec2(ux, aUv.y) * iUvRect.zw;
  vWorldPos = wp;
  vColor = iColor;
  vFx = iFx;
  vFlipX = iSizeUvFlip.z;
  vUnlit = iSizeUvFlip.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

const SPRITE_INST_FRAG = `#version 300 es
precision highp float;
#define MAX_LIGHTS ${MAX_LIGHTS}

in vec2 vUv;
in vec3 vWorldPos;
in vec4 vColor;
in vec4 vFx;
in float vFlipX;
in float vUnlit;

uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform sampler2D uEmissive;
uniform float uHasEmissive;
uniform float uDynamicLight;
uniform float uDebugMode; // 0=normal lit, 1=live normal map card (X-RAY!)
uniform vec3 uAmbient;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform int uLightCount;
uniform vec4 uLightPosRad[MAX_LIGHTS];
uniform vec4 uLightColInt[MAX_LIGHTS];

out vec4 fragColor;

void main() {
  vec4 tex = texture(uAlbedo, vUv, -0.65);
  float alpha = tex.a * vColor.a;
  if (alpha < 0.03) discard;

  vec3 nTex = texture(uNormal, vUv).xyz * 2.0 - 1.0;
  nTex.x *= (vFlipX < 0.0 ? -1.0 : 1.0);
  vec3 N = normalize(vec3(nTex.xy * 1.18, max(0.32, nTex.z)));

  if (uDebugMode > 0.5) {
    fragColor = vec4(N * 0.5 + 0.5, alpha);
    return;
  }

  vec3 baseCol = tex.rgb * vColor.rgb;
  if (vUnlit > 0.5 || uDynamicLight < 0.01) {
    vec3 col = mix(baseCol, vec3(1.4, 1.35, 1.15), vFx.x * 0.85);
    fragColor = vec4(col, alpha);
    return;
  }

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 sunDir = normalize(uSunDir);
  vec3 sunH = normalize(sunDir + V);

  // Soft cel-stepped directional diffuse + crisp metallic specular highlight
  float rawDiff = clamp((dot(N, sunDir) + 0.35) / 1.35, 0.0, 1.0);
  float celDiff = mix(rawDiff, smoothstep(0.28, 0.72, rawDiff), 0.35);
  float sunSpec = pow(max(dot(N, sunH), 0.0), 26.0) * 0.45;

  // Dynamic Fresnel Rim Light along 3D pillow silhouette edges!
  float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.3);
  float sunSide = clamp(dot(normalize(N.xy + vec2(1e-4)), normalize(sunDir.xy + vec2(1e-4))) * 0.5 + 0.5, 0.0, 1.0);
  vec3 rimGlow = uSunColor * fresnel * sunSide * vFx.z * 0.72;

  vec3 dyn = vec3(0.0);
  vec3 dynRim = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 d = uLightPosRad[i].xyz - vWorldPos;
    float dist = length(d);
    float rad = uLightPosRad[i].w;
    float inten = uLightColInt[i].a;
    if (dist > rad * 1.55 || inten <= 0.001) continue;
    vec3 L = d / max(dist, 0.0001);
    float att = clamp(1.0 - dist / (rad * 1.55), 0.0, 1.0);
    att = att * att * (3.0 - 2.0 * att);
    float ndotl = clamp((dot(N, L) + 0.30) / 1.30, 0.0, 1.0);
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 28.0) * 0.85;
    dyn += uLightColInt[i].rgb * inten * att * (ndotl + spec);
    float lSide = clamp(dot(normalize(N.xy + vec2(1e-4)), normalize(L.xy + vec2(1e-4))) * 0.5 + 0.5, 0.0, 1.0);
    dynRim += uLightColInt[i].rgb * inten * att * fresnel * lSide * vFx.z * 0.95;
  }

  vec3 lit = baseCol * (uAmbient * 0.92 + uSunColor * (0.30 * celDiff + sunSpec) + dyn * 0.78) + rimGlow + dynRim;

  // HDR Emissive Glow (values > 1.0 feed directly into Dual-Kawase HDR Bloom!)
  if (uHasEmissive > 0.5) {
    vec4 em = texture(uEmissive, vUv);
    lit += em.rgb * em.a * (1.25 + vFx.w);
  } else if (vFx.w > 0.01) {
    lit += baseCol * vFx.w;
  }

  // Cool dim desaturation for acted SRPG units
  if (vFx.y > 0.01) {
    float lum = dot(lit, vec3(0.299, 0.587, 0.114));
    lit = mix(lit, vec3(lum * 0.58, lum * 0.64, lum * 0.74), vFx.y);
  }

  // Impact white-hot HDR hit-flash (triggers crisp momentary bloom pulse!)
  lit = mix(lit, vec3(1.65, 1.55, 1.30), vFx.x * 0.86);
  fragColor = vec4(lit, alpha);
}`;

// ── DUAL-KAWASE HDR BLOOM + COMPOSITE LUT + GBA/CRT POST-FX SHADERS ─────────
const BLOOM_EXTRACT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uTexel;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  // 5-tap smooth downsample + soft-knee HDR bright pass
  vec3 c = texture(uScene, vUv).rgb * 0.4;
  c += texture(uScene, vUv + vec2(uTexel.x, uTexel.y)).rgb * 0.15;
  c += texture(uScene, vUv + vec2(-uTexel.x, uTexel.y)).rgb * 0.15;
  c += texture(uScene, vUv + vec2(uTexel.x, -uTexel.y)).rgb * 0.15;
  c += texture(uScene, vUv + vec2(-uTexel.x, -uTexel.y)).rgb * 0.15;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.25;
  float soft = clamp((br - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  soft = soft * soft * (3.0 - 2.0 * soft);
  float contrib = max(soft * knee, br - uThreshold) / max(br, 1e-4);
  fragColor = vec4(max(vec3(0.0), c * contrib), 1.0);
}`;

const KAWASE_BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uOffset;
out vec4 fragColor;
void main() {
  vec3 sum = texture(uSrc, vUv).rgb * 0.28;
  sum += texture(uSrc, vUv + vec2(uOffset.x, uOffset.y)).rgb * 0.18;
  sum += texture(uSrc, vUv + vec2(-uOffset.x, uOffset.y)).rgb * 0.18;
  sum += texture(uSrc, vUv + vec2(uOffset.x, -uOffset.y)).rgb * 0.18;
  sum += texture(uSrc, vUv + vec2(-uOffset.x, -uOffset.y)).rgb * 0.18;
  fragColor = vec4(sum, 1.0);
}`;

const POST_COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBloomStrength;
uniform float uChromaAberration;
uniform float uZoomPunch;
uniform float uTiltShiftDof;     // 0..1 Square Enix Octopath HD-2D miniature tilt-shift bokeh!
uniform float uFocusY;           // Focal band vertical center (default 0.46)
uniform float uGodRayStrength;   // 0..1 Volumetric golden-hour sunbeams!
uniform vec3 uGodRayColor;
uniform int uGradeMode;   // 0=hd2d-filmic, 1=gba-32bit, 2=neogeo-warm, 3=outrun-synth
uniform int uRetroFilter; // 0=Clean HD-2D, 1=Subtle GBA LCD, 2=Subtle Arcade CRT
out vec4 fragColor;

vec3 acesTone(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 applyRetroGrade(vec3 c, int mode) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  if (mode == 1) {
    vec3 sat = mix(vec3(lum), c, 1.12);
    vec3 tint = mix(vec3(0.94, 0.98, 1.06), vec3(1.04, 1.02, 0.96), smoothstep(0.15, 0.85, lum));
    return clamp(sat * tint, 0.0, 1.0);
  } else if (mode == 2) {
    vec3 sat = mix(vec3(lum), c, 1.14);
    vec3 tint = mix(vec3(0.96, 0.96, 1.03), vec3(1.06, 1.01, 0.92), smoothstep(0.1, 0.8, lum));
    return clamp(sat * tint, 0.0, 1.0);
  } else if (mode == 3) {
    vec3 sat = mix(vec3(lum), c, 1.18);
    vec3 tint = mix(vec3(0.92, 0.95, 1.12), vec3(1.08, 0.96, 1.05), smoothstep(0.2, 0.85, lum));
    return clamp(sat * tint, 0.0, 1.0);
  }
  // Octopath Traveler HD-2D Warm Golden-Teal Filmic Grade!
  vec3 sat = mix(vec3(lum), c, 1.12);
  vec3 tint = mix(vec3(0.93, 0.97, 1.06), vec3(1.07, 1.01, 0.91), smoothstep(0.16, 0.84, lum));
  return clamp(sat * tint, 0.0, 1.0);
}

vec3 sampleTiltShiftBokeh(vec2 uv, float blurAmt) {
  vec2 tx = (1.0 / max(uResolution, vec2(1.0))) * blurAmt * 5.2;
  vec3 acc = texture(uScene, uv).rgb * 0.22;
  acc += texture(uScene, uv + vec2(tx.x, 0.0)).rgb * 0.11;
  acc += texture(uScene, uv - vec2(tx.x, 0.0)).rgb * 0.11;
  acc += texture(uScene, uv + vec2(0.0, tx.y)).rgb * 0.11;
  acc += texture(uScene, uv - vec2(0.0, tx.y)).rgb * 0.11;
  acc += texture(uScene, uv + vec2(tx.x * 0.72, tx.y * 0.72)).rgb * 0.085;
  acc += texture(uScene, uv + vec2(-tx.x * 0.72, tx.y * 0.72)).rgb * 0.085;
  acc += texture(uScene, uv + vec2(tx.x * 0.72, -tx.y * 0.72)).rgb * 0.085;
  acc += texture(uScene, uv + vec2(-tx.x * 0.72, -tx.y * 0.72)).rgb * 0.085;
  return acc;
}

void main() {
  vec2 uv = (vUv - 0.5) / (1.0 + uZoomPunch * 0.08) + 0.5;

  // Octopath Tilt-Shift Miniature Depth-of-Field Bokeh!
  float distFromFocus = abs(uv.y - uFocusY);
  float dofMask = uTiltShiftDof * smoothstep(0.20, 0.52, distFromFocus);

  vec3 sceneCol;
  if (uChromaAberration > 0.0005) {
    vec2 dir = (uv - 0.5) * uChromaAberration * 0.011;
    sceneCol.r = texture(uScene, uv + dir).r;
    sceneCol.g = texture(uScene, uv).g;
    sceneCol.b = texture(uScene, uv - dir).b;
  } else if (dofMask > 0.02) {
    sceneCol = sampleTiltShiftBokeh(uv, dofMask);
  } else {
    sceneCol = texture(uScene, uv).rgb;
  }

  vec3 bloomCol = texture(uBloom, uv).rgb;
  // Slightly amplify dreamy bokeh glow in out-of-focus background/foreground zones
  vec3 hdr = sceneCol + bloomCol * (uBloomStrength + dofMask * 0.22);

  // Volumetric Diagonal Golden-Hour God Rays (Octopath Traveler Sunbeams!)
  if (uGodRayStrength > 0.005) {
    float slant = uv.x * 0.78 + uv.y * 0.62;
    float rayA = pow(0.5 + 0.5 * sin(slant * 17.0 - uTime * 0.35), 4.0);
    float rayB = pow(0.5 + 0.5 * sin(slant * 29.0 + uTime * 0.22 + 1.8), 5.0);
    float topFade = smoothstep(0.10, 0.92, uv.y) * smoothstep(1.05, 0.12, uv.x);
    float beam = (rayA * 0.62 + rayB * 0.38) * topFade;
    hdr += uGodRayColor * beam * uGodRayStrength * 0.28;
  }

  vec3 tonemapped = mix(clamp(hdr, 0.0, 1.0), acesTone(hdr * 1.08), 0.42);
  vec3 graded = applyRetroGrade(tonemapped, uGradeMode);

  if (uRetroFilter == 1) {
    vec2 gbaCell = fract(uv * vec2(420.0, 236.0));
    float grid = smoothstep(0.0, 0.14, gbaCell.x) * smoothstep(0.0, 0.14, gbaCell.y);
    graded *= mix(0.88, 1.02, grid);
  } else if (uRetroFilter == 2) {
    float scan = 0.92 + 0.08 * sin(uv.y * uResolution.y * 1.57);
    graded *= scan;
  }

  // Soft Octopath warm storybook frame vignette
  vec2 d = (vUv - 0.5) * vec2(1.0, 1.06);
  graded *= mix(0.86, 1.0, smoothstep(0.78, 0.34, length(d)));

  fragColor = vec4(graded, 1.0);
}`;

interface FboTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class Hd2dRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly stageW: number;
  readonly stageH: number;

  // Programs
  private progJfaSeed!: WebGLProgram;
  private progJfaStep!: WebGLProgram;
  private progNormSynth!: WebGLProgram;
  private progSprite!: WebGLProgram;
  private progBloomExtract!: WebGLProgram;
  private progKawase!: WebGLProgram;
  private progComposite!: WebGLProgram;

  // Geometry
  private fsVao!: WebGLVertexArrayObject;
  private spriteVao!: WebGLVertexArrayObject;
  private instanceBuf!: WebGLBuffer;
  private readonly maxInstances = 2048;
  private readonly floatsPerInstance = 24;
  private instanceData = new Float32Array(2048 * 24);

  // Offscreen Post-FX FBOs
  private fboScene: FboTarget | null = null;
  private fboBloomA: FboTarget | null = null;
  private fboBloomB: FboTarget | null = null;
  private hasHalfFloat = false;

  // Camera & X-RAY State
  private viewProj = new Float32Array(16);
  private invCamDist = 14.5;
  private aspect = 16 / 9;
  private xrayFactor = 0; // 0=2D flat, 1=3D exploded X-RAY
  xrayEnabled = false;
  dynamicLight = true;
  gradePreset: ColorGradePreset = 'gba-32bit';
  retroFilter: RetroFilterMode = 0;
  bloomStrength = 0.42;
  bloomThreshold = 0.94;
  chromaAberration = 0;
  zoomPunch = 0;
  tiltShiftDof = 0;      // 0 = crisp flat, 0.85 = Octopath Traveler HD-2D miniature diorama DOF!
  focusY = 0.46;
  godRayStrength = 0;    // 0 = off, 0.75 = warm volumetric golden-hour sunbeams!
  godRayColor: [number, number, number] = [1.0, 0.82, 0.48];

  // Scene Lighting State
  ambient: [number, number, number] = [0.95, 0.90, 0.84];
  sunDir: [number, number, number] = [-0.45, 0.58, 0.68];
  sunColor: [number, number, number] = [1.0, 0.88, 0.72];
  private lightPosRad = new Float32Array(MAX_LIGHTS * 4);
  private lightColInt = new Float32Array(MAX_LIGHTS * 4);
  private lightCount = 0;

  // Texture registry & sprite queue
  private textures = new Map<string, Hd2dTexture>();
  private flatNormalTex!: WebGLTexture;
  private whiteTex!: WebGLTexture;
  private drawQueue: SpriteDrawItem[] = [];
  private elapsed = 0;
  private frameDrawCalls = 0;
  private frameInstances = 0;
  private totalGpuNormalMs = 0;
  private fpsSmooth = 60;

  readonly stats: RendererStats = {
    drawCalls: 0,
    instanceCount: 0,
    textureCount: 0,
    vramMB: 0,
    renderTargetMB: 0,
    gpuNormalGenMs: 0,
    fps: 60,
  };

  /** Optional logical framebuffer, displayed in a matching-aspect container. Omit for native DPR. */
  constructor(canvas: HTMLCanvasElement, stageW = 16, stageH = 9, private readonly grid?: readonly [number, number]) {
    if (grid) canvas.style.imageRendering = 'pixelated';
    this.canvas = canvas;
    this.stageW = stageW;
    this.stageH = stageH;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is required for Hd2dRenderer');
    this.gl = gl;
    this.hasHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));

    this.initPrograms();
    this.initBuffers();
    this.flatNormalTex = this.createSolidTex(128, 128, 255, 255);
    this.whiteTex = this.createSolidTex(255, 255, 255, 255);
    this.resize();
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`GLSL compile error:\n${log}`);
    }
    return s;
  }

  createProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compile(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`GLSL link error:\n${gl.getProgramInfoLog(p)}`);
    }
    return p;
  }

  private initPrograms(): void {
    this.progJfaSeed = this.createProgram(FS_VERT, JFA_SEED_FRAG);
    this.progJfaStep = this.createProgram(FS_VERT, JFA_STEP_FRAG);
    this.progNormSynth = this.createProgram(FS_VERT, GPU_NORMAL_SYNTH_FRAG);
    this.progSprite = this.createProgram(SPRITE_INST_VERT, SPRITE_INST_FRAG);
    this.progBloomExtract = this.createProgram(FS_VERT, BLOOM_EXTRACT_FRAG);
    this.progKawase = this.createProgram(FS_VERT, KAWASE_BLUR_FRAG);
    this.progComposite = this.createProgram(FS_VERT, POST_COMPOSITE_FRAG);
  }

  private initBuffers(): void {
    const gl = this.gl;
    this.fsVao = gl.createVertexArray()!;

    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);

    // Quad vertices (pos.xy, uv.xy) — 2 triangles via index buffer
    const quadVerts = new Float32Array([
      -0.5, -0.5, 0, 0,
       0.5, -0.5, 1, 0,
       0.5,  0.5, 1, 1,
      -0.5,  0.5, 0, 1,
    ]);
    const quadIdx = new Uint16Array([0, 1, 2, 0, 2, 3]);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, quadIdx, gl.STATIC_DRAW);

    // Dynamic Instanced Attribute Buffer (6 x vec4 = 24 floats = 96 bytes/instance)
    this.instanceBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
    const stride = this.floatsPerInstance * 4;
    for (let i = 0; i < 6; i++) {
      const loc = 2 + i;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, i * 16);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);
  }

  private createSolidTex(r: number, g: number, b: number, a: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return tex;
  }

  private createFbo(w: number, h: number, hdr = false): FboTarget {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const useHalf = hdr && this.hasHalfFloat;
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      useHalf ? gl.RGBA16F : gl.RGBA8,
      w,
      h,
      0,
      gl.RGBA,
      useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  private destroyFbo(t: FboTarget | null): void {
    if (!t) return;
    this.gl.deleteFramebuffer(t.fbo);
    this.gl.deleteTexture(t.tex);
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    const cssW = parent ? parent.clientWidth : window.innerWidth;
    const cssH = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = this.grid?.[0] ?? Math.max(2, Math.round(cssW * dpr));
    const ph = this.grid?.[1] ?? Math.max(2, Math.round(cssH * dpr));
    if (!this.fboScene || this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      this.destroyFbo(this.fboScene);
      this.destroyFbo(this.fboBloomA);
      this.destroyFbo(this.fboBloomB);
      this.fboScene = this.createFbo(pw, ph, true);
      const bw = Math.max(2, Math.round(pw / 2));
      const bh = Math.max(2, Math.round(ph / 2));
      this.fboBloomA = this.createFbo(bw, bh, true);
      this.fboBloomB = this.createFbo(bw, bh, true);
      const bytes = (pw * ph + 2 * bw * bh) * (this.hasHalfFloat ? 8 : 4);
      this.stats.renderTargetMB = Number((bytes / 1048576).toFixed(2));
    }
    this.aspect = pw / Math.max(1, ph);
    const fovRad = (34 * Math.PI) / 180;
    const distH = (this.stageH * 0.5) / Math.tan(fovRad * 0.5);
    const distW = (this.stageW * 0.5) / (Math.tan(fovRad * 0.5) * this.aspect);
    this.invCamDist = Math.max(distH, distW);
    this.updateCameraMatrix();
  }

  private updateCameraMatrix(): void {
    const fovRad = (34 * Math.PI) / 180;
    const proj = mat4Perspective(fovRad, this.aspect, 0.1, 100);
    const yaw = -0.52 * this.xrayFactor;
    const pitch = 0.20 * this.xrayFactor;
    const dist = this.invCamDist * (1 + 0.24 * this.xrayFactor);
    const eye: [number, number, number] = [
      Math.sin(yaw) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist,
    ];
    const view = mat4LookAt(eye, [0, 0, 0]);
    this.viewProj = mat4Mul(proj, view);
  }

  getViewProj(): Float32Array {
    return this.viewProj;
  }

  /** Converts pointer clientX/clientY to exact 16x9 stage world coordinates (x in [-8..8], y in [-4.5..4.5]) */
  clientToStage(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const fovRad = (34 * Math.PI) / 180;
    const halfH = Math.tan(fovRad * 0.5) * this.invCamDist;
    const halfW = halfH * this.aspect;
    const wx = ndcX * halfW;
    const wy = ndcY * halfH;
    if (Math.abs(wx) > this.stageW * 0.5 || Math.abs(wy) > this.stageH * 0.5) return null;
    return { x: wx, y: wy };
  }

  stageToScreen(wx: number, wy: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const fovRad = (34 * Math.PI) / 180;
    const halfH = Math.tan(fovRad * 0.5) * this.invCamDist;
    const halfW = halfH * this.aspect;
    return {
      x: ((wx / halfW) * 0.5 + 0.5) * rect.width,
      y: (-(wy / halfH) * 0.5 + 0.5) * rect.height,
    };
  }

  /**
   * Generates a crisp Ink-Suppressed JFA-SDF 3D Pillow Normal texture on the GPU.
   * ZERO bytes stored on disk!
   */
  private generateGpuNormal(
    albedoTex: WebGLTexture,
    w: number,
    h: number,
    mode: 'sprite' | 'surface',
    strength: number
  ): { tex: WebGLTexture; vramBytes: number } {
    const t0 = performance.now();
    const gl = this.gl;
    // Half-res normal texture for smooth bevel interpolation & 4x less VRAM (still ultra-crisp!)
    const nw = Math.max(64, Math.min(512, Math.round(w * 0.5)));
    const nh = Math.max(64, Math.min(512, Math.round(h * 0.5)));

    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.fsVao);
    gl.viewport(0, 0, nw, nh);

    let seedTex: WebGLTexture = this.flatNormalTex;
    let ping: FboTarget | null = null;
    let pong: FboTarget | null = null;

    if (mode === 'sprite') {
      ping = this.createFbo(nw, nh, true);
      pong = this.createFbo(nw, nh, true);

      // Pass 1: Seed transparent exterior pixels
      gl.bindFramebuffer(gl.FRAMEBUFFER, ping.fbo);
      gl.useProgram(this.progJfaSeed);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, albedoTex);
      gl.uniform1i(gl.getUniformLocation(this.progJfaSeed, 'uAlbedo'), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Passes 2..6: Jump Flood Algorithm (step 16 -> 8 -> 4 -> 2 -> 1)
      gl.useProgram(this.progJfaStep);
      const uPrev = gl.getUniformLocation(this.progJfaStep, 'uPrev');
      const uTexel = gl.getUniformLocation(this.progJfaStep, 'uTexel');
      const uStep = gl.getUniformLocation(this.progJfaStep, 'uStep');
      gl.uniform1i(uPrev, 0);
      gl.uniform2f(uTexel, 1 / nw, 1 / nh);

      let curPing = ping;
      let curPong = pong;
      for (const step of [16, 8, 4, 2, 1]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, curPong.fbo);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curPing.tex);
        gl.uniform1f(uStep, step);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const tmp: FboTarget = curPing;
        curPing = curPong;
        curPong = tmp;
      }
      ping = curPing;
      pong = curPong;
      seedTex = curPing.tex;
    }

    // Final Pass: Synthesize Ink-Suppressed Pillow / Multi-Scale Normal Map
    const outFbo = this.createFbo(nw, nh, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo.fbo);
    gl.useProgram(this.progNormSynth);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, albedoTex);
    gl.uniform1i(gl.getUniformLocation(this.progNormSynth, 'uAlbedo'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, seedTex);
    gl.uniform1i(gl.getUniformLocation(this.progNormSynth, 'uSdfSeed'), 1);
    gl.uniform2f(gl.getUniformLocation(this.progNormSynth, 'uTexel'), 1 / nw, 1 / nh);
    gl.uniform1f(gl.getUniformLocation(this.progNormSynth, 'uIsSprite'), mode === 'sprite' ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.progNormSynth, 'uStrength'), strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(outFbo.fbo);
    this.destroyFbo(ping);
    this.destroyFbo(pong);
    gl.bindVertexArray(null);

    this.totalGpuNormalMs += performance.now() - t0;
    this.stats.gpuNormalGenMs = Number(this.totalGpuNormalMs.toFixed(2));
    return { tex: outFbo.tex, vramBytes: nw * nh * 4 };
  }

  private loadImageEl(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load texture: ${url}`));
      img.src = url;
    });
  }

  private uploadTexture(src: TexImageSource, repeatX = false, nearest = false, mip = false): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    const filter = nearest ? gl.NEAREST : gl.LINEAR;
    // Filter down detailed source plates once per level. True pixel sheets stay nearest.
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  async loadTexture(
    id: string,
    albedoUrl: string,
    opts: {
      normalMode?: 'sprite' | 'surface' | 'flat';
      normalStrength?: number;
      emissiveUrl?: string;
      repeatX?: boolean;
      pixelArt?: boolean;
    } = {}
  ): Promise<Hd2dTexture> {
    const img = await this.loadImageEl(albedoUrl);
    const mip = !!this.grid && !opts.pixelArt && opts.normalMode !== 'surface';
    const albedo = this.uploadTexture(img, Boolean(opts.repeatX), Boolean(opts.pixelArt), mip);
    let vram = img.naturalWidth * img.naturalHeight * 4 * (mip ? 4 / 3 : 1);

    let normal = this.flatNormalTex;
    let hasGeneratedNormal = false;
    if (opts.normalMode === 'sprite' || opts.normalMode === 'surface') {
      const gen = this.generateGpuNormal(albedo, img.naturalWidth, img.naturalHeight, opts.normalMode, opts.normalStrength ?? 2.8);
      normal = gen.tex;
      vram += gen.vramBytes;
      hasGeneratedNormal = true;
    }

    let emissive: WebGLTexture | null = null;
    if (opts.emissiveUrl) {
      const emImg = await this.loadImageEl(opts.emissiveUrl);
      emissive = this.uploadTexture(emImg, Boolean(opts.repeatX));
      vram += emImg.naturalWidth * emImg.naturalHeight * 4;
    }

    const entry: Hd2dTexture = {
      id,
      albedo,
      normal,
      emissive,
      width: img.naturalWidth,
      height: img.naturalHeight,
      hasGeneratedNormal,
      vramBytes: vram,
    };
    this.textures.set(id, entry);
    this.recomputeVramStats();
    return entry;
  }

  createCanvasTexture(id: string, canvas: HTMLCanvasElement): Hd2dTexture {
    const albedo = this.uploadTexture(canvas, false);
    const entry: Hd2dTexture = {
      id,
      albedo,
      normal: this.flatNormalTex,
      emissive: null,
      width: canvas.width,
      height: canvas.height,
      hasGeneratedNormal: false,
      vramBytes: canvas.width * canvas.height * 4,
    };
    this.textures.set(id, entry);
    this.recomputeVramStats();
    return entry;
  }

  getSolidWhiteTexture(): Hd2dTexture {
    if (!this.textures.has('__white')) {
      this.textures.set('__white', {
        id: '__white',
        albedo: this.whiteTex,
        normal: this.flatNormalTex,
        emissive: null,
        width: 1,
        height: 1,
        hasGeneratedNormal: false,
        vramBytes: 4,
      });
    }
    return this.textures.get('__white')!;
  }

  private recomputeVramStats(): void {
    let bytes = 0;
    for (const t of this.textures.values()) bytes += t.vramBytes;
    this.stats.textureCount = this.textures.size;
    this.stats.vramMB = Number((bytes / 1048576).toFixed(2));
  }

  setLights(lights: PointLight2D[]): void {
    this.lightCount = Math.min(MAX_LIGHTS, lights.length);
    for (let i = 0; i < this.lightCount; i++) {
      const l = lights[i];
      const o = i * 4;
      this.lightPosRad[o] = l.x;
      this.lightPosRad[o + 1] = l.y;
      this.lightPosRad[o + 2] = l.z;
      this.lightPosRad[o + 3] = l.radius;
      this.lightColInt[o] = l.r;
      this.lightColInt[o + 1] = l.g;
      this.lightColInt[o + 2] = l.b;
      this.lightColInt[o + 3] = l.intensity;
    }
  }

  getLightUniformBuffers(): { count: number; posRad: Float32Array; colInt: Float32Array } {
    return { count: this.lightCount, posRad: this.lightPosRad, colInt: this.lightColInt };
  }

  queueSprite(item: SpriteDrawItem): void {
    this.drawQueue.push(item);
  }

  /**
   * Begins rendering a frame into the RGBA16F HDR FBO.
   * Caller may draw custom background shaders (map/diorama) via `customBgPass`, then queued instanced sprites flush in 2-5 calls,
   * then Dual-Kawase HDR Bloom + Unified LUT + Optional GBA/CRT filter composites to screen!
   */
  renderFrame(dt: number, customBgPass?: (gl: WebGL2RenderingContext, viewProj: Float32Array, xrayFactor: number) => void): void {
    this.elapsed += dt;
    this.fpsSmooth = this.fpsSmooth * 0.92 + (1 / Math.max(0.001, dt)) * 0.08;
    const targetXray = this.xrayEnabled ? 1 : 0;
    this.xrayFactor += (targetXray - this.xrayFactor) * Math.min(1, dt * 8.5);
    this.chromaAberration = Math.max(0, this.chromaAberration - dt * 3.8);
    this.zoomPunch = Math.max(0, this.zoomPunch - dt * 4.5);
    this.updateCameraMatrix();

    const gl = this.gl;
    const sceneFbo = this.fboScene!;
    this.frameDrawCalls = 0;
    this.frameInstances = 0;

    // ── PASS 1: SCENE RENDER INTO HDR RGBA16F FBO ───────────────────────────
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo.fbo);
    gl.viewport(0, 0, sceneFbo.w, sceneFbo.h);
    gl.clearColor(0.015, 0.03, 0.075, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (customBgPass) {
      customBgPass(gl, this.viewProj, this.xrayFactor);
      this.frameDrawCalls++;
    }

    // Flush Instanced 2.5D Sprites sorted strictly by render order (batching consecutive matching tex + blend!)
    this.flushSpriteQueue(0);

    // Lazy X-RAY Top Card: Live Normal Map pass ONLY when X-RAY is actively visible!
    if (this.xrayFactor > 0.04) {
      this.flushSpriteQueue(1);
    }
    this.drawQueue.length = 0;

    // ── PASS 2: DUAL-KAWASE HALF-RES HDR BLOOM ──────────────────────────────
    const bA = this.fboBloomA!;
    const bB = this.fboBloomB!;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.fsVao);

    // 2a. Bright-pass extract into BloomA
    gl.bindFramebuffer(gl.FRAMEBUFFER, bA.fbo);
    gl.viewport(0, 0, bA.w, bA.h);
    gl.useProgram(this.progBloomExtract);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
    gl.uniform1i(gl.getUniformLocation(this.progBloomExtract, 'uScene'), 0);
    gl.uniform2f(gl.getUniformLocation(this.progBloomExtract, 'uTexel'), 1 / sceneFbo.w, 1 / sceneFbo.h);
    gl.uniform1f(gl.getUniformLocation(this.progBloomExtract, 'uThreshold'), this.bloomThreshold);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.frameDrawCalls++;

    // 2b. 2-Pass Dual-Kawase Soft Optical Blur (BloomA -> BloomB -> BloomA)
    gl.useProgram(this.progKawase);
    const uSrc = gl.getUniformLocation(this.progKawase, 'uSrc');
    const uOff = gl.getUniformLocation(this.progKawase, 'uOffset');
    gl.uniform1i(uSrc, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, bB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, bA.tex);
    gl.uniform2f(uOff, 1.8 / bA.w, 1.8 / bA.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.frameDrawCalls++;

    gl.bindFramebuffer(gl.FRAMEBUFFER, bA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, bB.tex);
    gl.uniform2f(uOff, 3.2 / bA.w, 3.2 / bA.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.frameDrawCalls++;

    // ── PASS 3: FINAL COMPOSITE (HDR BLOOM + ACES + RETRO LUT + OPTIONAL GBA/CRT) ─
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.progComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uScene'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bA.tex);
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uBloom'), 1);
    gl.uniform2f(gl.getUniformLocation(this.progComposite, 'uResolution'), this.canvas.width, this.canvas.height);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uTime'), this.elapsed);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uBloomStrength'), this.bloomStrength);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uChromaAberration'), this.chromaAberration);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uZoomPunch'), this.zoomPunch);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uTiltShiftDof'), this.tiltShiftDof);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uFocusY'), this.focusY);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uGodRayStrength'), this.godRayStrength);
    gl.uniform3f(gl.getUniformLocation(this.progComposite, 'uGodRayColor'), ...this.godRayColor);
    const gradeIdx =
      this.gradePreset === 'gba-32bit' ? 1 :
      this.gradePreset === 'neogeo-warm' ? 2 :
      this.gradePreset === 'outrun-synth' ? 3 : 0;
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uGradeMode'), gradeIdx);
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uRetroFilter'), this.retroFilter);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.frameDrawCalls++;

    gl.bindVertexArray(null);

    // Publish live telemetry for automated preflight audit!
    this.stats.drawCalls = this.frameDrawCalls;
    this.stats.instanceCount = this.frameInstances;
    this.stats.fps = Math.round(this.fpsSmooth);
    (window as unknown as { __ARCADE_STATS__?: RendererStats }).__ARCADE_STATS__ = this.stats;
  }

  private flushSpriteQueue(debugMode: number): void {
    const q = this.drawQueue;
    if (q.length === 0) return;
    if (debugMode === 0) q.sort((a, b) => a.order - b.order);

    const gl = this.gl;
    gl.useProgram(this.progSprite);
    gl.bindVertexArray(this.spriteVao);
    gl.enable(gl.BLEND);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.progSprite, 'uViewProj'), false, this.viewProj);
    gl.uniform1f(gl.getUniformLocation(this.progSprite, 'uTime'), this.elapsed);
    gl.uniform1f(gl.getUniformLocation(this.progSprite, 'uDynamicLight'), this.dynamicLight ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.progSprite, 'uDebugMode'), debugMode);
    gl.uniform3f(gl.getUniformLocation(this.progSprite, 'uAmbient'), ...this.ambient);
    gl.uniform3f(gl.getUniformLocation(this.progSprite, 'uSunDir'), ...this.sunDir);
    gl.uniform3f(gl.getUniformLocation(this.progSprite, 'uSunColor'), ...this.sunColor);
    gl.uniform1i(gl.getUniformLocation(this.progSprite, 'uLightCount'), this.lightCount);
    gl.uniform4fv(gl.getUniformLocation(this.progSprite, 'uLightPosRad'), this.lightPosRad);
    gl.uniform4fv(gl.getUniformLocation(this.progSprite, 'uLightColInt'), this.lightColInt);

    const locAlbedo = gl.getUniformLocation(this.progSprite, 'uAlbedo');
    const locNormal = gl.getUniformLocation(this.progSprite, 'uNormal');
    const locEmissive = gl.getUniformLocation(this.progSprite, 'uEmissive');
    const locHasEm = gl.getUniformLocation(this.progSprite, 'uHasEmissive');
    gl.uniform1i(locAlbedo, 0);
    gl.uniform1i(locNormal, 1);
    gl.uniform1i(locEmissive, 2);

    let i = 0;
    while (i < q.length) {
      const first = q[i];
      if (debugMode === 1 && first.unlit) {
        i++;
        continue;
      }
      const tex = first.tex;
      const additive = Boolean(first.additive);
      let count = 0;

      while (
        i < q.length &&
        count < this.maxInstances &&
        q[i].tex === tex &&
        Boolean(q[i].additive) === additive &&
        !(debugMode === 1 && q[i].unlit)
      ) {
        const it = q[i];
        const o = count * this.floatsPerInstance;
        const zBase = (it.z ?? 0) + (debugMode === 1 ? 3.8 * this.xrayFactor : ((it.xrayLayer ?? 1) - 1) * 1.45 * this.xrayFactor);
        // iTransform
        this.instanceData[o + 0] = it.x;
        this.instanceData[o + 1] = it.y;
        this.instanceData[o + 2] = zBase;
        this.instanceData[o + 3] = it.rot ?? 0;
        // iSizeUvFlip
        this.instanceData[o + 4] = it.w;
        this.instanceData[o + 5] = it.h;
        this.instanceData[o + 6] = it.flipX ? -1.0 : 1.0;
        this.instanceData[o + 7] = it.unlit ? 1.0 : 0.0;
        // iUvRect
        this.instanceData[o + 8] = it.u0 ?? 0;
        this.instanceData[o + 9] = it.v0 ?? 0;
        this.instanceData[o + 10] = it.uW ?? 1;
        this.instanceData[o + 11] = it.vH ?? 1;
        // iColor
        this.instanceData[o + 12] = it.r ?? 1;
        this.instanceData[o + 13] = it.g ?? 1;
        this.instanceData[o + 14] = it.b ?? 1;
        this.instanceData[o + 15] = debugMode === 1 ? (it.a ?? 1) * this.xrayFactor * 0.85 : (it.a ?? 1);
        // iFx
        this.instanceData[o + 16] = it.hitFlash ?? 0;
        this.instanceData[o + 17] = it.grayscale ?? 0;
        this.instanceData[o + 18] = it.rimStrength ?? 0.65;
        this.instanceData[o + 19] = it.emissiveBoost ?? 0;
        // iDeform
        this.instanceData[o + 20] = it.squashX ?? 1;
        this.instanceData[o + 21] = it.squashY ?? 1;
        this.instanceData[o + 22] = it.shearX ?? 0;
        this.instanceData[o + 23] = it.waveAmp ?? 0;

        count++;
        i++;
      }

      if (count === 0) continue;
      if (additive && debugMode === 0) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex.albedo);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tex.normal);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tex.emissive ?? this.whiteTex);
      gl.uniform1f(locHasEm, tex.emissive ? 1.0 : 0.0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, count * this.floatsPerInstance));
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, count);
      this.frameDrawCalls++;
      this.frameInstances += count;
    }

    gl.bindVertexArray(null);
  }
}
