const filterButtons = document.querySelectorAll(".filter-button");
const sortSelect = document.querySelector("#project-sort");
const projectList = document.querySelector(".project-list");
const projectCount = document.querySelector("#project-count");

let activeFilter = "all";

function updateProjects() {
  const cards = [...projectList.querySelectorAll(".project-card")];
  const visibleCards = cards.filter((card) => {
    const visible = activeFilter === "all" || card.dataset.category === activeFilter;
    card.hidden = !visible;
    return visible;
  });

  visibleCards.sort((a, b) => {
    if (sortSelect.value === "name") {
      return a.dataset.name.localeCompare(b.dataset.name, "ja");
    }

    const difference = Number(a.dataset.order) - Number(b.dataset.order);
    return sortSelect.value === "oldest" ? difference : -difference;
  });

  visibleCards.forEach((card) => projectList.append(card));
  projectCount.textContent = String(visibleCards.length);
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    filterButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    updateProjects();
  });
});

sortSelect.addEventListener("change", updateProjects);

updateProjects();

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

if (finePointer) {
  document.body.classList.add("has-fine-pointer");

  const cursorDot = document.createElement("span");
  const cursorRing = document.createElement("span");
  cursorDot.className = "cursor-dot";
  cursorRing.className = "cursor-ring";
  document.body.append(cursorDot, cursorRing);

  let mouseX = -100;
  let mouseY = -100;
  let ringX = mouseX;
  let ringY = mouseY;

  window.addEventListener("pointermove", (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    cursorDot.style.opacity = "1";
    cursorRing.style.opacity = "1";
    cursorDot.style.left = `${mouseX}px`;
    cursorDot.style.top = `${mouseY}px`;
  });

  function animateCursor() {
    ringX += (mouseX - ringX) * 0.16;
    ringY += (mouseY - ringY) * 0.16;
    cursorRing.style.left = `${ringX}px`;
    cursorRing.style.top = `${ringY}px`;
    window.requestAnimationFrame(animateCursor);
  }

  animateCursor();

  document.querySelectorAll("a, button, select").forEach((control) => {
    control.addEventListener("pointerenter", () => cursorRing.classList.add("is-hovering"));
    control.addEventListener("pointerleave", () => cursorRing.classList.remove("is-hovering"));
  });
}

const hero = document.querySelector(".hero");

if (hero && finePointer && !prefersReducedMotion) {
  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    hero.style.setProperty("--hero-x", `${(x * 8).toFixed(2)}px`);
    hero.style.setProperty("--hero-y", `${(y * 8).toFixed(2)}px`);
    hero.style.setProperty("--sun-x", `${(x * -12).toFixed(2)}px`);
    hero.style.setProperty("--sun-y", `${(y * -12).toFixed(2)}px`);
  });

  hero.addEventListener("pointerleave", () => {
    hero.style.setProperty("--hero-x", "0");
    hero.style.setProperty("--hero-y", "0");
    hero.style.setProperty("--sun-x", "0");
    hero.style.setProperty("--sun-y", "0");
  });
}

if (!prefersReducedMotion && finePointer) {
  document.querySelectorAll(".project-card").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const bounds = card.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      card.style.setProperty("--card-rx", `${(-y * 4).toFixed(2)}deg`);
      card.style.setProperty("--card-ry", `${(x * 5).toFixed(2)}deg`);
      card.style.setProperty("--card-y", "-2px");
    });

    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--card-rx", "0deg");
      card.style.setProperty("--card-ry", "0deg");
      card.style.setProperty("--card-y", "0");
    });
  });
}
