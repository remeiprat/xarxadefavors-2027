(function () {
  var root = document.querySelector("[data-hero-favours]");
  if (!root) {
    return;
  }

  var chips = Array.prototype.slice.call(root.querySelectorAll(".hero-chip"));
  var list = root.querySelector(".hero__chips");
  var button = root.querySelector(".hero__art-toggle");
  var live = root.querySelector("[data-hero-favours-live]");
  var favours;

  try {
    favours = JSON.parse(root.getAttribute("data-favours") || "[]");
  } catch (error) {
    favours = [];
  }

  if (!button || !chips.length || !Array.isArray(favours) || favours.length <= chips.length) {
    if (button) {
      button.hidden = true;
    }
    return;
  }

  var step = chips.length;
  var index = 0;
  var busy = false;
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var fadeDuration = 160;

  function render() {
    chips.forEach(function (chip, offset) {
      var favour = favours[(index + offset) % favours.length];
      var use = chip.querySelector("use");
      var label = chip.querySelector(".hero-chip__label");
      if (use) {
        use.setAttribute("href", "#icon-" + favour.icon);
      }
      if (label) {
        label.textContent = favour.title;
      }
    });
  }

  function announce() {
    if (!live) {
      return;
    }
    var titles = chips.map(function (chip, offset) {
      return favours[(index + offset) % favours.length].title;
    });
    live.textContent = "Ara es mostren: " + titles.join(", ") + ".";
  }

  function swap() {
    if (busy) {
      return;
    }
    busy = true;
    index = (index + step) % favours.length;

    if (reducedMotion.matches) {
      render();
      announce();
      busy = false;
      return;
    }

    list.classList.add("hero__chips--swapping");
    window.setTimeout(function () {
      render();
      announce();
      list.classList.remove("hero__chips--swapping");
      busy = false;
    }, fadeDuration);
  }

  button.hidden = false;
  button.addEventListener("click", swap);
})();
