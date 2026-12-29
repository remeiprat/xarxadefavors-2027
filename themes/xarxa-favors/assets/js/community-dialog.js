(function () {
  // Tancar desplegables del menú d'escriptori en clicar fora o prémer Escape
  var navDropdowns = document.querySelectorAll("[data-nav-dropdown]");
  if (navDropdowns.length > 0) {
    document.addEventListener("click", function (event) {
      navDropdowns.forEach(function (dd) {
        if (dd.open && !dd.contains(event.target)) {
          dd.open = false;
        }
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        navDropdowns.forEach(function (dd) {
          if (dd.open) dd.open = false;
        });
      }
    });
  }

  function trackGoatCounterEvent(path, title) {
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: path,
          title: title,
          event: true
        });
      }
    } catch (err) {
      // Ignorar si l'usuari bloqueja analítica o encara no ha carregat
    }
  }

  // Copiar enllaços RSS a la pàgina /rss/
  var copyRssBtns = document.querySelectorAll("[data-copy-rss]");
  if (copyRssBtns.length > 0) {
    var copyLive = document.querySelector("[data-rss-copy-live]");
    copyRssBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var url = btn.getAttribute("data-copy-rss") || "";
        if (!url) return;
        var label = btn.querySelector("span") || btn;
        var origText = label.textContent;
        function markCopied() {
          label.textContent = "Enllaç copiat ✓";
          if (copyLive) copyLive.textContent = "Enllaç RSS copiat: " + url;
          window.setTimeout(function () {
            label.textContent = origText;
          }, 2200);
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(url).then(markCopied).catch(function () {
            window.prompt("Copia aquest enllaç RSS:", url);
          });
        } else {
          window.prompt("Copia aquest enllaç RSS:", url);
        }
      });
    });
  }

  // Copiar plantilles de missatge (p. ex. a /primer-favor/)
  var copyTplBtns = document.querySelectorAll("[data-copy-template]");
  if (copyTplBtns.length > 0) {
    var tplLive = document.querySelector("[data-template-copy-live]");
    copyTplBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var card = btn.closest("[data-template-card]");
        var textNode = card ? card.querySelector("[data-template-text]") : null;
        var text = textNode ? (textNode.value !== undefined ? textNode.value : textNode.textContent) : (btn.getAttribute("data-copy-template") || "");
        text = String(text || "").trim();
        if (!text) return;

        var kind = btn.getAttribute("data-template-kind") || "general";
        trackGoatCounterEvent("copy-favor-template", "Plantilla copiada (" + kind + ")");

        var label = btn.querySelector("span") || btn;
        var origText = label.textContent;
        function markCopied() {
          label.textContent = "Missatge copiat ✓";
          if (tplLive) tplLive.textContent = "Missatge copiat al porta-retalls.";
          window.setTimeout(function () {
            label.textContent = origText;
          }, 2200);
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(text).then(markCopied).catch(function () {
            window.prompt("Copia aquest missatge:", text);
          });
        } else {
          window.prompt("Copia aquest missatge:", text);
        }
      });
    });
  }

  var dialog = document.querySelector("[data-community-dialog]");
  if (!dialog || typeof dialog.showModal !== "function") {
    return;
  }

  var scrollArea = dialog.querySelector("[data-community-scroll]");
  var accept = dialog.querySelector("[data-community-accept]");
  var join = dialog.querySelector("[data-community-join]");
  var joinLabel = dialog.querySelector("[data-community-join-label]");
  var tipEl = dialog.querySelector("[data-community-tip]");
  var close = dialog.querySelector("[data-community-close]");
  var status = dialog.querySelector("[data-community-status]");
  if (!scrollArea || !accept || !join || !close || !status) {
    return;
  }

  var defaultJoinURL = join.getAttribute("href");
  var defaultJoinLabel = joinLabel ? joinLabel.textContent : "Entra a la Comunitat de WhatsApp";
  var currentJoinURL = defaultJoinURL;
  var currentTarget = "comunitat";
  if (!defaultJoinURL) {
    return;
  }

  var STORAGE_KEY = "xarxa_normes_accepted_version";
  var normsVersion = dialog.getAttribute("data-norms-version") || "1.0";
  var initialStatus = "Marca la casella per acceptar les normes i entrar a WhatsApp.";
  var acceptedStatus = "Normes acceptades. Ja pots entrar a la Comunitat de WhatsApp.";
  var activeTrigger = null;

  function hasAcceptedCurrentNorms() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === normsVersion;
    } catch (err) {
      return false;
    }
  }

  function saveAcceptedNorms() {
    try {
      window.localStorage.setItem(STORAGE_KEY, normsVersion);
    } catch (err) {
      // Navegació privada o localStorage restringit: degradació segura
    }
  }

  function clearAcceptedNorms() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      // Ignorar si localStorage no està disponible
    }
  }

  function lockJoin() {
    join.removeAttribute("href");
    join.setAttribute("aria-disabled", "true");
    join.setAttribute("tabindex", "-1");
  }

  function unlockJoin() {
    join.setAttribute("href", currentJoinURL || defaultJoinURL);
    join.removeAttribute("aria-disabled");
    join.removeAttribute("tabindex");
  }

  function reset() {
    scrollArea.scrollTop = 0;
    accept.checked = false;
    accept.disabled = false;
    lockJoin();
    status.textContent = initialStatus;
  }

  function openDialog(trigger) {
    activeTrigger = trigger;
    var triggerHref = trigger && trigger.getAttribute ? trigger.getAttribute("href") : "";
    var triggerLabel = trigger && trigger.getAttribute ? trigger.getAttribute("data-community-label") : "";
    currentTarget = (trigger && trigger.getAttribute && trigger.getAttribute("data-community-target")) || "comunitat";
    currentJoinURL = triggerHref || defaultJoinURL;
    if (joinLabel) {
      joinLabel.textContent = triggerLabel || defaultJoinLabel;
    }
    if (tipEl) {
      tipEl.hidden = currentTarget === "algu-pot";
    }
    dialog.showModal();
    reset();
    accept.focus({ preventScroll: true });
  }

  reset();

  document.addEventListener("click", function (event) {
    var target = event.target;
    var trigger = target && target.closest ? target.closest("[data-community-link]") : null;
    if (!trigger) {
      return;
    }
    var commTarget = trigger.getAttribute("data-community-target") || "comunitat";
    var commSource = trigger.getAttribute("data-community-source") || window.location.pathname;
    if (commTarget === "algu-pot") {
      trackGoatCounterEvent("click-algu-pot", "Clic directe a Algú pot? (" + commSource + ")");
    } else {
      trackGoatCounterEvent(
        "click-whatsapp",
        "Clic Entra a WhatsApp (" + window.location.pathname + ")"
      );
    }
    if (hasAcceptedCurrentNorms()) {
      return;
    }
    event.preventDefault();
    openDialog(trigger);
  });

  document.addEventListener("auxclick", function (event) {
    var target = event.target;
    var trigger = target && target.closest ? target.closest("[data-community-link]") : null;
    if (!trigger) {
      return;
    }
    if (hasAcceptedCurrentNorms()) {
      return;
    }
    event.preventDefault();
  });

  accept.addEventListener("change", function () {
    if (accept.checked) {
      unlockJoin();
      saveAcceptedNorms();
      status.textContent = acceptedStatus;
    } else {
      lockJoin();
      clearAcceptedNorms();
      status.textContent = initialStatus;
    }
  });

  join.addEventListener("click", function () {
    if (accept.checked) {
      saveAcceptedNorms();
      trackGoatCounterEvent(
        "join-whatsapp-normes",
        "Acceptat normes i entra a WhatsApp"
      );
      window.setTimeout(function () {
        if (dialog.open) {
          dialog.close();
        }
      }, 150);
    }
  });

  close.addEventListener("click", function () {
    dialog.close();
  });

  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener("close", function () {
    reset();
    if (activeTrigger) {
      activeTrigger.focus();
      activeTrigger = null;
    }
  });
})();
