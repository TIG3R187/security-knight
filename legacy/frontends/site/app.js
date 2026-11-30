const heroVisual = document.querySelector(".hero-visual");
const heroCards = [...document.querySelectorAll(".hero-card[data-card]")];

function setActiveCard(cardId) {
  if (!heroVisual || !cardId) {
    return;
  }

  heroVisual.dataset.activeCard = cardId;

  for (const card of heroCards) {
    const isActive = card.dataset.card === cardId;
    card.classList.toggle("active", isActive);
    card.setAttribute("aria-pressed", String(isActive));
  }
}

function bindHeroCardEvents() {
  for (const card of heroCards) {
    card.addEventListener("click", () => {
      setActiveCard(card.dataset.card);
    });

    card.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }

      event.preventDefault();
      setActiveCard(card.dataset.card);
    });
  }
}

setActiveCard(heroVisual?.dataset.activeCard || "center");
bindHeroCardEvents();
