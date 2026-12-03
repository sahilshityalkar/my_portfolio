import { BOX, FAR, KEY_MAX, LIGHT, MAX_SHADOW, MAX_STEPS, PLATE, SPHERE, TORUS, type Camera } from "./scene";

/**
 * Two passes. The first marches one ray per pixel through the signed
 * distance field and writes what it found into three 8-bit targets: the
 * normal and which object, the depth and the light, and how many steps the
 * ray and its shadow ray took. The second reads those back per pixel and
 * draws: ink where neighbours disagree (an outline), hatching where the
 * light is low, a grid on the plate, or the step counts as a tone.
 */

const f = (n: number) => n.toFixed(4);
const v3 = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;

const VERTEX = `#version 300 es
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const MARCH = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec3 u_cam, u_fwd, u_right, u_up;
uniform float u_focal;
uniform vec2 u_shift;
uniform bool u_shadows;
layout(location = 0) out vec4 g0;
layout(location = 1) out vec4 g1;
layout(location = 2) out vec4 g2;

const int MAX_STEPS = ${MAX_STEPS};
const int MAX_SHADOW = ${MAX_SHADOW};
const float FAR = ${f(FAR)};
const vec3 LIGHT = ${v3(LIGHT)};

float sdPlate(vec3 p) {
  vec2 d = vec2(length(p.xz) - ${f(PLATE.r)}, abs(p.y + ${f(PLATE.t / 2)}) - ${f(PLATE.t / 2)});
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}
float sdSphere(vec3 p) { return length(p - ${v3(SPHERE.c)}) - ${f(SPHERE.r)}; }
float sdBox(vec3 p) {
  p -= ${v3(BOX.c)};
  float c = cos(${f(BOX.turn)}), s = sin(${f(BOX.turn)});
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec3 q = abs(p) - ${v3(BOX.b)} + ${f(BOX.round)};
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - ${f(BOX.round)};
}
float sdTorus(vec3 p) {
  p -= ${v3(TORUS.c)};
  vec2 q = vec2(length(p.xz) - ${f(TORUS.R)}, p.y);
  return length(q) - ${f(TORUS.r)};
}

// the distance to the nearest surface, and which one: 1 plate, 2 sphere, 3 box, 4 torus
vec2 map(vec3 p) {
  vec2 h = vec2(sdPlate(p), 1.0);
  float d = sdSphere(p); if (d < h.x) h = vec2(d, 2.0);
  d = sdBox(p); if (d < h.x) h = vec2(d, 3.0);
  d = sdTorus(p); if (d < h.x) h = vec2(d, 4.0);
  return h;
}

vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.0008;
  return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x);
}

// soft shadow: the closest the ray toward the light passes to anything, over how far it has gone
float shadow(vec3 ro, out int n) {
  float res = 1.0;
  float t = 0.03;
  n = 0;
  for (int i = 0; i < MAX_SHADOW; i++) {
    n = i + 1;
    float h = map(ro + LIGHT * t).x;
    res = min(res, 10.0 * h / t);
    if (res < 0.002 || t > 9.0) break;
    t += clamp(h, 0.01, 0.5);
  }
  return clamp(res, 0.0, 1.0);
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_res) / u_res.y + u_shift;
  vec3 rd = normalize(u_fwd * u_focal + u_right * uv.x + u_up * uv.y);
  float t = 0.0;
  float id = 0.0;
  int steps = 0;
  for (int i = 0; i < MAX_STEPS; i++) {
    steps = i + 1;
    vec2 h = map(u_cam + rd * t);
    // a hit is closer than a small fraction of the way travelled: about a pixel at this distance
    if (h.x < 0.0005 * t) { id = h.y; break; }
    t += h.x;
    if (t > FAR) break;
  }
  bool capped = id == 0.0 && t <= FAR;
  float light = 1.0;
  float sh = 1.0;
  int sn = 0;
  vec3 n = vec3(0.0, 1.0, 0.0);
  if (id > 0.0) {
    vec3 p = u_cam + rd * t;
    n = normalAt(p);
    float lambert = max(dot(n, LIGHT), 0.0);
    if (u_shadows && lambert > 0.0) sh = shadow(p + n * 0.004, sn);
    light = id == 1.0 ? sh : 0.06 + 0.94 * lambert * sh;
  }
  float d = clamp(t / FAR, 0.0, 1.0) * 255.0;
  g0 = vec4(n * 0.5 + 0.5, id / 4.0);
  g1 = vec4(floor(d) / 255.0, fract(d), light, sh);
  g2 = vec4(float(steps) / float(MAX_STEPS), float(sn) / float(MAX_SHADOW), capped ? 1.0 : 0.0, id > 0.0 ? 1.0 : 0.0);
}
`;

const DRAW = `#version 300 es
precision highp float;
uniform sampler2D u_g0, u_g1, u_g2;
uniform vec2 u_res;
uniform float u_dpr;
uniform vec3 u_cam, u_fwd, u_right, u_up;
uniform float u_focal;
uniform vec2 u_shift;
uniform vec3 u_paper, u_ink, u_mark, u_rule;
uniform bool u_night;
uniform int u_view; // 0 the drawing, 1 camera ray steps, 2 shadow ray steps
out vec4 colour;

const float FAR = ${f(FAR)};

struct G { vec3 n; float id; float depth; float light; };

G fetch(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(u_res) - 1);
  vec4 a = texelFetch(u_g0, p, 0);
  vec4 b = texelFetch(u_g1, p, 0);
  G g;
  g.n = normalize(a.xyz * 2.0 - 1.0);
  g.id = floor(a.w * 4.0 + 0.5);
  g.depth = (b.x * 255.0 + b.y) / 255.0 * FAR;
  g.light = b.z;
  return g;
}

// neighbours that disagree about object, facing or depth mark an outline
float edge(G c, ivec2 p, ivec2 o) {
  G g = fetch(p + o);
  if (g.id != c.id) return 1.0;
  if (c.id == 0.0) return 0.0;
  if (dot(g.n, c.n) < 0.9) return 1.0;
  if (abs(g.depth - c.depth) > 0.04 * min(g.depth, c.depth)) return 1.0;
  return 0.0;
}

// one family of parallel lines, h CSS px apart at angle a, anti-aliased
float lines(vec2 q, float a, float h) {
  float c = dot(q, vec2(cos(a), sin(a)));
  float d = abs(fract(c / h) - 0.5) * h;
  float px = 1.0 / u_dpr;
  return 1.0 - smoothstep(0.42 - px * 0.5, 0.42 + px * 0.5, d);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(u_g2, p, 0);
  if (u_view > 0) {
    // steps on a scale of 0 to KEY_MAX, darker for more; rays that ran out of steps in the pencil
    float n = u_view == 1 ? s.x * ${MAX_STEPS}.0 : s.y * ${MAX_SHADOW}.0;
    vec3 c = mix(u_paper, u_ink, pow(clamp(n / ${KEY_MAX}.0, 0.0, 1.0), 0.75));
    colour = vec4(u_view == 1 && s.z > 0.5 ? u_mark : c, 1.0);
    return;
  }
  G c = fetch(p);
  vec2 q = gl_FragCoord.xy / u_dpr;
  vec3 col = u_paper;

  if (c.id == 1.0) {
    // the plate's top: a grid every half unit, found from the depth and the ray
    vec2 uv = (2.0 * gl_FragCoord.xy - u_res) / u_res.y + u_shift;
    vec3 rd = normalize(u_fwd * u_focal + u_right * uv.x + u_up * uv.y);
    vec3 w = u_cam + rd * c.depth;
    if (c.n.y > 0.9) {
      vec2 g = w.xz * 2.0;
      vec2 fw = max(fwidth(g), vec2(1e-4));
      vec2 k = abs(fract(g + 0.5) - 0.5) / fw;
      col = mix(col, u_rule, (1.0 - clamp(min(k.x, k.y), 0.0, 1.0)) * clamp(1.5 - 6.0 * max(fw.x, fw.y), 0.0, 1.0));
    }
  }

  if (c.id > 0.0) {
    // by day the pen hatches the dark; at night, light on dark paper, it hatches the light
    // the plate's shadows go to two layers at most, so the objects stay the darkest thing
    float field = c.id == 1.0 ? 0.62 * (1.0 - c.light) : 1.0 - c.light;
    if (u_night) field = c.id == 1.0 ? 0.4 * c.light : c.light;
    float ink = 0.0;
    ink = max(ink, lines(q, 0.785, 5.0) * smoothstep(0.34, 0.40, field));
    ink = max(ink, lines(q, -0.785, 5.0) * smoothstep(0.56, 0.62, field));
    ink = max(ink, lines(q, 0.0, 5.0) * smoothstep(0.74, 0.80, field));
    ink = max(ink, lines(q + 2.5, 0.785, 5.0) * smoothstep(0.88, 0.94, field));
    col = mix(col, u_ink, ink * 0.85);
  }

  int o = max(1, int(floor(u_dpr * 0.75 + 0.5)));
  float e = edge(c, p, ivec2(o, 0)) + edge(c, p, ivec2(-o, 0)) + edge(c, p, ivec2(0, o)) + edge(c, p, ivec2(0, -o));
  e += 0.5 * (edge(c, p, ivec2(o, o)) + edge(c, p, ivec2(-o, -o)) + edge(c, p, ivec2(o, -o)) + edge(c, p, ivec2(-o, o)));
  col = mix(col, u_ink, clamp(e / 1.5, 0.0, 1.0));
  colour = vec4(col, 1.0);
}
`;

export type Frame = {
  w: number;
  h: number;
  dpr: number;
  cam: Camera;
  shadows: boolean;
  /** 0 the drawing, 1 camera ray steps, 2 shadow ray steps. */
  view: 0 | 1 | 2;
  colours: { paper: number[]; ink: number[]; mark: number[]; rule: number[] };
  night: boolean;
};

export type Renderer = {
  draw: (fr: Frame) => void;
  dispose: () => void;
};

function program(gl: WebGL2RenderingContext, fs: string) {
  const make = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  };
  const v = make(gl.VERTEX_SHADER, VERTEX);
  const f = make(gl.FRAGMENT_SHADER, fs);
  const p = gl.createProgram();
  if (!v || !f || !p) return null;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.bindAttribLocation(p, 0, "a_pos");
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

/** A renderer on `canvas`, or null when WebGL2, three draw buffers or the shaders are not available. */
export function createRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  if ((gl.getParameter(gl.MAX_DRAW_BUFFERS) as number) < 3) return null;
  const march = program(gl, MARCH);
  const drawP = program(gl, DRAW);
  if (!march || !drawP) return null;

  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const fbo = gl.createFramebuffer();
  const tex = [0, 1, 2].map(() => gl.createTexture()!);
  let tw = 0;
  let th = 0;
  const resize = (w: number, h: number) => {
    if (w === tw && h === th) return;
    tw = w;
    th = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    tex.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  const loc = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
  const camera = (p: WebGLProgram, cam: Camera) => {
    gl.uniform3fv(loc(p, "u_cam"), cam.pos);
    gl.uniform3fv(loc(p, "u_fwd"), cam.fwd);
    gl.uniform3fv(loc(p, "u_right"), cam.right);
    gl.uniform3fv(loc(p, "u_up"), cam.up);
    gl.uniform1f(loc(p, "u_focal"), cam.focal);
    gl.uniform2fv(loc(p, "u_shift"), cam.shift);
  };

  const draw = (fr: Frame) => {
    const W = Math.max(1, Math.round(fr.w * fr.dpr));
    const H = Math.max(1, Math.round(fr.h * fr.dpr));
    resize(W, H);
    gl.bindVertexArray(vao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(march);
    gl.uniform2f(loc(march, "u_res"), W, H);
    camera(march, fr.cam);
    gl.uniform1i(loc(march, "u_shadows"), fr.shadows ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(drawP);
    tex.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(loc(drawP, `u_g${i}`), i);
    });
    gl.uniform2f(loc(drawP, "u_res"), W, H);
    gl.uniform1f(loc(drawP, "u_dpr"), fr.dpr);
    camera(drawP, fr.cam);
    gl.uniform3fv(loc(drawP, "u_paper"), fr.colours.paper);
    gl.uniform3fv(loc(drawP, "u_ink"), fr.colours.ink);
    gl.uniform3fv(loc(drawP, "u_mark"), fr.colours.mark);
    gl.uniform3fv(loc(drawP, "u_rule"), fr.colours.rule);
    gl.uniform1i(loc(drawP, "u_night"), fr.night ? 1 : 0);
    gl.uniform1i(loc(drawP, "u_view"), fr.view);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    draw,
    dispose: () => {
      tex.forEach((t) => gl.deleteTexture(t));
      gl.deleteFramebuffer(fbo);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(march);
      gl.deleteProgram(drawP);
    },
  };
}
