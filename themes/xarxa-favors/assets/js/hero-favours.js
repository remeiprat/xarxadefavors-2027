(function () {
  var root = document.querySelector("[data-hero-favours]");
  if (!root) {
    return;
  }

  var card = root.querySelector("[data-idea-card]");
  var textEl = root.querySelector("[data-idea-text]");
  var logoEl = root.querySelector(".idea-card__logo");
  var button = root.querySelector("[data-idea-next]");
  var actionButtons = root.querySelectorAll("[data-idea-action]");
  var live = root.querySelector("[data-hero-favours-live]");
  var composeDialog = document.getElementById("ideaComposeDialog");
  var composeTitle = document.getElementById("ideaComposeTitle");
  var composeText = document.getElementById("ideaComposeText");
  var copyBtn = document.getElementById("ideaCopyBtn");
  var goAlguPotBtn = document.getElementById("ideaGoAlguPotBtn");
  var toastEl = document.getElementById("homeToast");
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

  function trackEvent(path, title) {
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: path,
          title: title,
          event: true
        });
      }
    } catch (err) {
      // Ignorar si l'analítica no està disponible
    }
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    window.setTimeout(function () {
      toastEl.classList.remove("show");
    }, 3000);
  }

  function cleanIdeaForSentence(raw) {
    var s = String(raw || "").trim().replace(/\.$/, "");
    if (!s) return "";
    return s.charAt(0).toLowerCase() + s.slice(1);
  }

  function buildMessage(kind, rawIdea) {
    var idea = cleanIdeaForSentence(rawIdea);
    if (kind === "oferir") {
      return "Hola veïnes i veïns! M'ofereixo per si a algú li aniria bé això: " + idea + ". Si us fa servei, escriviu-me i ens posem d'acord quan ens vagi bé!";
    }
    return "Hola veïnes i veïns! Algú em podria donar un cop de mà amb això: " + idea + "? Sense pressa, m'adapto a quan us vagi bé. Moltes gràcies!";
  }

  function trackIdeaClick() {
    trackEvent("click-capsa-idees", "Capsa d'Idees: nova idea");
  }

  function render(idx, announceChange) {
    var favour = favours[idx];
    if (!favour) {
      return;
    }
    textEl.textContent = favour.title;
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

  // Llançador d'acció (Demanar / Oferir) a partir de la idea actual
  var currentActionKind = "demanar";
  if (actionButtons.length > 0 && composeDialog && composeText) {
    actionButtons.forEach(function (actBtn) {
      actBtn.addEventListener("click", function () {
        var kind = actBtn.getAttribute("data-idea-action") || "demanar";
        currentActionKind = kind;
        var currentText = textEl.textContent || "";
        trackEvent("idea-box-action", "Capsa d'Idees: " + kind);

        if (composeTitle) {
          composeTitle.textContent = kind === "oferir"
            ? "Ofereix aquest favor a «Algú pot?»"
            : "Demana aquest favor a «Algú pot?»";
        }
        composeText.value = buildMessage(kind, currentText);
        if (typeof composeDialog.showModal === "function") {
          composeDialog.showModal();
        } else {
          composeDialog.setAttribute("open", "");
        }
        composeText.focus();
      });
    });

    composeDialog.querySelectorAll("[data-idea-compose-close]").forEach(function (cBtn) {
      cBtn.addEventListener("click", function () {
        composeDialog.close();
      });
    });
    composeDialog.addEventListener("click", function (e) {
      if (e.target === composeDialog) composeDialog.close();
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var txt = (composeText.value || "").trim();
        if (!txt) return;
        trackEvent("copy-favor-template", "Plantilla copiada (capsa-" + currentActionKind + ")");
        var span = copyBtn.querySelector("span") || copyBtn;
        var orig = span.textContent;
        function done() {
          span.textContent = "Missatge copiat ✓";
          showToast("Missatge copiat! Ara el pots enganxar a «Algú pot?»");
          window.setTimeout(function () { span.textContent = orig; }, 2200);
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(txt).then(done).catch(function () {
            window.prompt("Copia aquest missatge:", txt);
          });
        } else {
          window.prompt("Copia aquest missatge:", txt);
        }
      });
    }

    if (goAlguPotBtn) {
      goAlguPotBtn.addEventListener("click", function () {
        if (composeDialog.open) {
          composeDialog.close();
        }
      });
    }
  }
})();
