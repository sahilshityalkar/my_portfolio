/**
 * The lens as one fragment shader. Through a thin lens the page point under
 * screen position p is c + (p - c) / M, where c is the lens centre and M the
 * magnification; dispersion gives each colour channel its own M, so the
 * shader reads the plate three times, once per channel.
 */

const VERTEX = `#version 300 es
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_plate;
uniform vec2 u_size;    // the stage, CSS px
uniform vec2 u_buffer;  // the drawing buffer, device px
uniform vec2 u_center;  // the lens centre, CSS px from the top left
uniform float u_radius; // CSS px
uniform vec3 u_shrink;  // 1 / M for red (C line), green (d), blue (F)
out vec4 colour;

vec2 uv(vec2 p) { return p / u_size; }

void main() {
  // gl_FragCoord counts up from the bottom; the plate counts down from the top
  vec2 p = vec2(gl_FragCoord.x, u_buffer.y - gl_FragCoord.y) * (u_size / u_buffer);
  vec2 d = p - u_center;
  vec3 page = texture(u_plate, uv(p)).rgb;
  vec3 seen = vec3(
    texture(u_plate, uv(u_center + d * u_shrink.r)).r,
    texture(u_plate, uv(u_center + d * u_shrink.g)).g,
    texture(u_plate, uv(u_center + d * u_shrink.b)).b
  );
  // inside the rim the lens, outside the page, blended over one device pixel
  float px = u_size.x / u_buffer.x;
  float inside = clamp((u_radius - length(d)) / px + 0.5, 0.0, 1.0);
  colour = vec4(mix(page, seen, inside), 1.0);
}
`;

export type LensParams = {
  w: number;
  h: number;
  cx: number;
  cy: number;
  radius: number;
  /** Magnification per channel: red, green, blue. */
  mag: readonly [number, number, number];
};

export type Renderer = {
  upload: (source: HTMLCanvasElement) => void;
  draw: (p: LensParams) => void;
  dispose: () => void;
};

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/** A renderer on `canvas`, or null when WebGL2 or the shader is unavailable. */
export function createRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  // one triangle that covers the whole viewport
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uni = {
    size: u("u_size"),
    buffer: u("u_buffer"),
    center: u("u_center"),
    radius: u("u_radius"),
    shrink: u("u_shrink"),
  };
  gl.uniform1i(u("u_plate"), 0);
  let ready = false;

  return {
    upload(source) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      // the plate holds more pixels than the screen: mipmaps keep the unmagnified page smooth
      gl.generateMipmap(gl.TEXTURE_2D);
      ready = true;
    },
    draw(p) {
      if (!ready || gl.isContextLost()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uni.size, p.w, p.h);
      gl.uniform2f(uni.buffer, canvas.width, canvas.height);
      gl.uniform2f(uni.center, p.cx, p.cy);
      gl.uniform1f(uni.radius, p.radius);
      gl.uniform3f(uni.shrink, 1 / p.mag[0], 1 / p.mag[1], 1 / p.mag[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
