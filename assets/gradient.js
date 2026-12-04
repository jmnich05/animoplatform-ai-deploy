// Ánimo live gradient. A plain-JavaScript port of the "Velaris" WebGL gradient (a 21st.dev
// community component); the two shaders are the component's own, with one addition: the
// strength of the dark vignette is a uniform instead of a fixed 0.2.
//
// mountGradient(host, options) paints a drifting gradient on a canvas inside `host` and keeps it
// running only while it is on screen and the visitor allows motion. renderGradientStill(options)
// returns one frame on a 2D canvas, for places that need a still of the same colours.

const VERTEX = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
varying vec2 vUv;

uniform vec2  u_resolution;
uniform float u_time;
uniform float u_grain;
uniform float u_edge;
uniform vec3  u_colors[4];
uniform vec3  u_bg;

vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
           -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
  + i.x + vec3(0.0, i1.x, 1.0 ));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
    dot(x12.zw,x12.zw)), 0.0);
  m = m*m ;
  m = m*m ;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = vUv;
  float ratio = u_resolution.x / u_resolution.y;
  vec2 p = uv - 0.5;
  p.x *= ratio;

  float t = u_time * 0.1;

  float n1 = snoise(p * 0.4 + vec2(t * 0.2, -t * 0.3));
  float n2 = snoise(p * 0.55 + vec2(-t * 0.15, t * 0.25) + n1 * 0.25);
  float n3 = snoise(p * 0.75 + vec2(t * 0.1, -t * 0.2) + n2 * 0.2);

  vec3 col = u_bg;

  float dist = length(p) * 1.5;
  float vignette = 1.0 - smoothstep(0.3, 1.2, dist);

  col = mix(col, u_colors[0], smoothstep(-0.2, 0.5, n1) * 0.85);
  col = mix(col, u_colors[1], smoothstep(-0.1, 0.6, n2) * 0.7);
  col = mix(col, u_colors[2], smoothstep(-0.3, 0.4, n3) * 0.6);
  col = mix(col, u_colors[3], smoothstep(0.0, 0.7, n1 * n2) * 0.5);

  float glow = smoothstep(0.8, 0.0, dist) * 0.3;
  col += u_colors[1] * glow;

  col = mix(col * u_edge, col, vignette);

  float grain = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453 + u_time);
  col += (grain - 0.5) * u_grain * 0.1;

  gl_FragColor = vec4(col, 1.0);
}
`;

// Ánimo palette: a deep sage field, sage lighting the centre, marigold and coral drifting
// through as accents. The edges fall away to 35% (the original component uses 20%), which
// keeps the greens reading as green right to the corners.
export const ANIMO_GRADIENT = {
  bg: "#4a5d3a",
  colors: ["#4a5d3a", "#7a8c5d", "#f5a623", "#e8826b"],
};

// Speed: the shader drifts very slowly for its number. At 0.8 a frame differs from the one three
// seconds earlier by about 1.5% per pixel, which reads as a still picture; 4.5 is about four
// times that, an obvious slow roll. The original component's default is 2.
const DEFAULTS = { ...ANIMO_GRADIENT, speed: 4.5, grain: 0.3, edge: 0.35, maxDpr: 1.5 };

function rgb(hex) {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!h) throw new Error(`gradient colours must be six-digit hex, got "${hex}"`);
  const n = parseInt(h[1], 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

function build(canvas, options) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;

  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`gradient shader failed to compile: ${log}`);
    }
    return s;
  };

  const vertex = shader(gl.VERTEX_SHADER, VERTEX);
  const fragment = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("gradient program failed to link");
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const at = (name) => gl.getUniformLocation(program, name);
  const locations = { res: at("u_resolution"), time: at("u_time") };
  // Colours never change after mount, so they are sent once rather than every frame.
  const colors = options.colors.slice(0, 4);
  while (colors.length < 4) colors.push(options.bg);
  gl.uniform3fv(at("u_colors"), new Float32Array(colors.flatMap(rgb)));
  gl.uniform3f(at("u_bg"), ...rgb(options.bg));
  gl.uniform1f(at("u_grain"), options.grain);
  gl.uniform1f(at("u_edge"), options.edge);

  return {
    draw(time) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(locations.res, canvas.width, canvas.height);
      gl.uniform1f(locations.time, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export function mountGradient(host, overrides = {}) {
  const options = { ...DEFAULTS, ...overrides };
  const canvas = host.querySelector("canvas[data-gradient-canvas]") ?? host.appendChild(document.createElement("canvas"));
  canvas.setAttribute("aria-hidden", "true");

  let painter;
  try { painter = build(canvas, options); } catch (error) { console.warn(error); }
  if (!painter) return null; // The host's CSS background stays as the picture.

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Start part-way into the drift so the first frame already has all four colours in view.
  // The start point is in the shader's own time, so changing the speed does not move it.
  const offset = options.startAt ?? 72;
  const at = () => offset + clock * options.speed;
  let raf = 0, visible = true, clock = 0, last = 0, disposed = false;

  const frame = (now) => {
    raf = 0;
    if (disposed) return;
    if (last) clock += Math.min(now - last, 100) / 1000; // A long gap (a hidden tab) does not jump the drift.
    last = now;
    painter.draw(at());
    canvas.dataset.gradientReady = "";
    if (visible && !document.hidden && !still.matches) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const wake = () => { if (!raf && !disposed) raf = requestAnimationFrame(frame); };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, options.maxDpr);
    const width = Math.max(1, Math.round(host.clientWidth * dpr));
    const height = Math.max(1, Math.round(host.clientHeight * dpr));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    painter.draw(at()); // Repaint at once so a resize never shows a blank frame.
    wake();
  };

  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
  sight.observe(host);
  const onVisibility = () => { if (!document.hidden) wake(); };
  document.addEventListener("visibilitychange", onVisibility);
  still.addEventListener?.("change", wake);
  resize();
  wake();

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    sizes.disconnect();
    sight.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    still.removeEventListener?.("change", wake);
    painter.dispose();
  };
}

// One frame, copied to a 2D canvas so it can be shown, read and reused after the WebGL context
// that drew it has been released. Returns null where WebGL is unavailable.
export function renderGradientStill({ width, height, time = 72, ...overrides }) {
  const options = { ...DEFAULTS, grain: 0, ...overrides };
  const scratch = document.createElement("canvas");
  scratch.width = Math.max(1, Math.round(width));
  scratch.height = Math.max(1, Math.round(height));
  let painter;
  try { painter = build(scratch, options); } catch (error) { console.warn(error); }
  if (!painter) return null;
  painter.draw(time);
  const still = document.createElement("canvas");
  still.width = scratch.width;
  still.height = scratch.height;
  still.getContext("2d").drawImage(scratch, 0, 0);
  painter.dispose();
  return still;
}
