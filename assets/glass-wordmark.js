// The glass wordmark in the footer: extruded letters made of clear glass that refract the
// footer's own backdrop. Ported from the "Liquid Glass Wordmark Footer" by Troy Lorents /
// Automate Flows. Loaded on demand by glass-footer.js because it needs three.js.
//
// Differences from the original: the letters are tweened with a few lines here instead of GSAP;
// the picture inside the letters is the footer's gradient still, not a photograph; and the
// word is "ánimo" with its accent, built from the font's own acute glyph.

import * as THREE from "/assets/vendor/three/three.module.min.js";

/* Embedded font data: six glyphs (a n i m o ´) of Helvetiker Bold.
Copyright (c) 2004 by MAGENTA Ltd. All Rights Reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy of the fonts accompanying this license ("Fonts") and associated documentation files (the "Font Software"), to reproduce and distribute the Font Software, including without limitation the rights to use, copy, merge, publish, distribute, and/or sell copies of the Font Software, and to permit persons to whom the Font Software is furnished to do so, subject to the following conditions:

The above copyright and this permission notice shall be included in all copies of one or more of the Font Software typefaces.

The Font Software may be modified, altered, or added to, and in particular the designs of glyphs or characters in the Fonts may be modified and additional glyphs or characters may be added to the Fonts, only if the fonts are renamed to names not containing the word "MgOpen", or if the modifications are accepted for inclusion in the Font Software itself by the each appointed Administrator.

This License becomes null and void to the extent applicable to Fonts or Font Software that has been modified and is distributed under the "MgOpen" name.

The Font Software may be sold as part of a larger software package but no copy of one or more of the Font Software typefaces may be sold by itself.

THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL MAGENTA OR PERSONS OR BODIES IN CHARGE OF ADMINISTRATION AND MAINTENANCE OF THE FONT SOFTWARE BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM OTHER DEALINGS IN THE FONT SOFTWARE.
*/
const typeface = {"glyphs":{"a":{"x_min":0,"x_max":700,"ha":786,"o":"m 700 0 l 488 0 q 465 93 469 45 q 365 5 427 37 q 233 -26 303 -26 q 65 37 130 -26 q 0 205 0 101 q 120 409 0 355 q 343 452 168 431 q 465 522 465 468 q 424 588 465 565 q 337 611 384 611 q 250 581 285 611 q 215 503 215 552 l 26 503 q 113 707 26 633 q 328 775 194 775 q 538 723 444 775 q 657 554 657 659 l 657 137 q 666 73 657 101 q 700 33 675 45 l 700 0 m 465 297 l 465 367 q 299 322 358 340 q 193 217 193 287 q 223 150 193 174 q 298 127 254 127 q 417 175 370 127 q 465 297 465 224 "},"n":{"x_min":0,"x_max":669,"ha":782,"o":"m 669 0 l 469 0 l 469 452 q 442 553 469 513 q 352 601 412 601 q 245 553 290 601 q 200 441 200 505 l 200 0 l 0 0 l 0 748 l 194 748 l 194 659 q 289 744 230 713 q 416 775 349 775 q 600 700 531 775 q 669 509 669 626 l 669 0 "},"i":{"x_min":14,"x_max":214,"ha":326,"o":"m 214 830 l 14 830 l 14 1013 l 214 1013 l 214 830 m 214 0 l 14 0 l 14 748 l 214 748 l 214 0 "},"m":{"x_min":0,"x_max":1065,"ha":1174,"o":"m 1065 0 l 866 0 l 866 483 q 836 564 866 532 q 759 596 807 596 q 663 555 700 596 q 627 454 627 514 l 627 0 l 433 0 l 433 481 q 403 563 433 531 q 323 596 374 596 q 231 554 265 596 q 197 453 197 513 l 197 0 l 0 0 l 0 748 l 189 748 l 189 665 q 279 745 226 715 q 392 775 333 775 q 509 744 455 775 q 606 659 563 713 q 695 744 640 713 q 814 775 749 775 q 992 702 920 775 q 1065 523 1065 630 l 1065 0 "},"o":{"x_min":0,"x_max":764,"ha":871,"o":"m 380 -26 q 105 86 211 -26 q 0 371 0 199 q 104 660 0 545 q 380 775 209 775 q 658 659 552 775 q 764 371 764 544 q 658 86 764 199 q 380 -26 552 -26 m 379 141 q 515 216 466 141 q 557 373 557 280 q 515 530 557 465 q 379 607 466 607 q 245 530 294 607 q 204 373 204 465 q 245 217 204 282 q 379 141 294 141 "},"´":{"x_min":0,"x_max":132,"ha":299,"o":"m 132 604 l 0 604 l 0 988 l 132 988 l 132 604 "}},"resolution":1000,"familyName":"Helvetiker","ascender":1216,"descender":-334,"boundingBox":{"yMin":-333,"xMin":-162,"yMax":1216,"xMax":1681},"underlineThickness":50};

// Accented letters the font lacks, as a base letter plus a mark drawn above it.
const COMPOSED = { "á": ["a", "´"] };

// A glyph outline (typeface.js format) as three.js shapes, one unit tall per em.
function glyphShapes(character) {
  const glyph = typeface.glyphs[character];
  if (!glyph?.o) return null;
  const scale = 1 / typeface.resolution, o = glyph.o.split(" "), path = new THREE.ShapePath();
  const next = (i) => Number(o[i]) * scale;
  for (let i = 0; i < o.length;) {
    const action = o[i++];
    if (action === "m") { path.moveTo(next(i), next(i + 1)); i += 2; }
    else if (action === "l") { path.lineTo(next(i), next(i + 1)); i += 2; }
    else if (action === "q") { path.quadraticCurveTo(next(i + 2), next(i + 3), next(i), next(i + 1)); i += 4; }
    else if (action === "b") { path.bezierCurveTo(next(i + 2), next(i + 3), next(i + 4), next(i + 5), next(i), next(i + 1)); i += 6; }
  }
  return path.toShapes();
}

function glyphGeometry(character, depth) {
  const shapes = glyphShapes(character);
  if (!shapes) return null;
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth, curveSegments: 18, bevelEnabled: true, bevelSegments: 8, bevelSize: .035, bevelThickness: .065 });
  geometry.computeBoundingBox();
  return geometry;
}

const expoOut = (t) => t >= 1 ? 1 : 1 - 2 ** (-10 * t);

export function mountGlassWordmark(host, { text, backdrop, backdropHost, tint = "#fbf5e9", opacity = .6, edge = .8, depth = .22, intensity = 1 }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); }
  catch { return false; }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#b9bd9f");
  // A long lens: the original's 28 degrees shows the sides of the outer letters, which reads
  // as heavy on a short lowercase word. 15 degrees keeps the depth but faces the letters forward.
  const FOV = 15;
  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 100);
  // Polished, colourless glass: the backdrop provides both what shows through the letters
  // and what reflects off them.
  const material = new THREE.MeshPhysicalMaterial({
    color: "white", metalness: 0, roughness: .015, transmission: 1,
    thickness: .95, ior: 1.5, clearcoat: 0, envMapIntensity: .3 + edge * .9,
    attenuationColor: "white", attenuationDistance: Infinity,
  });
  material.color.set("white").lerp(new THREE.Color(tint), opacity * .025);

  const thickness = Math.max(.08, Math.min(depth, .6));
  const group = new THREE.Group();
  const letters = [], geometries = [];
  let advance = 0;
  for (const character of Array.from(text.trim()).slice(0, 12)) {
    const [base, mark] = COMPOSED[character] ?? [character];
    const geometry = glyphGeometry(base, thickness);
    if (!geometry) continue;
    const box = geometry.boundingBox;
    geometry.translate(-box.min.x, 0, 0);
    geometries.push(geometry);
    const letter = new THREE.Group();
    letter.add(new THREE.Mesh(geometry, material));
    const width = box.max.x - box.min.x;
    const markGeometry = mark && glyphGeometry(mark, thickness);
    if (markGeometry) {
      // Centre the mark over the letter and keep a clear gap above it.
      // The font's acute is a near-upright tick, so it is leaned over to read as an accent at
      // this weight, then centred over the letter with a clear gap above it.
      let m = markGeometry.boundingBox;
      markGeometry.translate(-m.min.x, -m.min.y, 0);
      markGeometry.applyMatrix4(new THREE.Matrix4().set(1, .55, 0, 0, 0, .82, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
      markGeometry.computeBoundingBox();
      m = markGeometry.boundingBox;
      markGeometry.translate(width * .52 - (m.min.x + m.max.x) / 2, box.max.y + .08, 0);
      markGeometry.computeBoundingBox();
      geometries.push(markGeometry);
      letter.add(new THREE.Mesh(markGeometry, material));
    }
    letter.position.set(advance, 0, 0);
    advance += width + .045;
    letters.push(letter);
    group.add(letter);
  }
  if (!letters.length) { renderer.dispose(); return false; }
  advance -= .045;
  // Centre the word on both axes, whatever mix of tall and short letters it has.
  const extent = new THREE.Box3().setFromObject(group);
  group.position.set(-advance / 2, -(extent.min.y + extent.max.y) / 2, 0);
  const wordHeight = extent.max.y - extent.min.y;
  const pivot = new THREE.Group();
  pivot.rotation.x = -.055;
  pivot.add(group);
  scene.add(pivot);

  // The glass is drawn twice, once in colour and once as a white mask, so only the letters
  // themselves reach the page and the panel shows between them.
  const colorTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const maskTarget = new THREE.WebGLRenderTarget(1, 1, { samples: 2 });
  const maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const composite = new THREE.Scene();
  const quadMaterial = new THREE.ShaderMaterial({
    uniforms: { color: { value: colorTarget.texture }, mask: { value: maskTarget.texture } },
    vertexShader: "varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `uniform sampler2D color; uniform sampler2D mask; varying vec2 vUv;
      void main(){gl_FragColor=vec4(texture2D(color,vUv).rgb,texture2D(mask,vUv).r);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthTest: false,
  });
  composite.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMaterial));
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const black = new THREE.Color(0);

  function paint() {
    renderer.setRenderTarget(colorTarget);
    renderer.render(scene, camera);
    const background = scene.background;
    scene.background = black;
    scene.overrideMaterial = maskMaterial;
    renderer.setRenderTarget(maskTarget);
    renderer.render(scene, camera);
    scene.background = background;
    scene.overrideMaterial = null;
    renderer.setRenderTarget(null);
    renderer.render(composite, quadCamera);
  }

  // What is behind the letters on the page: the footer's gradient still, cropped to this box,
  // with a trace of the panel's tint.
  const sample = document.createElement("canvas"), ctx = sample.getContext("2d");
  let photo = null, environment = null, source = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  if (backdrop) {
    // Reflections come from a lightened copy of the backdrop, so the bevels catch light the
    // way glass does instead of mirroring the dark corners of the gradient.
    const sky = document.createElement("canvas");
    sky.width = 512; sky.height = 256;
    const skyCtx = sky.getContext("2d");
    skyCtx.drawImage(backdrop, 0, 0, sky.width, sky.height);
    skyCtx.fillStyle = "rgba(251,245,233,.55)";
    skyCtx.fillRect(0, 0, sky.width, sky.height);
    source = new THREE.CanvasTexture(sky);
    source.colorSpace = THREE.SRGBColorSpace;
    source.mapping = THREE.EquirectangularReflectionMapping;
    environment = pmrem.fromEquirectangular(source);
    scene.environment = environment.texture;
    photo = new THREE.CanvasTexture(sample);
    photo.colorSpace = THREE.SRGBColorSpace;
    scene.background = photo;
  }
  function sampleBackdrop() {
    if (!photo) return;
    const box = host.getBoundingClientRect(), ground = backdropHost.getBoundingClientRect();
    if (!box.width || !box.height) return;
    sample.width = Math.max(1, Math.round(box.width * 1.5));
    sample.height = Math.max(1, Math.round(box.height * 1.5));
    ctx.setTransform(1.5, 0, 0, 1.5, 0, 0);
    ctx.drawImage(backdrop, ground.x - box.x, ground.y - box.y, ground.width, ground.height);
    // The panel is frosted and tinted; the letters are clear glass, so they carry only a
    // trace of that tint and the gradient shows through them at close to full colour.
    ctx.globalAlpha = opacity * .22;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, box.width, box.height);
    ctx.globalAlpha = 1;
    photo.needsUpdate = true;
  }

  // Motion: letters swing in once, then the word leans a little toward the mouse.
  const lean = { x: -.055, y: 0, targetX: -.055, targetY: 0 };
  let raf = 0, last = 0, entrance = null, dirty = true;
  function frame(now) {
    raf = 0;
    const dt = Math.min(.05, (now - (last || now - 16.67)) / 1000);
    last = now;
    let moving = false;
    if (entrance !== null) {
      entrance += dt;
      letters.forEach((letter, i) => {
        const k = 1 - expoOut(Math.max(0, entrance - i * .065) / 1.4);
        letter.rotation.set(.12 * intensity * k, -.27 * intensity * k, 0);
        letter.position.z = -.5 * intensity * k;
      });
      if (entrance >= 1.4 + letters.length * .065) entrance = null; else moving = true;
      dirty = true;
    }
    const ease = 1 - Math.exp(-5 * dt);
    if (Math.abs(lean.targetX - lean.x) + Math.abs(lean.targetY - lean.y) > .0004) {
      lean.x += (lean.targetX - lean.x) * ease;
      lean.y += (lean.targetY - lean.y) * ease;
      pivot.rotation.set(lean.x, lean.y, 0);
      moving = dirty = true;
    }
    if (dirty) { paint(); dirty = false; }
    if (moving) raf = requestAnimationFrame(frame); else last = 0;
  }
  const render = () => { dirty = true; if (!raf) raf = requestAnimationFrame(frame); };

  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height);
    const dpr = renderer.getPixelRatio();
    colorTarget.setSize(Math.round(width * dpr), Math.round(height * dpr));
    maskTarget.setSize(Math.round(width * dpr), Math.round(height * dpr));
    camera.aspect = width / height;
    // Far enough back to fit the word's width, and never so close that its height is cropped.
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const fit = Math.max(advance / (2 * half * camera.aspect), wordHeight * 1.14 / (2 * half));
    camera.position.set(0, .035, fit * 1.04 + thickness + .15);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    sampleBackdrop();
    render();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  const arrival = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    arrival.disconnect();
    if (reduced.matches || intensity <= 0) return;
    entrance = 0;
    render();
  }, { threshold: .12 });
  arrival.observe(host);

  host.addEventListener("pointermove", (event) => {
    if (reduced.matches || event.pointerType !== "mouse") return;
    const box = host.getBoundingClientRect();
    lean.targetY = ((event.clientX - box.x) / box.width - .5) * .18 * intensity;
    lean.targetX = ((event.clientY - box.y) / box.height - .5) * .16 * intensity;
    render();
  });
  host.addEventListener("pointerleave", () => { lean.targetY = 0; lean.targetX = -.055; render(); });
  // A lost context (a long-idle tab, a GPU reset) is repainted when it returns.
  renderer.domElement.addEventListener("webglcontextrestored", () => { sampleBackdrop(); render(); });
  return true;
}
