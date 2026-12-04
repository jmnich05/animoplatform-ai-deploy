// The four fixes as one expanding row (styles and the reasoning are in fix-row.css).
// One panel is always open. Pointing at, focusing or clicking another panel opens it instead.
// The cards' own markup is the content; this only wraps it and adds a spine button per card.

export function mountFixRow(grid) {
  const cards = Array.from(grid.querySelectorAll(":scope > .fix-card"));
  if (cards.length < 2 || grid.classList.contains("is-row")) return;
  const wide = window.matchMedia("(min-width: 1000px)");
  const bodies = [], spines = [];
  let open = 0, intent = 0;

  cards.forEach((card, index) => {
    const body = document.createElement("div");
    body.className = "fix-card__body";
    body.append(...card.childNodes);

    const tag = body.querySelector(".tag");
    const title = body.querySelector("h3")?.textContent.trim() ?? "";
    const spine = document.createElement("button");
    spine.type = "button";
    spine.className = "fix-card__spine";
    spine.setAttribute("aria-label", `${tag?.textContent.trim() ?? title}: ${title} Show this card.`);
    const top = document.createElement("span");
    top.className = "fix-card__spine-top";
    const icon = tag?.querySelector("i")?.cloneNode(true);
    const number = Object.assign(document.createElement("span"), { className: "fix-card__spine-num", textContent: String(index + 1).padStart(2, "0") });
    if (icon) top.append(icon);
    top.append(number);
    const heading = Object.assign(document.createElement("span"), { className: "fix-card__spine-title", textContent: title });
    const more = document.createElement("span");
    more.className = "fix-card__spine-more";
    more.innerHTML = 'Open <i class="ph ph-arrow-right" aria-hidden="true"></i>';
    spine.append(top, heading, more);

    card.append(body, spine);
    bodies.push(body);
    spines.push(spine);

    const choose = () => { clearTimeout(intent); show(index); };
    spine.addEventListener("click", choose);
    spine.addEventListener("focus", choose);
    // A short pause before opening on hover, so sweeping the pointer across the row does not
    // open every panel on the way.
    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse" || index === open) return;
      clearTimeout(intent);
      intent = setTimeout(() => show(index), 90);
    });
    card.addEventListener("pointerleave", () => clearTimeout(intent));
  });

  function show(index) {
    open = index;
    sync();
  }
  // In the row, a closed card's links must not take focus or be read out from behind its
  // spine. In the ordinary grid (narrow screens) every card is fully visible and usable.
  function sync() {
    const row = wide.matches;
    cards.forEach((card, index) => {
      const isOpen = index === open;
      card.classList.toggle("is-open", row && isOpen);
      bodies[index].inert = row && !isOpen;
      spines[index].hidden = !row;
      spines[index].tabIndex = row && !isOpen ? 0 : -1;
      spines[index].setAttribute("aria-expanded", String(isOpen));
    });
  }

  grid.classList.add("is-row");
  wide.addEventListener("change", sync);
  sync();
}
