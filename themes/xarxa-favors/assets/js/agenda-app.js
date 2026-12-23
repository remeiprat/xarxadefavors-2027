(function () {
  'use strict';

  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw5h2k97WCKc3g7JNFbn1XiXoubmV5sdHPTKKNzzbYxXw7EPPftt1jGu13Sm0Ut4MfO/exec';

  let allActivities = [];
  let hasLoadedActivities = false;
  let activeTab = 'agenda'; // 'agenda' | 'mine'
  let isEditingIdentity = false;
  let selectedDate = null; // Format 'AAAA-MM-DD'
  const now = new Date();
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let toastTimer = null;

  // Utilitats de nom d'usuari (sense comptes ni contrasenyes)
  function getSavedName() {
    return (localStorage.getItem('xarxa_nom') || '').trim();
  }

  function normalizeName(str) {
    return String(str || '')
      .trim()
      .replace(/\s+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function findMySignupName(act, userName) {
    const target = normalizeName(userName);
    if (!target) return null;
    const apuntats = act.apuntats || [];
    return apuntats.find(function (nom) { return normalizeName(nom) === target; }) || null;
  }

  function getMyActivities() {
    const userName = getSavedName();
    if (!userName) return [];
    return allActivities.filter(function (a) { return Boolean(findMySignupName(a, userName)); });
  }

  // Utilitats de dates
  function toISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function normalizeISO(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    const cleaned = s.replace(/\s*\([^)]*\)\s*$/, '');
    const parsed = new Date(cleaned);
    if (!isNaN(parsed.getTime())) return toISO(parsed);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return '';
  }

  function formatTimePair(hh, mm) {
    const h = Number(hh);
    const m = Number(mm);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return '';
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function normalizeHora(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    if (/^[A-Za-z]{3}\s[A-Za-z]$/.test(s)) return '';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) return formatTimePair(dt.getHours(), dt.getMinutes());
    }
    const colonMatch = s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?(?!\d)/);
    if (colonMatch) return formatTimePair(colonMatch[1], colonMatch[2]);
    const altMatch = s.match(/\b(\d{1,2})\s*(?:[.,]|h)\s*(\d{2})(?!\d)/i);
    if (altMatch) return formatTimePair(altMatch[1], altMatch[2]);
    const hourOnly = s.match(/\b(\d{1,2})\s*h\b/i);
    if (hourOnly) return formatTimePair(hourOnly[1], 0);
    return '';
  }

  function extractEndHora(val) {
    const s = String(val || '').trim();
    if (!s || /^\d{4}-\d{2}-\d{2}T/.test(s) || /GMT[+-]\d{4}/i.test(s)) return '';
    const rangeMatch = s.match(/(?:-|–|—|\ba\b)\s*(\d{1,2})(?:[:.,h]\s*(\d{2}))?(?:\s*h)?(?!\d)/i);
    if (!rangeMatch) return '';
    return formatTimePair(rangeMatch[1], rangeMatch[2] || 0);
  }

  function parseHoraParts(hora) {
    const norm = normalizeHora(hora);
    if (!norm) return null;
    const parts = norm.split(':').map(Number);
    return { hh: parts[0], mm: parts[1] };
  }

  function sanitizeUrl(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^www\./i.test(s)) return 'https://' + s;
    return '';
  }

  function formatDisplayDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'Data pendent';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso || 'Data pendent';
    return d.toLocaleDateString('ca-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('agendaToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (!document.querySelector('.agenda-modal-backdrop.open')) {
      document.body.style.overflow = '';
    }
  }

  // Enllaços ràpids (Maps, Google Calendar, WhatsApp)
  function buildMapsUrl(act) {
    let place = String(act.adreca_maps || act.lloc || 'Terrassa').trim();
    if (place && !/terrassa/i.test(place)) place += ', Terrassa';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
  }

  function formatGCalDate(dt) {
    return dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0') + String(dt.getDate()).padStart(2, '0');
  }

  function formatGCalStamp(dt) {
    return formatGCalDate(dt) + 'T' + String(dt.getHours()).padStart(2, '0') + String(dt.getMinutes()).padStart(2, '0') + '00';
  }

  function buildGCalUrl(act) {
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(act.data || '') ? act.data : toISO(new Date());
    const parts = isoDate.split('-').map(Number);
    const y = parts[0], m = parts[1], d = parts[2];
    const startTime = parseHoraParts(act.hora);

    let datesParam = '';
    let ctzParam = '';
    if (startTime) {
      const startDt = new Date(y, m - 1, d, startTime.hh, startTime.mm);
      const endTime = parseHoraParts(act.hora_fi);
      let endDt = new Date(startDt.getTime() + 2 * 60 * 60 * 1000);
      if (endTime) {
        const candidateEnd = new Date(y, m - 1, d, endTime.hh, endTime.mm);
        if (candidateEnd.getTime() > startDt.getTime()) endDt = candidateEnd;
      }
      datesParam = formatGCalStamp(startDt) + '/' + formatGCalStamp(endDt);
      ctzParam = '&ctz=Europe/Madrid';
    } else {
      const startDay = new Date(y, m - 1, d);
      const nextDay = new Date(y, m - 1, d + 1);
      datesParam = formatGCalDate(startDay) + '/' + formatGCalDate(nextDay);
    }

    const safeLink = sanitizeUrl(act.enllac_font);
    const detailsText = [act.descripcio, safeLink ? 'Més info: ' + safeLink : ''].filter(Boolean).join('\n\n');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(act.titol || 'Activitat Xarxa de Favors') +
      '&dates=' + datesParam + ctzParam +
      '&location=' + encodeURIComponent(act.adreca_maps || act.lloc || 'Terrassa') +
      '&details=' + encodeURIComponent(detailsText);
  }

  function buildWhatsAppUrl(act) {
    const pageUrl = window.location.href.split('#')[0];
    const horaPart = act.hora
      ? (act.hora.startsWith('01:') ? ' a la ' : ' a les ') + act.hora + ' h'
      : '';
    const llocPart = act.lloc ? ', ' + act.lloc : '';
    const text = 'Ei! Vaig a "' + act.titol + '" (' + formatDisplayDate(act.data) + horaPart + llocPart + '). Qui s\'hi anima?\n' + pageUrl;
    return 'https://wa.me/?text=' + encodeURIComponent(text);
  }

  // Carregar activitats des d'Apps Script
  async function loadActivities() {
    const container = document.getElementById('activitiesContainer');
    try {
      const res = await fetch(APPS_SCRIPT_URL + '?t=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error carregant dades');

      const todayISO = toISO(new Date());
      allActivities = (data.activitats || [])
        .map(function (a) {
          return Object.assign({}, a, {
            data: normalizeISO(a.data),
            hora: normalizeHora(a.hora),
            hora_fi: extractEndHora(a.hora),
            enllac_font: sanitizeUrl(a.enllac_font),
            apuntats: Array.isArray(a.apuntats)
              ? a.apuntats.map(function (n) { return String(n || '').trim(); }).filter(Boolean)
              : []
          });
        })
        .filter(function (a) { return a.data && a.data >= todayISO; })
        .sort(function (a, b) {
          const dCmp = a.data.localeCompare(b.data);
          if (dCmp !== 0) return dCmp;
          const hCmp = (a.hora || '99:99').localeCompare(b.hora || '99:99');
          if (hCmp !== 0) return hCmp;
          return (a.titol || '').localeCompare(b.titol || '', 'ca');
        });

      renderCalendar();
      hasLoadedActivities = true;
      renderActivities();
      renderMyActivities();
    } catch (err) {
      renderCalendar();
      hasLoadedActivities = true;
      const errMsg = '<div class="empty-state">No s\'han pogut carregar les activitats ara mateix. Torna-ho a provar en uns segons.</div>';
      container.innerHTML = errMsg;
      document.getElementById('myActivitiesContainer').innerHTML = errMsg;
      renderMyIdentityBar();
      updateMyCountBadge();
    }
  }

  // Renderitzar calendari mensual
  function renderCalendar() {
    const monthNames = ['Gener', 'Febrer', 'Març', 'Abril', 'Maig', 'Juny', 'Juliol', 'Agost', 'Setembre', 'Octubre', 'Novembre', 'Desembre'];
    document.getElementById('calMonthLabel').textContent = monthNames[calMonth] + ' ' + calYear;

    const grid = document.getElementById('calGrid');
    grid.innerHTML = '';

    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayISO = toISO(new Date());

    for (let i = 0; i < startWeekday; i++) {
      const empty = document.createElement('div');
      empty.className = 'agenda-cal-day is-empty';
      grid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = calYear + '-' + String(calMonth + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const dayActs = allActivities.filter(function (a) { return a.data === iso; });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agenda-cal-day';
      if (iso === todayISO) btn.classList.add('is-today');
      if (iso === selectedDate) btn.classList.add('is-selected');

      let dotsHtml = '';
      if (dayActs.length > 0) {
        const maxDots = 4;
        const visibleDots = dayActs.slice(0, maxDots).map(function (a) {
          return '<span class="agenda-dot ' + (a.origen === 'Proposta Xarxa' ? 'agenda-dot--xarxa' : 'agenda-dot--agent') + '"></span>';
        }).join('');
        const extra = dayActs.length > maxDots ? '<span class="agenda-dot-more">+</span>' : '';
        dotsHtml = '<div class="agenda-dots" title="' + dayActs.length + ' activitat' + (dayActs.length > 1 ? 's' : '') + '">' + visibleDots + extra + '</div>';
      }
      btn.innerHTML = '<span>' + day + '</span>' + dotsHtml;
      btn.addEventListener('click', function () {
        selectedDate = (selectedDate === iso) ? null : iso;
        document.getElementById('clearDateBtn').style.display = selectedDate ? 'inline' : 'none';
        renderCalendar();
        renderActivities();
      });
      grid.appendChild(btn);
    }
  }

  function buildCardHtml(act, options) {
    const opts = options || {};
    const mode = opts.mode || 'agenda';
    const isXarxa = act.origen === 'Proposta Xarxa';
    const apuntats = act.apuntats || [];
    const userName = getSavedName();
    const myExactName = opts.myExactName || findMySignupName(act, userName);
    const myNorm = normalizeName(userName);

    const chipsHtml = apuntats.length
      ? apuntats.map(function (nom) {
          const isMe = Boolean(myNorm && normalizeName(nom) === myNorm);
          if (mode === 'mine') {
            return '<span class="agenda-chip ' + (isMe ? 'is-me' : '') + '">' + escapeHtml(nom) + (isMe ? ' (tu)' : '') + '</span>';
          }
          return '<span class="agenda-chip ' + (isMe ? 'is-me' : '') + '">' +
            escapeHtml(nom) +
            '<button type="button" data-action="leave" data-id="' + escapeHtml(act.id) + '" data-nom="' + escapeHtml(nom) + '" title="Desapuntar ' + escapeHtml(nom) + '">×</button>' +
            '</span>';
        }).join('')
      : '<span class="agenda-empty-attendees">Encara no hi ha ningú apuntat. Anima\'t a estrenar la llista!</span>';

    const headerActionHtml = mode === 'mine' && myExactName
      ? '<button type="button" class="agenda-btn-leave" data-action="leave" data-id="' + escapeHtml(act.id) + '" data-nom="' + escapeHtml(myExactName) + '">Desapuntar-me</button>'
      : '<button type="button" class="agenda-btn-join" data-action="join" data-id="' + escapeHtml(act.id) + '" data-titol="' + escapeHtml(act.titol) + '">M\'hi apunto</button>';

    return '<article class="card agenda-card ' + (isXarxa ? 'is-xarxa' : '') + '">' +
      '<div class="agenda-card-top">' +
        '<span class="agenda-date-badge">📅 ' + formatDisplayDate(act.data) + (act.hora ? ' · ' + escapeHtml(act.hora) + ' h' : '') + '</span>' +
        (isXarxa ? '<span class="agenda-xarxa-badge">⭐ Proposta de la Xarxa</span>' : '') +
      '</div>' +
      '<h3>' + escapeHtml(act.titol) + '</h3>' +
      '<div class="agenda-meta-place">📍 ' + escapeHtml(act.lloc) + '</div>' +
      (act.descripcio ? '<p class="agenda-desc">' + escapeHtml(act.descripcio) + '</p>' : '') +
      (act.enllac_font ? '<a class="agenda-source-link" href="' + escapeHtml(act.enllac_font) + '" target="_blank" rel="noopener noreferrer">Més informació ↗</a>' : '') +
      '<div class="agenda-attendees-box">' +
        '<div class="agenda-attendees-header">' +
          '<span class="agenda-attendees-count">Apuntades (' + apuntats.length + ')</span>' +
          headerActionHtml +
        '</div>' +
        '<div class="agenda-chips">' + chipsHtml + '</div>' +
      '</div>' +
      '<div class="agenda-card-actions">' +
        '<a class="agenda-action-btn" href="' + buildMapsUrl(act) + '" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">🗺️</span><span>Com arribar</span></a>' +
        '<a class="agenda-action-btn" href="' + buildGCalUrl(act) + '" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">🗓️</span><span>Calendari</span></a>' +
        '<a class="agenda-action-btn agenda-action-btn--wa" href="' + buildWhatsAppUrl(act) + '" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">💬</span><span>WhatsApp</span></a>' +
      '</div>' +
    '</article>';
  }

  function buildGroupedActivitiesHtml(list, cardBuilder) {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 7);
    const limitISO = toISO(limitDate);

    const thisWeek = list.filter(function (a) { return a.data <= limitISO; });
    const later = list.filter(function (a) { return a.data > limitISO; });

    let html = '';
    if (thisWeek.length > 0) {
      html += '<h2 class="agenda-section-title agenda-section-title--week">✨ Aquesta setmana (propers 7 dies)</h2>';
      html += thisWeek.map(cardBuilder).join('');
    }
    if (later.length > 0) {
      html += '<h2 class="agenda-section-title">Pròximament</h2>';
      html += later.map(cardBuilder).join('');
    }
    return html;
  }

  function setActiveTab(tab) {
    activeTab = tab;
    const isAgenda = tab === 'agenda';
    const tabAgenda = document.getElementById('tabAgenda');
    const tabMine = document.getElementById('tabMine');
    const agendaPanel = document.getElementById('agendaPanel');
    const myPanel = document.getElementById('myActivitiesPanel');

    tabAgenda.classList.toggle('is-active', isAgenda);
    tabAgenda.setAttribute('aria-selected', String(isAgenda));
    tabMine.classList.toggle('is-active', !isAgenda);
    tabMine.setAttribute('aria-selected', String(!isAgenda));

    agendaPanel.classList.toggle('is-active', isAgenda);
    myPanel.classList.toggle('is-active', !isAgenda);

    if (!isAgenda) renderMyActivities();
  }

  function updateMyCountBadge() {
    const badge = document.getElementById('myCountBadge');
    const userName = getSavedName();
    if (!userName || !hasLoadedActivities) {
      badge.classList.remove('visible');
      return;
    }
    badge.textContent = String(getMyActivities().length);
    badge.classList.add('visible');
  }

  function renderMyIdentityBar() {
    const bar = document.getElementById('myIdentityBar');
    const userName = getSavedName();

    if (userName && !isEditingIdentity) {
      bar.innerHTML =
        '<div class="agenda-identity-row">' +
          '<span class="agenda-identity-label">👤 Apuntat/da com a <strong>' + escapeHtml(userName) + '</strong></span>' +
          '<button type="button" class="agenda-btn-outline" id="changeNameBtn">Canviar nom</button>' +
        '</div>';
      document.getElementById('changeNameBtn').addEventListener('click', function () {
        isEditingIdentity = true;
        renderMyIdentityBar();
        const input = document.getElementById('identityInput');
        if (input) { input.focus(); input.select(); }
      });
      return;
    }

    bar.innerHTML =
      '<p class="agenda-identity-help">Escriu el nom amb què t\'apuntes a les activitats per consultar i gestionar les teves inscripcions:</p>' +
      '<form id="identityForm" class="agenda-identity-form" novalidate>' +
        '<input type="text" id="identityInput" value="' + escapeHtml(userName) + '" placeholder="Ex: Maria R." maxlength="40" aria-label="El teu nom" />' +
        '<div class="agenda-identity-actions">' +
          (userName ? '<button type="button" class="button button--ghost" id="cancelNameBtn">Cancel·lar</button>' : '') +
          '<button type="submit" class="button button--primary">Guardar</button>' +
        '</div>' +
      '</form>';

    document.getElementById('identityForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const input = document.getElementById('identityInput');
      const newName = input.value.trim();
      if (!newName) {
        showToast('Escriu el teu nom per veure les teves activitats.');
        input.focus();
        return;
      }
      localStorage.setItem('xarxa_nom', newName);
      isEditingIdentity = false;
      showToast('Mostrant les activitats de ' + newName);
      renderActivities();
      renderMyActivities();
    });

    const cancelBtn = document.getElementById('cancelNameBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        isEditingIdentity = false;
        renderMyIdentityBar();
      });
    }
  }

  function renderMyActivities() {
    renderMyIdentityBar();
    updateMyCountBadge();

    const container = document.getElementById('myActivitiesContainer');
    const userName = getSavedName();

    if (!hasLoadedActivities) {
      container.innerHTML = '<div class="empty-state">Carregant les teves activitats...</div>';
      return;
    }
    if (!userName) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<p style="margin-bottom: 1rem;">Introdueix el teu nom a dalt o apunta\'t a qualsevol activitat de l\'Agenda per veure-la aquí.</p>' +
          '<button type="button" class="button button--primary" data-action="go-agenda">Veure l\'Agenda</button>' +
        '</div>';
      return;
    }

    const myActs = getMyActivities();
    if (myActs.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<p style="margin-bottom: 1rem;">Encara no t\'has apuntat a cap activitat propera com a <strong>' + escapeHtml(userName) + '</strong>.</p>' +
          '<button type="button" class="button button--primary" data-action="go-agenda">Veure l\'Agenda</button>' +
        '</div>';
      return;
    }

    container.innerHTML = buildGroupedActivitiesHtml(myActs, function (act) {
      return buildCardHtml(act, { mode: 'mine', myExactName: findMySignupName(act, userName) });
    });
  }

  function renderActivities() {
    const container = document.getElementById('activitiesContainer');
    const filtered = selectedDate
      ? allActivities.filter(function (a) { return a.data === selectedDate; })
      : allActivities;

    if (filtered.length === 0) {
      container.innerHTML = '<div class="empty-state">' +
        (selectedDate
          ? 'No hi ha activitats programades per a aquest dia.'
          : 'Encara no hi ha activitats properes. Proposa la primera amb el botó «＋ Proposar activitat»!') +
        '</div>';
      return;
    }

    if (selectedDate) {
      container.innerHTML =
        '<h2 class="agenda-section-title">Activitats del ' + formatDisplayDate(selectedDate) + '</h2>' +
        filtered.map(function (act) { return buildCardHtml(act, { mode: 'agenda' }); }).join('');
      return;
    }

    container.innerHTML = buildGroupedActivitiesHtml(filtered, function (act) {
      return buildCardHtml(act, { mode: 'agenda' });
    });
  }

  async function postAction(payload) {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  function openJoinModal(id, titol) {
    document.getElementById('joinActivityId').value = id;
    document.getElementById('joinActivityTitle').textContent = titol;
    document.getElementById('joinName').value = localStorage.getItem('xarxa_nom') || '';
    openModal('joinModal');
    document.getElementById('joinName').focus();
  }

  async function desapuntar(idAct, nom, triggerBtn) {
    const isSelf = normalizeName(nom) === normalizeName(getSavedName());
    const confirmMsg = isSelf
      ? "Segur que et vols desapuntar d'aquesta activitat?"
      : 'Segur que vols desapuntar a "' + nom + '" d\'aquesta activitat?';
    if (!confirm(confirmMsg)) return;

    const isLeaveBtn = triggerBtn && triggerBtn.classList.contains('agenda-btn-leave');
    if (triggerBtn) triggerBtn.disabled = true;
    if (isLeaveBtn) triggerBtn.textContent = 'Desapuntant...';

    try {
      const res = await postAction({ accio: 'desapuntar', id_activitat: idAct, nom: nom });
      if (res.ok) {
        showToast(isSelf ? "T'has desapuntat de l'activitat" : 'S\'ha desapuntat a ' + nom);
        await loadActivities();
      } else {
        showToast(res.error || "No s'ha pogut desapuntar.");
        if (triggerBtn) triggerBtn.disabled = false;
        if (isLeaveBtn) triggerBtn.textContent = 'Desapuntar-me';
      }
    } catch (e) {
      showToast('Error de connexió.');
      if (triggerBtn) triggerBtn.disabled = false;
      if (isLeaveBtn) triggerBtn.textContent = 'Desapuntar-me';
    }
  }

  function handleActivitiesClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'join') openJoinModal(btn.dataset.id, btn.dataset.titol);
    else if (action === 'leave') desapuntar(btn.dataset.id, btn.dataset.nom, btn);
    else if (action === 'go-agenda') setActiveTab('agenda');
  }

  // Inicialització d'esdeveniments
  document.getElementById('tabAgenda').addEventListener('click', function () { setActiveTab('agenda'); });
  document.getElementById('tabMine').addEventListener('click', function () { setActiveTab('mine'); });
  document.getElementById('activitiesContainer').addEventListener('click', handleActivitiesClick);
  document.getElementById('myActivitiesContainer').addEventListener('click', handleActivitiesClick);

  document.getElementById('openProposalBtn').addEventListener('click', function () {
    document.getElementById('propData').min = toISO(new Date());
    openModal('proposalModal');
  });

  document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      closeModal(btn.getAttribute('data-close-modal'));
    });
  });

  document.getElementById('joinForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const nameInput = document.getElementById('joinName');
    const nom = nameInput.value.trim();
    if (!nom) {
      showToast("Si us plau, escriu el teu nom per apuntar-t'hi.");
      nameInput.focus();
      return;
    }

    const btn = document.getElementById('joinSubmitBtn');
    const idAct = document.getElementById('joinActivityId').value;
    const targetAct = allActivities.find(function (a) { return String(a.id) === String(idAct); });
    if (targetAct && findMySignupName(targetAct, nom)) {
      showToast(nom + ' ja consta apuntat/da a aquesta activitat.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Guardant...';
    try {
      const res = await postAction({ accio: 'apuntar', id_activitat: idAct, nom: nom });
      if (res.ok) {
        localStorage.setItem('xarxa_nom', nom);
        isEditingIdentity = false;
        closeModal('joinModal');
        showToast('Apuntat/da: ' + nom);
        await loadActivities();
      } else {
        showToast(res.error || "No s'ha pogut apuntar.");
      }
    } catch (err) {
      showToast('Error de connexió. Torna-ho a provar.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Apuntar-me';
    }
  });

  document.getElementById('proposalForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const titolEl = document.getElementById('propTitol');
    const dataEl = document.getElementById('propData');
    const llocEl = document.getElementById('propLloc');
    const linkEl = document.getElementById('propLink');
    const gratuitaEl = document.getElementById('propGratuita');

    const titol = titolEl.value.trim();
    const dataVal = dataEl.value;
    const lloc = llocEl.value.trim();
    const link = linkEl.value.trim();

    if (!titol) { showToast("Escriu el títol de l'activitat."); titolEl.focus(); return; }
    if (!dataVal) { showToast("Selecciona una data per a l'activitat."); dataEl.focus(); return; }
    if (dataVal < toISO(new Date())) { showToast("La data de l'activitat ha de ser d'avui o futura."); dataEl.focus(); return; }
    if (!lloc) { showToast('Indica el lloc o equipament.'); llocEl.focus(); return; }
    if (link && !/^https?:\/\/.+/i.test(link)) { showToast("L'enllaç ha de començar per https:// o http://"); linkEl.focus(); return; }
    if (!gratuitaEl.checked) { showToast("Cal marcar la casella confirmant que l'activitat és gratuïta."); gratuitaEl.focus(); return; }

    const btn = document.getElementById('propSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Enviant...';

    try {
      const res = await postAction({
        accio: 'proposar',
        titol: titol,
        data: dataVal,
        hora: document.getElementById('propHora').value,
        lloc: lloc,
        adreca_maps: document.getElementById('propAdreca').value.trim(),
        descripcio: document.getElementById('propDesc').value.trim(),
        enllac_font: link
      });
      if (res.ok) {
        document.getElementById('proposalForm').reset();
        closeModal('proposalModal');
        const activityBox = document.getElementById('proposalSuccessActivity');
        if (activityBox) {
          activityBox.textContent = titol;
          activityBox.style.display = titol ? 'block' : 'none';
        }
        openModal('proposalSuccessModal');
      } else {
        showToast(res.error || 'Error enviant la proposta.');
      }
    } catch (err) {
      showToast('Error de connexió. Torna-ho a provar.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Enviar proposta';
    }
  });

  document.getElementById('prevMonthBtn').addEventListener('click', function () {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendar();
  });
  document.getElementById('nextMonthBtn').addEventListener('click', function () {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  });
  document.getElementById('clearDateBtn').addEventListener('click', function () {
    selectedDate = null;
    document.getElementById('clearDateBtn').style.display = 'none';
    renderCalendar();
    renderActivities();
  });

  document.querySelectorAll('.agenda-modal-backdrop').forEach(function (bg) {
    bg.addEventListener('click', function (e) {
      if (e.target === bg && bg.dataset.closeOnlyX !== 'true') closeModal(bg.id);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.agenda-modal-backdrop.open').forEach(function (bg) {
        if (bg.dataset.closeOnlyX !== 'true') closeModal(bg.id);
      });
    }
  });

  renderCalendar();
  renderMyIdentityBar();
  loadActivities();
})();
