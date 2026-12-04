// Liquid glass footer. A plain-JavaScript port of the "Liquid Glass Wordmark Footer" React
// component by Troy Lorents / Automate Flows (21st.dev), fitted around the site's existing
// footer markup: no link, heading or word in the footer is created or changed here.
//
// site.css already draws the footer as frosted glass. This adds, in order:
//   1. the live Ánimo gradient behind the panel (the same shader as the homepage hero);
//   2. the elastic edge, the pointer droplet and click ripples;
//   3. in Chromium, real refraction of the page behind the inner pane and the droplet
//      (Safari and Firefox keep the CSS glass).
// The original's 3D glass wordmark was removed at Jon's request on 2026-12-04.

import { mountGradient } from "/assets/gradient.js?v=20261204-motion";

const SVG = "http://www.w3.org/2000/svg";
const PADDING = 32; // How far the glass layer reaches past the panel on each side.
const RIPPLE_DURATION = 1.25;
const CONTROL_SELECTOR = "a,button,input,textarea,select,[contenteditable]";
const smoothstep = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const el = (tag, attributes = {}, ns) => {
  const node = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
};

/** The displacement map bends the real page behind a pane, which only Chromium supports as a
 *  backdrop filter. Maps rebuild when a pane changes size; nothing here runs every frame. */
function glassOptics(root, surfaces) {
  const chromium = /Chrome|Chromium|Edg/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
  if (!chromium) return;
  const svg = el("svg", { width: "0", height: "0", "aria-hidden": "true" }, SVG);
  svg.style.position = "absolute";
  svg.style.pointerEvents = "none";
  const defs = el("defs", {}, SVG);
  svg.append(defs);
  root.append(svg);
  const sizes = new Map(), timers = new Map();

  const build = (pane) => {
    const w = Math.round(pane.offsetWidth), h = Math.round(pane.offsetHeight);
    if (!w || !h) return;
    const style = getComputedStyle(pane);
    const strength = parseFloat(style.getPropertyValue("--glass-distortion")) || 0;
    const id = `footer-glass-optics-${surfaces.indexOf(pane)}`;
    const signature = [w, h, strength].join(":");
    if (sizes.get(pane) === signature) return;
    sizes.set(pane, signature);
    defs.querySelector(`[id="${id}"]`)?.remove();
    const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 26, w / 2, h / 2);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * .5);
    canvas.height = Math.ceil(h * .5);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pixels = ctx.createImageData(canvas.width, canvas.height), data = pixels.data;
    // Signed distance to the pane's rounded rectangle; its gradient is the direction light bends.
    const distance = (x, y) => {
      const qx = Math.abs(x - w / 2) - w / 2 + radius, qy = Math.abs(y - h / 2) - h / 2 + radius;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
    };
    const bevel = Math.min(18, h * .25);
    for (let py = 0; py < canvas.height; py++) for (let px = 0; px < canvas.width; px++) {
      const x = (px + .5) * w / canvas.width, y = (py + .5) * h / canvas.height, d = distance(x, y);
      const bend = d < 0 ? Math.sin(Math.min(1, -d / bevel) * Math.PI) : 0;
      const nx = (distance(x + 1, y) - distance(x - 1, y)) * .5, ny = (distance(x, y + 1) - distance(x, y - 1)) * .5;
      const length = Math.hypot(nx, ny) || 1, i = (py * canvas.width + px) * 4;
      data[i] = 128 + nx / length * bend * 110;
      data[i + 1] = 128 + ny / length * bend * 110;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const filter = el("filter", { id, x: "0", y: "0", width: "100%", height: "100%", "color-interpolation-filters": "sRGB" }, SVG);
    const map = el("feImage", { href: canvas.toDataURL(), width: "100%", height: "100%", preserveAspectRatio: "none", result: "lens" }, SVG);
    const displacement = el("feDisplacementMap", { in: "SourceGraphic", in2: "lens", scale: String(strength), xChannelSelector: "R", yChannelSelector: "G" }, SVG);
    filter.append(map, displacement);
    defs.append(filter);
    pane.style.setProperty("--glass-refraction", `url(#${id})`);
  };
  const resize = new ResizeObserver((entries) => entries.forEach(({ target }) => {
    clearTimeout(timers.get(target));
    timers.set(target, setTimeout(() => build(target), 80));
  }));
  surfaces.forEach((pane) => { build(pane); resize.observe(pane); });
}

/** One pointer lens, one shared glass/rim path, and four damped edge springs. The loop only
 *  runs while something is moving and stops itself once the edges have settled. */
function liquidMotion({ panel, rim, clip, outline, rippleLayer, lens, intensity, rippleStrength, diameter }) {
  const amount = Math.max(0, Math.min(intensity, 1.5));
  const strength = Math.max(0, Math.min(rippleStrength, 1.5));
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const rippleNodes = Array.from(rippleLayer.querySelectorAll(".footer-glass__ripple"));
  const rippleCircles = rippleNodes.map((node) => Array.from(node.querySelectorAll("circle")));
  const waves = rippleNodes.map(() => null);
  let nextWave = 0;
  const edges = Array.from({ length: 4 }, () => ({ value: 0, velocity: 0, target: 0, center: 0 }));
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, visible: 0, targetVisible: 0, initialized: false };
  let width = 1, height = 1, radius = 28, raf = 0, last = 0, inView = true, contact = null, hasPointer = false;
  const enabled = () => !still.matches && amount > 0;
  const round = (n) => Number(n.toFixed(3));
  const p = (point) => `${round(point.x + PADDING)} ${round(point.y + PADDING)}`;

  function bend(at, length, edge) {
    // The taper holds the rounded corners still, including their tangents.
    const taper = smoothstep((at - radius) / 26) * smoothstep((length - radius - at) / 26);
    return edge.value * Math.exp(-((at - edge.center) ** 2) / (2 * 55 * 55)) * taper;
  }
  function draw() {
    let d = "M" + p({ x: radius, y: 0 });
    const curve = (point, length) => {
      const count = Math.max(12, Math.min(90, Math.ceil(length / 12))), step = 1 / count;
      const tangent = (t) => {
        const a = point(t - .001), b = point(t + .001);
        return { x: (b.x - a.x) / .002, y: (b.y - a.y) / .002 };
      };
      for (let i = 0; i < count; i++) {
        const t = i * step, a = point(t), b = point(t + step), ta = tangent(t), tb = tangent(t + step);
        d += " C" + p({ x: a.x + ta.x * step / 3, y: a.y + ta.y * step / 3 }) + " " + p({ x: b.x - tb.x * step / 3, y: b.y - tb.y * step / 3 }) + " " + p(b);
      }
    };
    curve((t) => { const x = radius + t * (width - 2 * radius); return { x, y: -bend(x, width, edges[0]) }; }, width - 2 * radius);
    d += " Q" + p({ x: width, y: 0 }) + " " + p({ x: width, y: radius });
    curve((t) => { const y = radius + t * (height - 2 * radius); return { x: width + bend(y, height, edges[1]), y }; }, height - 2 * radius);
    d += " Q" + p({ x: width, y: height }) + " " + p({ x: width - radius, y: height });
    curve((t) => { const x = width - radius - t * (width - 2 * radius); return { x, y: height + bend(x, width, edges[2]) }; }, width - 2 * radius);
    d += " Q" + p({ x: 0, y: height }) + " " + p({ x: 0, y: height - radius });
    curve((t) => { const y = height - radius - t * (height - 2 * radius); return { x: -bend(y, height, edges[3]), y }; }, height - 2 * radius);
    d += " Q" + p({ x: 0, y: 0 }) + " " + p({ x: radius, y: 0 }) + " Z";
    outline.setAttribute("d", d);
    clip.setAttribute("d", d);
  }
  function targets() {
    const locations = [
      { at: pointer.x, out: -pointer.y, length: width },
      { at: pointer.y, out: pointer.x - width, length: height },
      { at: pointer.x, out: pointer.y - height, length: width },
      { at: pointer.y, out: -pointer.x, length: height },
    ];
    locations.forEach(({ at, out, length }, i) => {
      const edge = edges[i];
      if (hasPointer && at > radius && at < length - radius && Math.abs(out) < 75) {
        edge.center = at;
        const proximity = smoothstep(1 - Math.abs(out) / 75);
        edge.target = Math.max(-12, Math.min(22, 12 + out * .8)) * proximity * amount;
      } else edge.target = 0;
    });
  }
  function clearRipples() {
    waves.fill(null);
    rippleNodes.forEach((node) => { node.style.opacity = "0"; });
  }
  function ripple(event) {
    if (!enabled() || strength === 0 || !inView || document.hidden || event.button !== 0 || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) return;
    const point = locate(event);
    if (point.x < 0 || point.x > width || point.y < 0 || point.y > height || !waves.length) return;
    const slot = nextWave++ % waves.length;
    waves[slot] = { ...point, age: 0, reach: Math.max(100, Math.min(270, width * .3)) };
    rippleNodes[slot].setAttribute("transform", `translate(${point.x + PADDING} ${point.y + PADDING})`);
    rippleNodes[slot].style.opacity = "0";
    wake();
  }
  function drawRipples(dt) {
    waves.forEach((wave, i) => {
      if (!wave) return;
      wave.age += dt;
      const progress = Math.min(1, wave.age / RIPPLE_DURATION);
      const reach = 18 + wave.reach * (1 - (1 - progress) ** 2);
      const fadeIn = smoothstep(wave.age / .09);
      rippleNodes[i].style.opacity = String(Math.min(1, strength * .8 * fadeIn * (1 - progress) ** 1.4));
      rippleCircles[i].forEach((circle) => circle.setAttribute("r", String(round(reach))));
      if (progress === 1) { waves[i] = null; rippleNodes[i].style.opacity = "0"; }
    });
  }
  function tick(now) {
    raf = 0;
    if (!enabled() || !inView || document.hidden) { last = 0; return; }
    const dt = Math.min(.05, Math.max(.001, (now - (last || now - 16.67)) / 1000));
    last = now;
    const follow = 1 - Math.exp(-18 * dt), fade = 1 - Math.exp(-16 * dt);
    pointer.x += (pointer.targetX - pointer.x) * follow;
    pointer.y += (pointer.targetY - pointer.y) * follow;
    pointer.visible += (pointer.targetVisible - pointer.visible) * fade;
    targets();
    // Small integration steps keep the springs stable on slow or uneven displays.
    const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
    for (let step = 0; step < steps; step++) for (const edge of edges) {
      edge.velocity += (-260 * (edge.value - edge.target) - 18 * edge.velocity) * h;
      edge.value += edge.velocity * h;
      if (Math.abs(edge.value) > 29) { edge.value = Math.sign(edge.value) * 29; edge.velocity = 0; }
    }
    draw();
    drawRipples(dt);
    if (lens) {
      lens.style.transform = `translate3d(${round(pointer.x - diameter / 2)}px,${round(pointer.y - diameter / 2)}px,0)`;
      lens.style.opacity = String(round(pointer.visible));
    }
    const unsettled = edges.some((e) => Math.abs(e.value - e.target) > .015 || Math.abs(e.velocity) > .05)
      || Math.abs(pointer.x - pointer.targetX) + Math.abs(pointer.y - pointer.targetY) > .1
      || Math.abs(pointer.visible - pointer.targetVisible) > .002 || waves.some(Boolean);
    if (unsettled) wake();
    else {
      edges.forEach((e) => { e.value = e.target; e.velocity = 0; });
      draw();
      pointer.visible = pointer.targetVisible;
      if (lens) lens.style.opacity = String(pointer.visible);
      last = 0;
    }
  }
  function wake() {
    if (enabled() && inView && !document.hidden && !raf) raf = requestAnimationFrame(tick);
  }
  function reset(immediate = false) {
    hasPointer = false;
    contact = null;
    pointer.targetVisible = 0;
    edges.forEach((e) => { e.target = 0; });
    if (immediate) {
      cancelAnimationFrame(raf);
      raf = 0; last = 0; pointer.visible = 0; pointer.initialized = false;
      clearRipples();
      edges.forEach((e) => { e.value = 0; e.velocity = 0; });
      if (lens) lens.style.opacity = "0";
      draw();
    } else wake();
  }
  function locate(event) {
    const bounds = panel.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * width / bounds.width, y: (event.clientY - bounds.top) * height / bounds.height };
  }
  function update(event) {
    if (!enabled() || !inView || document.hidden) return;
    const point = locate(event);
    const near = point.x > -75 && point.x < width + 75 && point.y > -75 && point.y < height + 75;
    if (!near) { if (hasPointer) reset(); return; }
    const control = event.target instanceof Element && !!event.target.closest(CONTROL_SELECTOR);
    if (!pointer.initialized) { pointer.x = point.x; pointer.y = point.y; pointer.initialized = true; }
    pointer.targetX = point.x;
    pointer.targetY = point.y;
    // The droplet fades back over links so it never sits on top of the word being read.
    pointer.targetVisible = event.pointerType === "touch" ? 0 : control ? .18 : 1;
    hasPointer = true;
    wake();
  }
  function move(event) {
    if (event.pointerType === "touch" && event.pointerId !== contact) return;
    update(event);
  }
  function down(event) {
    ripple(event);
    if (event.pointerType !== "touch") { update(event); return; }
    if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) return;
    const point = locate(event);
    if (point.x < -24 || point.x > width + 24 || point.y < -24 || point.y > height + 24) return;
    contact = event.pointerId;
    update(event);
  }
  function release(event) {
    if (event.type === "pointercancel") { reset(true); return; }
    if (event.pointerId === contact) reset();
  }
  function resize() {
    width = Math.max(1, panel.offsetWidth);
    height = Math.max(1, panel.offsetHeight);
    radius = Math.min(parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 28, width / 2, height / 2);
    rim.setAttribute("viewBox", `0 0 ${width + PADDING * 2} ${height + PADDING * 2}`);
    reset(true);
  }

  new ResizeObserver(resize).observe(panel);
  resize();
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; if (!inView) reset(true); }).observe(panel);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", down, { passive: true });
  window.addEventListener("pointerup", release, { passive: true });
  window.addEventListener("pointercancel", release, { passive: true });
  document.addEventListener("pointerout", (event) => { if (!event.relatedTarget) reset(); }, { passive: true });
  window.addEventListener("scroll", () => { if (hasPointer || waves.some(Boolean)) reset(true); }, { passive: true, capture: true });
  window.addEventListener("blur", () => reset(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) reset(true); });
  still.addEventListener?.("change", () => reset(true));
}

/** The layers every liquid panel shares: the glass surface, clipped to the elastic outline, and
 *  the SVG that draws that outline and the click ripples. */
function glassLayers(clipId) {
  const surface = el("div", { class: "footer-glass__surface glass-material", "aria-hidden": "true" });
  surface.style.clipPath = `url(#${clipId})`;
  const rim = el("svg", { class: "footer-glass__rim", viewBox: "0 0 1064 664", preserveAspectRatio: "none", "aria-hidden": "true" }, SVG);
  const defs = el("defs", {}, SVG);
  const clipPath = el("clipPath", { id: clipId, clipPathUnits: "userSpaceOnUse" }, SVG);
  const clip = el("path", {}, SVG);
  clipPath.append(clip);
  defs.append(clipPath);
  const rippleLayer = el("g", { "clip-path": `url(#${clipId})` }, SVG);
  for (let i = 0; i < 3; i++) {
    const group = el("g", { class: "footer-glass__ripple", opacity: "0" }, SVG);
    group.append(
      el("circle", { class: "footer-glass__ripple-shadow", cy: "1.5", r: "0", "vector-effect": "non-scaling-stroke" }, SVG),
      el("circle", { class: "footer-glass__ripple-highlight", r: "0", "vector-effect": "non-scaling-stroke" }, SVG),
    );
    rippleLayer.append(group);
  }
  const outline = el("path", { "vector-effect": "non-scaling-stroke" }, SVG);
  rim.append(defs, rippleLayer, outline);
  return { surface, rim, clip, outline, rippleLayer };
}

/** The header as the same glass: one bar with the elastic edge and click ripples. It has no
 *  pointer droplet, which would sit on the navigation words, and its edges pull less far, so
 *  the bar stays calm while someone is aiming at a link. */
export function mountGlassHeader(header, { intensity = .5, rippleStrength = .8 } = {}) {
  const panel = header.querySelector(":scope > .container");
  if (!panel || header.classList.contains("is-liquid")) return;
  const { surface, rim, clip, outline, rippleLayer } = glassLayers("header-glass-clip");
  panel.prepend(surface);
  panel.append(rim);
  header.classList.add("is-liquid");
  liquidMotion({ panel, rim, clip, outline, rippleLayer, lens: null, intensity, rippleStrength, diameter: 0 });
}

export function mountGlassFooter(footer, { intensity = 1, rippleStrength = 1, cursorSize = 32 } = {}) {
  const panel = footer.querySelector(":scope > .container");
  const grid = panel?.querySelector(".footer-grid");
  if (!panel || !grid || footer.classList.contains("is-liquid")) return;

  // 1. Backdrop: the live gradient, drawn only while the footer is on screen. It sits behind
  // frosted glass, so one canvas pixel per CSS pixel is plenty and there is no grain. The CSS
  // gradient on the footer stays underneath for browsers without WebGL.
  const backdrop = el("div", { class: "footer-backdrop", "aria-hidden": "true" });
  footer.prepend(backdrop);
  mountGradient(backdrop, { edge: .6, startAt: 132, grain: 0, maxDpr: 1 });

  // 2. Liquid layers around the untouched footer content.
  const { surface, rim, clip, outline, rippleLayer } = glassLayers("footer-glass-clip");
  const card = el("div", { class: "footer-glass__card glass-material", "aria-hidden": "true" });
  const diameter = Math.max(18, Math.min(cursorSize, 56));
  const lens = el("div", { class: "footer-glass__lens glass-material", "aria-hidden": "true" });
  lens.style.width = lens.style.height = `${diameter}px`;

  panel.prepend(surface);
  grid.prepend(card);
  panel.append(rim, lens);
  footer.classList.add("is-liquid");

  // On a phone the panel sits 20px from the screen edge, so the edges pull less far.
  const narrow = window.matchMedia("(max-width: 720px)").matches;
  liquidMotion({ panel, rim, clip, outline, rippleLayer, lens, intensity: narrow ? intensity * .55 : intensity, rippleStrength, diameter });
  glassOptics(footer, [card, lens]);
}
