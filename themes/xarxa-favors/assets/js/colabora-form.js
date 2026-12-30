(function () {
  'use strict';

  var form = document.getElementById('colaboraForm');
  var formSection = document.getElementById('formulari-colabora');
  if (!form || !formSection) return;

  var nomEl = document.getElementById('colabNom');
  var contacteEl = document.getElementById('colabContacte');
  var tascaEl = document.getElementById('colabTasca');
  var dispEl = document.getElementById('colabDisponibilitat');
  var msgEl = document.getElementById('colabMissatge');
  var privEl = document.getElementById('colabPrivacitat');
  var websiteEl = document.getElementById('colabWebsite');
  var submitBtn = document.getElementById('colabSubmitBtn');
  var errorBox = document.getElementById('colaboraError');
  var successBox = document.getElementById('colaboraSuccess');

  var AUTO_PREFIX = "M'interessa ajudar en: ";

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (successBox) successBox.hidden = true;
  }

  function clearError() {
    if (!errorBox) return;
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  function selectTaskInDropdown(taskTitle) {
    if (!tascaEl) return;
    var matched = false;
    for (var i = 0; i < tascaEl.options.length; i++) {
      if (tascaEl.options[i].value === taskTitle) {
        tascaEl.selectedIndex = i;
        matched = true;
        break;
      }
    }
    if (!matched) {
      tascaEl.value = 'Altres / Proposta pròpia';
    }
  }

  function prepareMessage(taskTitle, customMsg) {
    if (!msgEl) return;
    var nextText = customMsg || (AUTO_PREFIX + taskTitle);
    var current = (msgEl.value || '').trim();
    if (!current || current.indexOf(AUTO_PREFIX) === 0 || current.indexOf("M'interessa ajudar en aquesta crida puntual:") === 0) {
      msgEl.value = nextText;
    }
  }

  // Botons «M'interessa» / «M'hi ofereixo»: scroll suau + selecció de tasca + missatge preparat
  document.querySelectorAll('[data-colabora-select]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var taskTitle = btn.getAttribute('data-colabora-select') || '';
      var customMsg = btn.getAttribute('data-colabora-custom-msg') || '';
      selectTaskInDropdown(taskTitle);
      prepareMessage(taskTitle, customMsg);
      clearError();
      if (successBox) successBox.hidden = true;

      formSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      formSection.classList.add('is-highlighted');
      window.setTimeout(function () {
        formSection.classList.remove('is-highlighted');
      }, 1200);

      if (nomEl) {
        window.setTimeout(function () {
          try {
            nomEl.focus({ preventScroll: true });
          } catch (err) {
            nomEl.focus();
          }
        }, 450);
      }
    });
  });

  function isValidContact(val) {
    var trimmed = String(val || '').trim();
    if (!trimmed) return false;
    var hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    var digits = trimmed.replace(/\D/g, '');
    var hasPhone = digits.length >= 9 && digits.length <= 15;
    return hasEmail || hasPhone;
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    clearError();
    if (successBox) successBox.hidden = true;

    var nom = (nomEl.value || '').trim();
    var contacte = (contacteEl.value || '').trim();
    var tasca = tascaEl ? tascaEl.value : '';
    var disponibilitat = (dispEl.value || '').trim();
    var missatge = (msgEl.value || '').trim();
    var website = websiteEl ? websiteEl.value : '';

    if (!nom) {
      showError('Si us plau, indica el teu nom.');
      nomEl.focus();
      return;
    }
    if (!isValidContact(contacte)) {
      showError('Indica un correu electrònic o un número de telèfon vàlid perquè et puguem respondre.');
      contacteEl.focus();
      return;
    }
    if (!privEl || !privEl.checked) {
      showError('Cal marcar la casella de privacitat abans d\'enviar el formulari.');
      if (privEl) privEl.focus();
      return;
    }

    var endpoint = (form.getAttribute('data-endpoint') || '').trim();
    if (!endpoint) {
      showError('El formulari encara no està connectat. Escriu-nos a xarxadefavors@gmail.com.');
      return;
    }

    var origLabel = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviant...';

    try {
      var res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          accio: 'colabora',
          nom: nom,
          contacte: contacte,
          tasca: tasca,
          disponibilitat: disponibilitat,
          missatge: missatge,
          website: website
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var json = await res.json();
      if (json && json.ok) {
        form.reset();
        if (successBox) {
          successBox.hidden = false;
          successBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        try {
          if (window.goatcounter && typeof window.goatcounter.count === 'function') {
            window.goatcounter.count({
              path: 'submit-colabora',
              title: 'Formulari Col·labora enviat (' + (tasca || 'altres') + ')',
              event: true
            });
          }
        } catch (gcErr) {}
      } else {
        showError((json && json.error) || "No s'ha pogut enviar el formulari. Torna-ho a provar.");
      }
    } catch (err) {
      showError('Hi ha hagut un error de connexió. Torna-ho a provar en uns segons o escriu-nos a xarxadefavors@gmail.com.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origLabel;
    }
  });
})();
