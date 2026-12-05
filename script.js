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
