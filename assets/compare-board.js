// The homepage comparison board. assets/compare-board.css draws it; this adds the moving parts:
// one active row (hover, focus, tap, arrow keys), a glow that follows it, a sheen that follows
// the pointer across Ánimo's answer, rows that rise in the first time the board is seen, and
// the agency panes filling in as they scroll into view. Adapted from a Juice design direction.

const GLOWS = {
  "sage": "radial-gradient(circle, rgba(122,140,93,.52) 0%, rgba(245,166,35,.22) 55%, transparent 75%)",
  "marigold": "radial-gradient(circle, rgba(245,166,35,.5) 0%, rgba(232,130,107,.22) 55%, transparent 75%)",
  "coral": "radial-gradient(circle, rgba(232,130,107,.5) 0%, rgba(245,166,35,.22) 55%, transparent 75%)",
  "deep-sage": "radial-gradient(circle, rgba(74,93,58,.45) 0%, rgba(122,140,93,.26) 55%, transparent 75%)",
};

export function mountCompareBoard(stage) {
  const rows = Array.from(stage.querySelectorAll(".cmp-row"));
  const glow = stage.querySelector(".cmp-glow");
  if (!rows.length) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  const activate = (row) => {
    rows.forEach((r) => r.classList.toggle("is-active", r === row));
    if (!glow) return;
    const box = stage.getBoundingClientRect(), at = row.getBoundingClientRect();
    glow.style.transform = `translateY(${Math.round(at.top - box.top + at.height / 2 - 110)}px)`;
    glow.style.background = GLOWS[row.dataset.accent] ?? GLOWS.sage;
  };

  rows.forEach((row, index) => {
    const pane = row.querySelector(".cmp-animo");
    row.addEventListener("pointerenter", (event) => { if (event.pointerType !== "touch") activate(row); });
    row.addEventListener("focus", () => activate(row));
    row.addEventListener("click", () => activate(row));
    row.addEventListener("keydown", (event) => {
      const next = event.key === "ArrowDown" ? rows[index + 1] : event.key === "ArrowUp" ? rows[index - 1] : null;
      if (next) { event.preventDefault(); next.focus(); }
    });
    row.addEventListener("pointermove", (event) => {
      if (still.matches || !pane || event.pointerType === "touch") return;
      const box = pane.getBoundingClientRect();
      pane.style.setProperty("--mx", `${((event.clientX - box.left) / box.width * 100).toFixed(1)}%`);
      pane.style.setProperty("--my", `${((event.clientY - box.top) / box.height * 100).toFixed(1)}%`);
    }, { passive: true });
  });
  activate(rows.find((row) => row.classList.contains("is-active")) ?? rows[0]);
  new ResizeObserver(() => activate(stage.querySelector(".cmp-row.is-active") ?? rows[0])).observe(stage);

  if (still.matches) return;

  // Rows rise in, one after another, once the board is on screen. A board already in view when
  // this loads is left as it is, so nothing blinks out and back.
  if (stage.getBoundingClientRect().top > window.innerHeight * .85) {
    stage.classList.add("is-armed");
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      rows.forEach((row, i) => setTimeout(() => row.classList.add("is-in"), i * 95));
    }, { threshold: .15 });
    seen.observe(stage);
  }

  // The agency panes fill from the top as each row climbs the screen.
  const panes = Array.from(stage.querySelectorAll(".cmp-agency"));
  let queued = false, near = false;
  const fill = () => {
    queued = false;
    const vh = window.innerHeight || 800, start = vh * .92, end = vh * .48;
    panes.forEach((pane) => {
      const progress = Math.max(.18, Math.min(1, (start - pane.getBoundingClientRect().top) / (start - end)));
      pane.style.setProperty("--cmp-fill", progress.toFixed(3));
    });
  };
  new IntersectionObserver(([entry]) => { near = entry.isIntersecting; if (near) fill(); }, { rootMargin: "200px" }).observe(stage);
  window.addEventListener("scroll", () => { if (near && !queued) { queued = true; requestAnimationFrame(fill); } }, { passive: true });
  fill();
}
