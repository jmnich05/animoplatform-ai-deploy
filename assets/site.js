const root = document.documentElement;
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = reducedMotionQuery.matches;

// Add Google Ads as a destination on the existing Google tag. This preserves
// the ad-click context between the landing page and the booking page.
if (typeof window.gtag === "function") {
  window.gtag("config", "AW-18406215463");
}

document.querySelectorAll("[data-year]").forEach((node) => {
  node.textContent = new Date().getFullYear();
});

// Liquid glass header and footer: site.css draws the plain glass; this adds the moving parts
// once the browser is idle, so it never competes with the page's own first paint.
const siteFooter = document.querySelector(".site-footer");
const glassHeader = document.querySelector(".site-header");
if (siteFooter || glassHeader) {
  const startGlass = () => import("/assets/glass-footer.js?v=20261204-header")
    .then(({ mountGlassFooter, mountGlassHeader }) => {
      if (glassHeader) mountGlassHeader(glassHeader);
      if (siteFooter) mountGlassFooter(siteFooter);
    })
    .catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(startGlass, { timeout: 2500 });
  else window.setTimeout(startGlass, 600);
}

// Email links. A mailto: link only does something if the visitor's browser has a mail app
// set up; in a private window or on a shared computer a click can do nothing at all. So every
// email link also copies the address and says so, and the mail app still opens where there is one.
let copyNote = null, copyNoteTimer = 0;
document.addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href^="mailto:"]') : null;
  if (!link) return;
  const address = decodeURIComponent(link.getAttribute("href").slice(7).split("?")[0]);
  // Where the browser refuses the copy, the note still shows the address so it can be typed.
  const copy = navigator.clipboard ? navigator.clipboard.writeText(address).then(() => true, () => false) : Promise.resolve(false);
  copy.then((copied) => {
    copyNote?.remove();
    copyNote = document.createElement("div");
    copyNote.className = "copy-note";
    copyNote.setAttribute("role", "status");
    copyNote.textContent = copied ? `Copied ${address}` : `Email ${address}`;
    document.body.append(copyNote);
    const box = link.getBoundingClientRect(), width = copyNote.offsetWidth;
    copyNote.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, box.left + box.width / 2 - width / 2))}px`;
    copyNote.style.top = `${Math.max(12, box.top - copyNote.offsetHeight - 10)}px`;
    clearTimeout(copyNoteTimer);
    copyNoteTimer = setTimeout(() => { copyNote?.remove(); copyNote = null; }, copied ? 3200 : 6000);
  });
});

const siteHeader = document.querySelector("[data-site-header]");
const navToggle = document.querySelector("[data-nav-toggle]");
const navToggleLabel = navToggle?.querySelector("[data-nav-toggle-label]");
const mobileNav = document.querySelector("[data-mobile-nav]");

// The header is sticky on every page and tightens once the page scrolls.
function syncHeader() {
  siteHeader?.classList.toggle("is-scrolled", window.scrollY > 8);
}
syncHeader();
window.addEventListener("scroll", syncHeader, { passive: true });

function setMenu(open) {
  if (!navToggle || !mobileNav) return;
  // The menu sheet starts below the header, wherever its bottom edge is right now: at the top of a page the guide bar sits above it.
  if (open && siteHeader) root.style.setProperty("--header-h", `${Math.round(siteHeader.getBoundingClientRect().bottom)}px`);
  navToggle.setAttribute("aria-expanded", String(open));
  mobileNav.classList.toggle("is-open", open);
  document.body.classList.toggle("menu-open", open);
  const icon = navToggle.querySelector("i");
  if (icon) icon.className = open ? "ph ph-x" : "ph ph-list";
  if (navToggleLabel) navToggleLabel.textContent = open ? "Close" : "Menu";
}

function closeMenu() {
  setMenu(false);
}

navToggle?.addEventListener("click", () => {
  setMenu(navToggle.getAttribute("aria-expanded") !== "true");
});

mobileNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || navToggle?.getAttribute("aria-expanded") !== "true") return;
  closeMenu();
  navToggle.focus();
});
// Widening past the phone and tablet layout hides the toggle, so never leave the sheet open behind it.
window.matchMedia("(min-width: 1121px)").addEventListener("change", (event) => {
  if (event.matches) closeMenu();
});

document.querySelectorAll("[data-track]").forEach((link) => {
  link.addEventListener("click", () => {
    if (typeof window.gtag === "function") {
      window.gtag("event", "cta_click", {
        cta_name: link.dataset.track,
        page_path: window.location.pathname,
      });
    }
    if (typeof window.fbq === "function") {
      window.fbq("trackCustom", "CTAClick", { cta_name: link.dataset.track });
    }
  });
});

// Calendly's embedded scheduler reports a completed booking to the parent page.
// Translate only that outcome into GA4, Google Ads and Meta; never forward Calendly's invitee payload.
let calendlyLeadSent = false;
window.addEventListener("message", (event) => {
  if (
    event.origin !== "https://calendly.com" ||
    typeof event.data !== "object" ||
    event.data?.event !== "calendly.event_scheduled" ||
    calendlyLeadSent
  ) return;

  calendlyLeadSent = true;
  if (typeof window.gtag === "function") {
    window.gtag("event", "generate_lead", {
      lead_source: "website_calendly",
      booking_type: "initial_consultation",
      page_path: window.location.pathname,
    });
    window.gtag("event", "conversion", {
      send_to: "AW-18406215463/XfdbCKXAseYcEKee4shE",
    });
  }
  // Meta receives the same outcome: that a consultation was booked, nothing about who booked it.
  if (typeof window.fbq === "function") {
    window.fbq("track", "Lead", { content_name: "initial_consultation" });
  }
});

const growthStage = document.querySelector("[data-growth-stage]");
const growthArt = document.querySelector("[data-growth-art]");
const growthClose = document.querySelector("[data-growth-close]");
const growthCanvas = document.querySelector("[data-growth-canvas]");
let depthRenderer = null;
let depthRendererInit = null;
let heroPanX = 0;
let heroPanY = 0;
let heroDrift = 0;
let heroMaxX = 0;
let heroMaxY = 0;
let heroExpanded = false;
let heroDragging = false;
let heroPointerId = null;
let heroPointerX = 0;
let heroPointerY = 0;
let frame = 0;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function sizeHeroArt() {
  if (!growthStage || !growthArt) return;
  const box = growthStage.getBoundingClientRect();
  if (!box.width || !box.height) return;

  const naturalWidth = growthArt.naturalWidth || 2048;
  const naturalHeight = growthArt.naturalHeight || 1152;
  const coverScale = Math.max(box.width / naturalWidth, box.height / naturalHeight);
  const zoom = heroExpanded ? 1.48 : 1.34;
  const renderWidth = naturalWidth * coverScale * zoom;
  const renderHeight = naturalHeight * coverScale * zoom;
  const edgeBuffer = Math.max(24, Math.min(box.width, box.height) * 0.045);

  // Keep a deliberate overscan buffer so fast wheel and pointer input can
  // never land on the literal edge of the artwork.
  heroMaxX = Math.max(0, (renderWidth - box.width) / 2 - edgeBuffer);
  heroMaxY = Math.max(0, (renderHeight - box.height) / 2 - edgeBuffer);
  growthStage.style.setProperty("--hero-render-width", `${renderWidth}px`);
  growthStage.style.setProperty("--hero-render-height", `${renderHeight}px`);
  depthRenderer?.resize();
  queueHeroPosition();
}

function paintHeroPosition() {
  if (!growthStage) return;
  growthStage.style.setProperty("--hero-x", `${-heroPanX * heroMaxX}px`);
  growthStage.style.setProperty("--hero-y", `${-heroPanY * heroMaxY}px`);
  depthRenderer?.setView({ panX: heroPanX, panY: heroPanY, drift: heroDrift, expanded: heroExpanded });
  frame = 0;
}

function queueHeroPosition() {
  if (!frame) frame = requestAnimationFrame(paintHeroPosition);
}

function setHeroExpanded(expanded) {
  if (!growthStage || heroExpanded === expanded) return;
  heroExpanded = expanded;
  growthStage.classList.toggle("is-expanded", expanded);
  growthStage.setAttribute("aria-expanded", String(expanded));
  document.body.classList.toggle("hero-exploring", expanded);
  if (expanded) {
    heroDrift = 0;
    growthStage.style.setProperty("--hero-drift-y", "0px");
  }
  if (!expanded) {
    heroPanX = 0;
    heroPanY = 0;
  }
  requestAnimationFrame(() => requestAnimationFrame(sizeHeroArt));
  if (expanded) growthStage.focus({ preventScroll: true });
}

async function initDepthRenderer() {
  if (
    reducedMotion ||
    depthRenderer ||
    depthRendererInit ||
    !growthStage ||
    !growthArt ||
    !growthCanvas ||
    !growthStage.dataset.depthSrc
  ) return;

  depthRendererInit = import("/assets/depth-pan-renderer.js?v=20260822-living")
    .then(({ mountDepthPanRenderer }) => mountDepthPanRenderer({
      stage: growthStage,
      image: growthArt,
      canvas: growthCanvas,
      depthUrl: growthStage.dataset.depthSrc,
      strength: Number(growthStage.dataset.depthStrength),
      focus: Number(growthStage.dataset.depthFocus),
    }))
    .then((renderer) => {
      depthRenderer = renderer;
      if (reducedMotion) {
        depthRenderer.setActive(false);
        return;
      }
      depthRenderer.setView({ panX: heroPanX, panY: heroPanY, drift: heroDrift, expanded: heroExpanded });
      depthRenderer.resize();
    })
    .catch(() => {
      growthStage.dataset.depthState = "fallback";
      growthStage.classList.remove("is-depth-ready");
      growthCanvas.hidden = true;
    })
    .finally(() => {
      depthRendererInit = null;
    });
}

function moveHeroFromPointer(event) {
  if (!growthStage) return;
  const box = growthStage.getBoundingClientRect();
  heroPanX = clamp(((event.clientX - box.left) / box.width - 0.5) * 2, -1, 1);
  heroPanY = clamp(((event.clientY - box.top) / box.height - 0.5) * 2, -1, 1);
  queueHeroPosition();
}

if (growthStage && growthArt) {
  growthStage.addEventListener("depthrendererfallback", () => {
    depthRenderer = null;
  });

  if (growthArt.complete) {
    sizeHeroArt();
    initDepthRenderer();
  } else {
    growthArt.addEventListener("load", () => {
      sizeHeroArt();
      initDepthRenderer();
    }, { once: true });
  }
  window.addEventListener("resize", sizeHeroArt);
  if ("ResizeObserver" in window) {
    const growthObserver = new ResizeObserver(sizeHeroArt);
    growthObserver.observe(growthStage);
  }
  growthStage.addEventListener("animationend", sizeHeroArt);

  growthStage.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") {
      if (!heroDragging || event.pointerId !== heroPointerId) return;
      const sensitivityX = heroMaxX ? 1 / heroMaxX : 0;
      const sensitivityY = heroMaxY ? 1 / heroMaxY : 0;
      heroPanX = clamp(heroPanX - (event.clientX - heroPointerX) * sensitivityX, -1, 1);
      heroPanY = clamp(heroPanY - (event.clientY - heroPointerY) * sensitivityY, -1, 1);
      heroPointerX = event.clientX;
      heroPointerY = event.clientY;
      queueHeroPosition();
      return;
    }
    if (!heroDragging) moveHeroFromPointer(event);
  });

  growthStage.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    if (!heroExpanded) setHeroExpanded(true);
    heroDragging = true;
    heroPointerId = event.pointerId;
    heroPointerX = event.clientX;
    heroPointerY = event.clientY;
    growthStage.classList.add("is-dragging");
    growthStage.setPointerCapture(event.pointerId);
  });

  const finishHeroDrag = (event) => {
    if (event.pointerId !== heroPointerId) return;
    heroDragging = false;
    heroPointerId = null;
    growthStage.classList.remove("is-dragging");
  };

  growthStage.addEventListener("pointerup", finishHeroDrag);
  growthStage.addEventListener("pointercancel", finishHeroDrag);
  growthStage.addEventListener("lostpointercapture", finishHeroDrag);

  growthStage.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (!heroExpanded) setHeroExpanded(true);

    const horizontalDelta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    const verticalDelta = event.shiftKey ? 0 : event.deltaY;
    heroPanX = clamp(heroPanX + horizontalDelta / Math.max(180, heroMaxX * 1.5), -1, 1);
    heroPanY = clamp(heroPanY + verticalDelta / Math.max(180, heroMaxY * 1.5), -1, 1);
    queueHeroPosition();
  }, { passive: false });

  growthStage.addEventListener("click", () => {
    if (!heroExpanded) setHeroExpanded(true);
  });
  growthClose?.addEventListener("click", (event) => {
    event.stopPropagation();
    setHeroExpanded(false);
  });

  document.addEventListener("pointerdown", (event) => {
    if (heroExpanded && !growthStage.contains(event.target)) setHeroExpanded(false);
  });

  growthStage.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setHeroExpanded(!heroExpanded);
      return;
    }
    if (event.key === "Escape" && heroExpanded) {
      event.preventDefault();
      setHeroExpanded(false);
      return;
    }
    const box = growthStage.getBoundingClientRect();
    const directions = {
      ArrowLeft: [-Math.max(40, box.width * .08), 0],
      ArrowRight: [Math.max(40, box.width * .08), 0],
      ArrowUp: [0, -Math.max(40, box.height * .08)],
      ArrowDown: [0, Math.max(40, box.height * .08)],
    };
    if (!directions[event.key]) return;
    event.preventDefault();
    if (!heroExpanded) setHeroExpanded(true);
    heroPanX = clamp(heroPanX + directions[event.key][0] / Math.max(1, heroMaxX), -1, 1);
    heroPanY = clamp(heroPanY + directions[event.key][1] / Math.max(1, heroMaxY), -1, 1);
    queueHeroPosition();
  });
}

if (!reducedMotion) {
  import("https://cdn.jsdelivr.net/npm/motion@13.1.1/+esm")
    .then(({ animate, inView, scroll }) => {
      root.classList.add("motion-ready");

      inView("[data-reveal]", (element) => {
        element.classList.add("is-visible");
        animate(element, { opacity: [0, 1], y: [24, 0] }, { duration: 0.62, easing: [0.22, 1, 0.36, 1] });
      }, { margin: "0px 0px -10% 0px", amount: 0.18 });

      if (growthStage) {
        scroll((progress) => {
          if (reducedMotion || heroExpanded) return;
          heroDrift = (progress - 0.5) * 28;
          growthStage.style.setProperty("--hero-drift-y", `${heroDrift}px`);
          depthRenderer?.setView({ panX: heroPanX, panY: heroPanY, drift: heroDrift, expanded: false });
        }, { target: growthStage, offset: ["start end", "end start"] });
      }

    })
    .catch(() => {
      root.classList.remove("motion-ready");
      document.querySelectorAll("[data-reveal]").forEach((element) => element.classList.add("is-visible"));
    });
} else {
  document.querySelectorAll("[data-reveal]").forEach((element) => element.classList.add("is-visible"));
}

reducedMotionQuery.addEventListener?.("change", (event) => {
  reducedMotion = event.matches;
  if (reducedMotion) {
    heroDrift = 0;
    growthStage?.style.setProperty("--hero-drift-y", "0px");
    depthRenderer?.setActive(false);
  } else if (depthRenderer) {
    depthRenderer.setActive(true);
    depthRenderer.setView({ panX: heroPanX, panY: heroPanY, drift: heroDrift, expanded: heroExpanded });
    depthRenderer.resize();
  } else {
    initDepthRenderer();
  }
});
