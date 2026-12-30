(function () {
  'use strict';

  var APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw5h2k97WCKc3g7JNFbn1XiXoubmV5sdHPTKKNzzbYxXw7EPPftt1jGu13Sm0Ut4MfO/exec';
  var grid = document.getElementById('homeUpcomingGrid');
  if (!grid) return;

  var dialog = document.getElementById('homeJoinDialog');
  var form = document.getElementById('homeJoinForm');
  var idInput = document.getElementById('homeJoinActivityId');
  var nameInput = document.getElementById('homeJoinName');
  var titleLabel = document.getElementById('homeJoinActivityTitle');
  var submitBtn = document.getElementById('homeJoinSubmit');
  var toastEl = document.getElementById('homeToast');
  var toastTimer = null;
  var currentItems = [];

  function toISO(dateObj) {
    var y = dateObj.getFullYear();
    var m = String(dateObj.getMonth() + 1).padStart(2, '0');
    var d = String(dateObj.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function normalizeISO(val) {
    var s = String(val || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    var cleaned = s.replace(/\s*\([^)]*\)\s*$/, '');
    var parsed = new Date(cleaned);
    if (!isNaN(parsed.getTime())) return toISO(parsed);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return '';
  }

  function normalizeHora(val) {
    var s = String(val || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
      var dt = new Date(s);
      if (!isNaN(dt.getTime())) {
        return String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
      }
    }
    var m = s.match(/\b(\d{1,2}):(\d{2})/);
    if (m) return String(Number(m[1])).padStart(2, '0') + ':' + m[2];
    return '';
  }

  function formatDisplayDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'Data pendent';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ca-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function formatShortDayMonth(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short' });
  }

  function formatCardDate(act) {
    var horaPart = act.hora ? ' · ' + act.hora + ' h' : '';
    if (act.data_fi && act.data_fi > act.data) {
      var todayISO = toISO(new Date());
      if (act.data <= todayISO) return 'Fins al ' + formatShortDayMonth(act.data_fi) + horaPart;
      return 'Del ' + formatShortDayMonth(act.data) + ' al ' + formatShortDayMonth(act.data_fi) + horaPart;
    }
    return formatDisplayDate(act.data) + horaPart;
  }

  function normalizeName(str) {
    return String(str || '')
      .trim()
      .replace(/\s+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('show');
    }, 3400);
  }

  function selectFeatured(activities) {
    var xarxa = activities.filter(function (a) { return a.origen === 'Proposta Xarxa'; });
    if (xarxa.length >= 3) return xarxa.slice(0, 3);

    // Si hi ha 1 o 2 propostes de la Xarxa, les mostrem primer i completem amb activitats de Terrassa que ja tinguin gent apuntada
    var chosen = xarxa.slice();
    var withPeople = activities.filter(function (a) {
      return a.origen !== 'Proposta Xarxa' && a.apuntats.length > 0;
    });
    for (var i = 0; i < withPeople.length && chosen.length < 3; i++) {
      chosen.push(withPeople[i]);
    }
    if (chosen.length === 0) {
      var singleDay = activities.filter(function (a) { return !(a.data_fi && a.data_fi > a.data); });
      return (singleDay.length > 0 ? singleDay : activities).slice(0, 3);
    }
    return chosen;
  }

  function renderCards(items) {
    currentItems = items;
    if (!items || items.length === 0) {
      grid.innerHTML =
        '<div class="empty-state upcoming-grid__full">' +
          '<p>Encara no hi ha trobades programades per als propers dies. Consulta l\'agenda o proposa\'n una!</p>' +
        '</div>';
      return;
    }

    grid.innerHTML = items.map(function (act) {
      var isXarxa = act.origen === 'Proposta Xarxa';
      var count = act.apuntats.length;
      var countText = count === 0
        ? 'Anima\'t a apuntar-t\'hi'
        : (count === 1 ? '1 persona apuntada' : count + ' persones apuntades');
      var badgeHtml = isXarxa
        ? '<span class="chip chip--xarxa">Quedem amb la Xarxa</span>'
        : '<span class="chip chip--sun">Agenda Terrassa</span>';

      return (
        '<article class="card upcoming-card' + (isXarxa ? ' upcoming-card--xarxa' : '') + '">' +
          '<div class="upcoming-card__top">' +
            badgeHtml +
            '<span class="upcoming-card__date">' + escapeHtml(formatCardDate(act)) + '</span>' +
          '</div>' +
          '<h3 class="upcoming-card__title">' + escapeHtml(act.titol) + '</h3>' +
          (act.lloc ? '<p class="upcoming-card__place">📍 ' + escapeHtml(act.lloc) + '</p>' : '') +
          '<div class="upcoming-card__footer">' +
            '<span class="upcoming-card__count">' + escapeHtml(countText) + '</span>' +
            '<button type="button" class="button button--secondary upcoming-card__join" data-home-join data-id="' + escapeHtml(act.id) + '" data-titol="' + escapeHtml(act.titol) + '">M\'hi apunto</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  async function loadUpcoming() {
    try {
      var res = await fetch(APPS_SCRIPT_URL + '?t=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error');

      var todayISO = toISO(new Date());
      var normalized = (data.activitats || [])
        .map(function (a) {
          var apuntats = Array.isArray(a.apuntats)
            ? a.apuntats.map(function (n) { return String(n || '').trim(); }).filter(Boolean)
            : [];
          var dIni = normalizeISO(a.data);
          var dFiRaw = normalizeISO(a.data_fi);
          var dFi = (dFiRaw && dIni && dFiRaw > dIni) ? dFiRaw : '';
          return Object.assign({}, a, {
            data: dIni,
            data_fi: dFi,
            hora: normalizeHora(a.hora),
            apuntats: apuntats
          });
        })
        .filter(function (a) { return a.data && (a.data_fi || a.data) >= todayISO; })
        .sort(function (a, b) {
          var dCmp = a.data.localeCompare(b.data);
          if (dCmp !== 0) return dCmp;
          return (a.hora || '99:99').localeCompare(b.hora || '99:99');
        });

      renderCards(selectFeatured(normalized));
    } catch (err) {
      grid.innerHTML =
        '<div class="empty-state upcoming-grid__full">' +
          '<p>Consulta totes les properes activitats gratuïtes directament a l\'agenda de la Xarxa.</p>' +
        '</div>';
    }
  }

  grid.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-home-join]') : null;
    if (!btn) return;
    if (!dialog || typeof dialog.showModal !== 'function') {
      window.location.href = '/agenda/';
      return;
    }
    idInput.value = btn.getAttribute('data-id') || '';
    titleLabel.textContent = btn.getAttribute('data-titol') || '';
    try {
      nameInput.value = window.localStorage.getItem('xarxa_nom') || '';
    } catch (err) {
      nameInput.value = '';
    }
    dialog.showModal();
    nameInput.focus();
  });

  if (dialog) {
    dialog.querySelectorAll('[data-home-join-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dialog.close();
      });
    });
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
  }

  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var nom = (nameInput.value || '').trim();
      var idAct = idInput.value;
      if (!nom) {
        showToast("Escriu el teu nom per apuntar-t'hi.");
        nameInput.focus();
        return;
      }

      var target = currentItems.find(function (a) { return String(a.id) === String(idAct); });
      if (target && target.apuntats.some(function (n) { return normalizeName(n) === normalizeName(nom); })) {
        showToast(nom + ' ja consta apuntat/da a aquesta activitat.');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Guardant...';
      try {
        var res = await fetch(APPS_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ accio: 'apuntar', id_activitat: idAct, nom: nom })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var json = await res.json();
        if (json.ok) {
          try { window.localStorage.setItem('xarxa_nom', nom); } catch (err) {}
          dialog.close();
          showToast('Apuntat/da: ' + nom);
          await loadUpcoming();
        } else {
          showToast(json.error || "No s'ha pogut apuntar.");
        }
      } catch (err) {
        showToast('Error de connexió. Torna-ho a provar.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Apuntar-me';
      }
    });
  }

  loadUpcoming();
})();
