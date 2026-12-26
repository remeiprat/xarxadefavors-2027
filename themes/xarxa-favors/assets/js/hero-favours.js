(function () {
  var root = document.querySelector("[data-hero-favours]");
  if (!root) {
    return;
  }

  var card = root.querySelector("[data-idea-card]");
  var textEl = root.querySelector("[data-idea-text]");
  var counterEl = root.querySelector("[data-idea-counter]");
  var logoEl = root.querySelector(".idea-card__logo");
  var button = root.querySelector("[data-idea-next]");
  var live = root.querySelector("[data-hero-favours-live]");
  var favours;

  try {
    favours = JSON.parse(root.getAttribute("data-favours") || "[]");
  } catch (error) {
    favours = [];
  }

  if (!card || !textEl || !button || !Array.isArray(favours) || favours.length === 0) {
    return;
  }

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var busy = false;
  var spinAngle = 0;
  var deck = [];
  var deckPos = 0;
  var lastShownIndex = -1;

  function buildShuffledDeck(avoidFirst) {
    var arr = [];
    for (var i = 0; i < favours.length; i++) {
      arr.push(i);
    }
    for (var j = arr.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = arr[j];
      arr[j] = arr[k];
      arr[k] = tmp;
    }
    if (arr.length > 1 && arr[0] === avoidFirst) {
      var swapIdx = 1 + Math.floor(Math.random() * (arr.length - 1));
      var t = arr[0];
      arr[0] = arr[swapIdx];
      arr[swapIdx] = t;
    }
    return arr;
  }

  function nextIdeaIndex() {
    if (deckPos >= deck.length) {
      deck = buildShuffledDeck(lastShownIndex);
      deckPos = 0;
    }
    var idx = deck[deckPos];
    deckPos += 1;
    lastShownIndex = idx;
    return idx;
  }

  function trackIdeaClick() {
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: "click-capsa-idees",
          title: "Capsa d'Idees: nova idea",
          event: true
        });
      }
    } catch (err) {
      // Ignorar si l'analítica no està disponible
    }
  }

  function render(idx, announceChange) {
    var favour = favours[idx];
    if (!favour) {
      return;
    }
    textEl.textContent = favour.title;
    if (counterEl) {
      counterEl.textContent = deckPos + " / " + favours.length;
    }
    if (announceChange && live) {
      live.textContent = "Nova idea de favor: " + favour.title;
    }
  }

  // Inicialitzar amb una idea aleatòria sense repetir fins a completar la baralla
  var initialIdx = nextIdeaIndex();
  render(initialIdx, false);

  button.addEventListener("click", function () {
    if (busy || favours.length < 2) {
      return;
    }
    busy = true;
    trackIdeaClick();

    var idx = nextIdeaIndex();
    if (reducedMotion.matches) {
      render(idx, true);
      busy = false;
      return;
    }

    card.classList.add("idea-card--swapping");
    if (logoEl) {
      spinAngle += 72;
      logoEl.style.transform = "rotate(" + spinAngle + "deg)";
    }

    window.setTimeout(function () {
      render(idx, true);
      card.classList.remove("idea-card--swapping");
      busy = false;
    }, 170);
  });
})();
