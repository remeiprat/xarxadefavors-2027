(function () {
  'use strict';

  const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw5h2k97WCKc3g7JNFbn1XiXoubmV5sdHPTKKNzzbYxXw7EPPftt1jGu13Sm0Ut4MfO/exec';

  let allActivities = [];
  let hasLoadedActivities = false;
  let selectedDate = null; // Format 'AAAA-MM-DD'
  const now = new Date();
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let toastTimer = null;

  // Estat dels filtres i cercador (per defecte: propostes de la Xarxa destacades)
  const filters = {
    search: '',
    showXarxa: true,
    showCity: false,
    hasAttendees: false,
    mine: false,
    themes: new Set() // 'xerrades' | 'caminades' | 'musica' | 'exposicions' | 'tallers'
  };

  // Patrons de classificació temàtica automàtica (sense accents, en minúscules)
  const THEME_PATTERNS = {
    xerrades: /\b(xerrad\w*|conferenci\w*|col.?loqui\w*|presentacio\w*|club de lectura|tertuli\w*|debat\w*|taula rodona|ponenci\w*|recital\w*|poetic\w*|poesia|llibre\w*|literari\w*|dialeg\w*|conversa\w*|cineforum|forum)\b/,
    caminades: /\b(caminad\w*|caminar|passejad\w*|ruta|rutes|excursio\w*|senderism\w*|muntanya|bici\w*|biciclet\w*|correr|running|marxa\b|sortida a peu|cames i rodes|nordic walking)\b/,
    musica: /\b(concert\w*|music\w*|coral\w*|cantem|cantada\w*|nadala|nadales|carillo\w*|audicio\w*|sardan\w*|cobla|jazz|orquestr\w*|banda|cor\b|cantautor\w*|canco\w*|guitarra|piano|simfonic\w*|opera|flamenc\w*|jam session)\b/,
    exposicions: /\b(exposicio\w*|mostra\w*|visita\w*|galeria|fotografic\w*|pintura|escultura|espai expositiu|videomapping|projeccio\w*|cinema|pel.?licula|teatre|espectacle\w*|arts visuals|instal.?lacio|patrimoni|museu\b.*(visita|porta|oberta|exposicio))\b/,
    tallers: /\b(taller\w*|joc|jocs|cartes|escacs|domino|taula\b.*joc|brodat\w*|tatris|manualitat\w*|creatiu\w*|iniciacio|curs\b|gimkana|bingo|cuina|ceramica|cosir|teixir|ludic\w*|scrabble|trivial)\b/
  };

  const EXPLICIT_CATEGORY_MAP = [
    { key: 'xerrades', rx: /xerrad|conferen|lectura|col.?loqui/ },
    { key: 'caminades', rx: /caminad|passejad|ruta|bici|sender/ },
    { key: 'musica', rx: /music|concert|coral/ },
    { key: 'exposicions', rx: /exposic|visita|museu|cinema|teatre/ },
    { key: 'tallers', rx: /taller|joc/ }
  ];

  function normalizeText(str) {
    return String(str || '')
      .trim()
      .replace(/\s+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function detectThemes(act) {
    const found = new Set();

    // 1) Respectar categoria explícita si el Google Sheet en té una
    const explicit = normalizeText(act.categoria || act.tematica || '');
    if (explicit) {
      EXPLICIT_CATEGORY_MAP.forEach(function (entry) {
        if (entry.rx.test(explicit)) found.add(entry.key);
      });
    }

    // 2) Classificació automàtica sobre títol i descripció (no sobre adreça/lloc per evitar falsos positius)
    const haystack = normalizeText((act.titol || '') + ' ' + (act.descripcio || ''));
    Object.keys(THEME_PATTERNS).forEach(function (key) {
      if (THEME_PATTERNS[key].test(haystack)) {
        found.add(key);
      }
    });

    return found;
  }

  // Utilitats de nom d'usuari (sense comptes ni contrasenyes)
  function getSavedName() {
    return (localStorage.getItem('xarxa_nom') || '').trim();
  }

  function normalizeName(str) {
    return normalizeText(str);
  }

  function findMySignupName(act, userName) {
    const target = normalizeName(userName);
    if (!target) return null;
    const apuntats = act.apuntats || [];
    return apuntats.find(function (nom) { return normalizeName(nom) === target; }) || null;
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

  function parseWhatsappInfo(rawPhone, titol) {
    const cleaned = String(rawPhone || '').trim();
    if (!cleaned) return null;
    let digits = '';
    const mUrl = cleaned.match(/^https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{9,15})/i);
    if (mUrl) {
      digits = mUrl[1];
    } else {
      const hasPlus = cleaned.startsWith('+');
      digits = cleaned.replace(/\D/g, '');
      if (!digits) return null;
      if (!hasPlus && digits.startsWith('00')) {
        digits = digits.slice(2);
      } else if (!hasPlus && digits.length === 9) {
        digits = '34' + digits;
      }
    }
    if (digits.length < 9 || digits.length > 15) return null;
    const display = (digits.length === 11 && digits.startsWith('34'))
      ? digits.slice(2, 5) + ' ' + digits.slice(5, 8) + ' ' + digits.slice(8, 11)
      : '+' + digits;
    const msg = titol
      ? "Hola! T'escric des de la Xarxa de Favors en relació amb la proposta d'activitat «" + titol + "»."
      : "Hola! T'escric des de la Xarxa de Favors.";
    return {
      digits: digits,
      display: display,
      url: 'https://wa.me/' + digits + '?text=' + encodeURIComponent(msg)
    };
  }

  function formatDisplayDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'Data pendent';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso || 'Data pendent';
    return d.toLocaleDateString('ca-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function formatShortDayMonth(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso || '';
    return d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short' });
  }

  function isMultiDay(act) {
    return Boolean(act && act.data_fi && act.data && act.data_fi > act.data);
  }

  function formatActivityDateLabel(act) {
    const horaPart = act.hora ? ' · ' + act.hora + ' h' : '';
    if (!isMultiDay(act)) {
      return formatDisplayDate(act.data) + horaPart;
    }
    const todayISO = toISO(new Date());
    if (act.data <= todayISO) {
      return 'En curs fins al ' + formatShortDayMonth(act.data_fi) + horaPart;
    }
    return 'Del ' + formatShortDayMonth(act.data) + ' al ' + formatShortDayMonth(act.data_fi) + horaPart;
  }

  function daysBetweenISO(isoA, isoB) {
    const a = new Date(isoA + 'T00:00:00');
    const b = new Date(isoB + 'T00:00:00');
    return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
  }

  function groupMultiDayActivities(list) {
    const byKey = {};
    const keyOrder = [];
    list.forEach(function (act) {
      const k = normalizeText(act.titol) + '|' + normalizeText(act.lloc) + '|' + normalizeText(act.origen);
      if (!byKey[k]) {
        byKey[k] = [];
        keyOrder.push(k);
      }
      byKey[k].push(act);
    });

    const merged = [];
    keyOrder.forEach(function (k) {
      const items = byKey[k].slice().sort(function (a, b) { return a.data.localeCompare(b.data); });
      const clusters = [];
      items.forEach(function (it) {
        if (clusters.length === 0) {
          clusters.push([it]);
          return;
        }
        const cur = clusters[clusters.length - 1];
        const prev = cur[cur.length - 1];
        const prevEnd = prev.data_fi || prev.data;
        const gap = daysBetweenISO(prevEnd, it.data);
        const isOpenRun = !it.hora || /exposici|pessebre|mostra/i.test(it.titol || '');
        if (gap <= 5 || (isOpenRun && gap <= 14)) {
          cur.push(it);
        } else {
          clusters.push([it]);
        }
      });

      clusters.forEach(function (cl) {
        if (cl.length === 1) {
          merged.push(cl[0]);
          return;
        }
        const rep = cl.find(function (x) { return x.apuntats && x.apuntats.length > 0; }) || cl[0];
        let minD = cl[0].data;
        let maxD = cl[0].data_fi || cl[0].data;
        let bestDesc = rep.descripcio || '';
        let bestHora = rep.hora || '';
        const seen = {};
        const apuntats = [];
        cl.forEach(function (x) {
          if (x.data < minD) minD = x.data;
          const xEnd = x.data_fi || x.data;
          if (xEnd > maxD) maxD = xEnd;
          if ((x.descripcio || '').length > bestDesc.length) bestDesc = x.descripcio;
          if (!bestHora && x.hora) bestHora = x.hora;
          (x.apuntats || []).forEach(function (nom) {
            const nk = normalizeName(nom);
            if (nk && !seen[nk]) {
              seen[nk] = true;
              apuntats.push(nom);
            }
          });
        });
        merged.push(Object.assign({}, rep, {
          data: minD,
          data_fi: maxD > minD ? maxD : '',
          hora: bestHora,
          descripcio: bestDesc,
          apuntats: apuntats
        }));
      });
    });

    return merged;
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
      let endIso = isMultiDay(act) ? act.data_fi : isoDate;
      const eParts = endIso.split('-').map(Number);
      const nextDay = new Date(eParts[0], eParts[1] - 1, eParts[2] + 1);
      datesParam = formatGCalDate(startDay) + '/' + formatGCalDate(nextDay);
    }

    const safeLink = sanitizeUrl(act.enllac_font);
    const detailsText = [act.descripcio, safeLink ? 'Més info: ' + safeLink : ''].filter(Boolean).join('\n\n');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(act.titol || 'Activitat Xarxa de Favors') +
      '&dates=' + datesParam + ctzParam +
      '&location=' + encodeURIComponent(act.adreca_maps || act.lloc || 'Terrassa') +
      '&details=' + encodeURIComponent(detailsText);
  }

  const WHATSAPP_GROUPS = {
    "Sortides culturals i d'oci": 'https://chat.whatsapp.com/Gx53eReESydBFkT8IdAiJ1',
    'Quedem?': 'https://chat.whatsapp.com/Hyzwt9VMKILKqZYkbXpbqH',
    'Jocs de taula': 'https://chat.whatsapp.com/CnC1dFWyQE7DhlPc9ZdK9h',
    'Caminem': 'https://chat.whatsapp.com/GjXmrvNN67yEIWZsLTcS3V',
    'Cames i rodes': 'https://chat.whatsapp.com/GPVHYwM5dpFKxc9JiJ8uUq',
    'Xat de la Xarxa': 'https://chat.whatsapp.com/JaWdZpZP2gc3840uzsmMaj'
  };

  function normalizeGroupName(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const norm = normalizeText(s);
    const keys = Object.keys(WHATSAPP_GROUPS);
    for (let i = 0; i < keys.length; i++) {
      if (normalizeText(keys[i]) === norm) return keys[i];
    }
    if (norm.indexOf('cultural') !== -1 || norm.indexOf('oci') !== -1) return "Sortides culturals i d'oci";
    if (norm.indexOf('quedem') !== -1) return 'Quedem?';
    if (norm.indexOf('joc') !== -1) return 'Jocs de taula';
    if (norm.indexOf('cames') !== -1 || norm.indexOf('rodes') !== -1) return 'Cames i rodes';
    if (norm.indexOf('camin') !== -1) return 'Caminem';
    if (norm.indexOf('xat') !== -1) return 'Xat de la Xarxa';
    return '';
  }

  function detectWhatsAppGroup(act) {
    const titleNorm = normalizeText(act && act.titol ? act.titol : '');
    const fullNorm = normalizeText([act && act.titol, act && act.descripcio, act && act.lloc].filter(Boolean).join(' '));
    if (/\b(jocs de taula|joc de taula|escacs|domino|cartes|scrabble|trivial|catan|carcassonne)\b/.test(fullNorm) && !/\b(exposicio|runneada|cursa|museu)\b/.test(titleNorm)) {
      return 'Jocs de taula';
    }
    if (/\b(correr|running|runneada|cursa|bici|bicicleta|ciclisme|cames i rodes|pedalar|pedalada)\b/.test(fullNorm)) {
      return 'Cames i rodes';
    }
    if (/\b(caminat\w*|caminad\w*|caminar|passejad\w*|senderism\w*|excursio\w*|bany de bosc|muntanya|ruta a peu|sortida a peu|nordic walking)\b/.test(fullNorm)) {
      return 'Caminem';
    }
    if (/\b(petar la xerrada|churros|xurros|cafe\b|vermut|dinar|sopar|esmorzar|berenar|brindis)\b/.test(titleNorm) && !/\b(poesia|lectura|omnium|exposicio|concert)\b/.test(titleNorm)) {
      return 'Quedem?';
    }
    if (/\b(exposicio|mostra|museu|concert|coral|carillo|audicio|sardan|gala lirica|documental|cinema|audiovisual|teatre|xerrada|conferencia|club de lectura|recital|poesia|pessebre|videomapping|ball folk|portes obertes|cavalcada|adoracio|festa de cap d|trobada tecnologica|presentacio)\b/.test(fullNorm)) {
      return "Sortides culturals i d'oci";
    }
    if (act && act.origen === 'Proposta Xarxa') return 'Quedem?';
    return "Sortides culturals i d'oci";
  }

  function resolveWhatsAppGroup(act) {
    const name = normalizeGroupName(act && act.grup_whatsapp) || detectWhatsAppGroup(act);
    const explicitUrl = sanitizeUrl(act && act.grup_whatsapp_url);
    const url = explicitUrl || WHATSAPP_GROUPS[name] || WHATSAPP_GROUPS["Sortides culturals i d'oci"];
    return { name: name, url: url };
  }

  // Filtratge combinat (origen + participació + temàtiques + cerca + data)
  function countActiveFilterChips() {
    let count = 0;
    if (filters.hasAttendees) count++;
    if (filters.mine) count++;
    count += filters.themes.size;
    return count;
  }

  function hasAnyFilterOrSearch() {
    return countActiveFilterChips() > 0 || Boolean(filters.search.trim()) || Boolean(selectedDate) || !filters.showXarxa || filters.showCity;
  }

  function getFilteredActivities(options) {
    const opts = options || {};
    const q = normalizeText(filters.search);
    const userName = getSavedName();

    return allActivities.filter(function (act) {
      if (!opts.ignoreDate && selectedDate) {
        if (isMultiDay(act)) {
          if (selectedDate < act.data || selectedDate > act.data_fi) return false;
        } else if (act.data !== selectedDate) {
          return false;
        }
      }

      if (!opts.ignoreOrigin) {
        const isXarxa = act.origen === 'Proposta Xarxa';
        if (isXarxa && !filters.showXarxa) return false;
        if (!isXarxa && !filters.showCity) return false;
      }

      if (filters.hasAttendees && (!act.apuntats || act.apuntats.length === 0)) {
        return false;
      }

      if (filters.mine) {
        if (!userName || !findMySignupName(act, userName)) return false;
      }

      if (filters.themes.size > 0) {
        let matchTheme = false;
        filters.themes.forEach(function (t) {
          if (act._themes && act._themes.has(t)) matchTheme = true;
        });
        if (!matchTheme) return false;
      }

      if (q) {
        const words = q.split(' ').filter(Boolean);
        const searchBlob = act._searchBlob || '';
        for (let i = 0; i < words.length; i++) {
          if (searchBlob.indexOf(words[i]) === -1) return false;
        }
      }

      return true;
    });
  }

  function updateFilterUI() {
    const chipCount = countActiveFilterChips();
    const badge = document.getElementById('activeFiltersBadge');
    const toggleBtn = document.getElementById('toggleFiltersBtn');
    const clearAllBtn = document.getElementById('clearAllFiltersBtn');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const countEl = document.getElementById('agendaResultsCount');
    const xarxaCountEl = document.getElementById('xarxaCountPill');
    const cityCountEl = document.getElementById('cityCountPill');

    if (badge) {
      badge.textContent = String(chipCount);
      badge.hidden = chipCount === 0;
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle('has-active', chipCount > 0);
    }
    if (clearSearchBtn) {
      clearSearchBtn.hidden = !filters.search;
    }
    if (clearAllBtn) {
      clearAllBtn.hidden = !hasAnyFilterOrSearch();
    }

    document.querySelectorAll('[data-filter-origin]').forEach(function (btn) {
      const originVal = btn.getAttribute('data-filter-origin');
      const active = originVal === 'Proposta Xarxa' ? filters.showXarxa : filters.showCity;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-filter-participation]').forEach(function (btn) {
      const key = btn.getAttribute('data-filter-participation');
      const active = Boolean(filters[key]);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-filter-theme]').forEach(function (btn) {
      const key = btn.getAttribute('data-filter-theme');
      const active = filters.themes.has(key);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (hasLoadedActivities) {
      const xarxaTotal = allActivities.filter(function (a) { return a.origen === 'Proposta Xarxa'; }).length;
      const cityTotal = allActivities.length - xarxaTotal;
      if (xarxaCountEl) xarxaCountEl.textContent = String(xarxaTotal);
      if (cityCountEl) cityCountEl.textContent = String(cityTotal);

      if (countEl) {
        const shown = getFilteredActivities().length;
        if (filters.showXarxa && !filters.showCity && !filters.search.trim() && !selectedDate && chipCount === 0) {
          countEl.textContent = shown === 1
            ? '1 trobada de la Xarxa'
            : shown + ' trobades de la Xarxa';
        } else {
          countEl.textContent = shown === 1
            ? '1 activitat mostrada'
            : shown + ' activitats mostrades';
        }
      }
    }
  }

  function clearAllFilters() {
    filters.search = '';
    filters.showXarxa = true;
    filters.showCity = false;
    filters.hasAttendees = false;
    filters.mine = false;
    filters.themes.clear();
    selectedDate = null;

    const searchInput = document.getElementById('agendaSearchInput');
    if (searchInput) searchInput.value = '';
    const clearDateBtn = document.getElementById('clearDateBtn');
    if (clearDateBtn) clearDateBtn.style.display = 'none';

    applyFiltersAndRender();
  }

  function applyFiltersAndRender() {
    updateFilterUI();
    renderCalendar();
    renderActivities();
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
      const normalizedList = (data.activitats || [])
        .map(function (a) {
          const apuntats = Array.isArray(a.apuntats)
            ? a.apuntats.map(function (n) { return String(n || '').trim(); }).filter(Boolean)
            : [];
          const dIni = normalizeISO(a.data);
          const dFiRaw = normalizeISO(a.data_fi);
          const dFi = (dFiRaw && dIni && dFiRaw > dIni) ? dFiRaw : '';
          return Object.assign({}, a, {
            data: dIni,
            data_fi: dFi,
            hora: normalizeHora(a.hora),
            hora_fi: extractEndHora(a.hora),
            enllac_font: sanitizeUrl(a.enllac_font),
            apuntats: apuntats
          });
        })
        .filter(function (a) { return a.data && (a.data_fi || a.data) >= todayISO; });

      allActivities = groupMultiDayActivities(normalizedList)
        .map(function (normalized) {
          normalized._themes = detectThemes(normalized);
          normalized._searchBlob = normalizeText([
            normalized.titol,
            normalized.descripcio,
            normalized.lloc,
            normalized.adreca_maps,
            normalized.origen === 'Proposta Xarxa' ? 'proposta xarxa' : 'agenda terrassa',
            resolveWhatsAppGroup(normalized).name,
            (normalized.apuntats || []).join(' ')
          ].join(' '));
          return normalized;
        })
        .sort(function (a, b) {
          const dCmp = a.data.localeCompare(b.data);
          if (dCmp !== 0) return dCmp;
          const hCmp = (a.hora || '99:99').localeCompare(b.hora || '99:99');
          if (hCmp !== 0) return hCmp;
          return (a.titol || '').localeCompare(b.titol || '', 'ca');
        });

      hasLoadedActivities = true;
      applyFiltersAndRender();
    } catch (err) {
      hasLoadedActivities = true;
      updateFilterUI();
      renderCalendar();
      container.innerHTML = '<div class="empty-state">No s\'han pogut carregar les activitats ara mateix. Torna-ho a provar en uns segons.</div>';
    }
  }

  // Renderitzar calendari mensual (sincronitzat amb els filtres actius)
  function renderCalendar() {
    const monthNames = ['Gener', 'Febrer', 'Març', 'Abril', 'Maig', 'Juny', 'Juliol', 'Agost', 'Setembre', 'Octubre', 'Novembre', 'Desembre'];
    document.getElementById('calMonthLabel').textContent = monthNames[calMonth] + ' ' + calYear;

    const grid = document.getElementById('calGrid');
    grid.innerHTML = '';

    const filteredForCal = getFilteredActivities({ ignoreDate: true });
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
      // Els puntets del calendari només marquen actes de dia concret (evita omplir tots els dies amb exposicions)
      const dayActs = filteredForCal.filter(function (a) { return !isMultiDay(a) && a.data === iso; });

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
        applyFiltersAndRender();
      });
      grid.appendChild(btn);
    }
  }

  function buildCardHtml(act) {
    const isXarxa = act.origen === 'Proposta Xarxa';
    const apuntats = act.apuntats || [];
    const myNorm = normalizeName(getSavedName());

    const chipsHtml = apuntats.length
      ? apuntats.map(function (nom) {
          const isMe = Boolean(myNorm && normalizeName(nom) === myNorm);
          return '<span class="agenda-chip ' + (isMe ? 'is-me' : '') + '">' +
            escapeHtml(nom) +
            '<button type="button" data-action="leave" data-id="' + escapeHtml(act.id) + '" data-nom="' + escapeHtml(nom) + '" title="Desapuntar ' + escapeHtml(nom) + '">×</button>' +
            '</span>';
        }).join('')
      : '<span class="agenda-empty-attendees">Encara no hi ha ningú apuntat. Anima\'t a estrenar la llista!</span>';

    const headerActionHtml = '<button type="button" class="agenda-btn-join" data-action="join" data-id="' + escapeHtml(act.id) + '" data-titol="' + escapeHtml(act.titol) + '">M\'hi apunto</button>';

    return '<article class="card agenda-card ' + (isXarxa ? 'is-xarxa' : '') + '">' +
      '<div class="agenda-card-top">' +
        '<span class="agenda-date-badge">📅 ' + escapeHtml(formatActivityDateLabel(act)) + '</span>' +
        (isXarxa
          ? '<span class="agenda-xarxa-badge">🤝 Quedem amb la Xarxa</span>'
          : '<span class="agenda-city-badge">Activitat gratuïta a la ciutat</span>') +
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
        (function () { const g = resolveWhatsAppGroup(act); return '<a class="agenda-action-btn agenda-action-btn--wa" href="' + escapeHtml(g.url) + '" target="_blank" rel="noopener noreferrer" data-community-link data-community-target="grup-agenda" data-community-label="Entra al grup «' + escapeHtml(g.name) + '»" title="Obre el grup de WhatsApp: ' + escapeHtml(g.name) + '" aria-label="WhatsApp: grup ' + escapeHtml(g.name) + '"><span aria-hidden="true">💬</span><span class="agenda-wa-btn-text"><span>WhatsApp</span><small class="agenda-wa-btn-group">' + escapeHtml(g.name) + '</small></span></a>'; })() +
      '</div>' +
    '</article>';
  }

  function buildGroupedActivitiesHtml(list, cardBuilder) {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 7);
    const limitISO = toISO(limitDate);

    const singleDay = list.filter(function (a) { return !isMultiDay(a); });
    const multiDay = list.filter(function (a) { return isMultiDay(a); })
      .sort(function (a, b) {
        const endCmp = (a.data_fi || a.data).localeCompare(b.data_fi || b.data);
        if (endCmp !== 0) return endCmp;
        return (a.titol || '').localeCompare(b.titol || '', 'ca');
      });

    const thisWeek = singleDay.filter(function (a) { return a.data <= limitISO; });
    const later = singleDay.filter(function (a) { return a.data > limitISO; });

    let html = '';
    if (thisWeek.length > 0) {
      html += '<h2 class="agenda-section-title agenda-section-title--week">✨ Aquesta setmana (propers 7 dies)</h2>';
      html += thisWeek.map(cardBuilder).join('');
    }
    if (later.length > 0) {
      html += '<h2 class="agenda-section-title">Pròximament</h2>';
      html += later.map(cardBuilder).join('');
    }
    if (multiDay.length > 0) {
      html += '<h2 class="agenda-section-title agenda-section-title--multiday">🗓️ En curs / diversos dies (' + multiDay.length + ')</h2>';
      html += multiDay.map(cardBuilder).join('');
    }
    return html;
  }

  function renderActivities() {
    const container = document.getElementById('activitiesContainer');
    const filtered = getFilteredActivities();
    const hiddenCityCount = !filters.showCity
      ? getFilteredActivities({ ignoreOrigin: true }).filter(function (a) { return a.origen !== 'Proposta Xarxa'; }).length
      : 0;

    if (filtered.length === 0) {
      let extraCityBtn = '';
      if (hiddenCityCount > 0) {
        extraCityBtn = ' <button type="button" class="button button--ghost" data-action="enable-city">Mostrar altres activitats gratuïtes a la ciutat (' + hiddenCityCount + ')</button>';
      }
      if (hasAnyFilterOrSearch()) {
        container.innerHTML =
          '<div class="empty-state">' +
            '<p style="margin-bottom: 1rem;">No s\'ha trobat cap activitat amb aquests filtres' +
              (selectedDate ? ' el ' + formatDisplayDate(selectedDate) : '') + '.</p>' +
            '<div class="agenda-empty-actions">' +
              '<button type="button" class="button button--primary" data-action="clear-filters">Netejar filtres</button>' +
              extraCityBtn +
            '</div>' +
          '</div>';
      } else {
        container.innerHTML =
          '<div class="empty-state">' +
            '<p style="margin-bottom: 1rem;">Ara mateix no hi ha cap trobada de la Xarxa programada. Anima\'t a proposar-ne una o explora les activitats gratuïtes de Terrassa!</p>' +
            '<div class="agenda-empty-actions">' +
              extraCityBtn +
            '</div>' +
          '</div>';
      }
      return;
    }

    const xarxaList = filtered.filter(function (a) { return a.origen === 'Proposta Xarxa'; });
    const cityList = filtered.filter(function (a) { return a.origen !== 'Proposta Xarxa'; });

    let html = '';
    if (selectedDate) {
      const combined = xarxaList.concat(cityList);
      const daySingle = combined.filter(function (a) { return !isMultiDay(a); });
      const dayMulti = combined.filter(function (a) { return isMultiDay(a); });
      html += '<h2 class="agenda-section-title">Activitats del ' + formatDisplayDate(selectedDate) + '</h2>';
      if (daySingle.length > 0) {
        html += daySingle.map(buildCardHtml).join('');
      }
      if (dayMulti.length > 0) {
        html += '<h2 class="agenda-section-title agenda-section-title--multiday">🗓️ També en curs aquest dia (' + dayMulti.length + ')</h2>';
        html += dayMulti.map(buildCardHtml).join('');
      }
    } else if (xarxaList.length > 0 && cityList.length > 0) {
      html += '<h2 class="agenda-section-title agenda-section-title--xarxa">🤝 Quedem amb la Xarxa (' + xarxaList.length + ')</h2>';
      html += xarxaList.map(buildCardHtml).join('');
      html += '<h2 class="agenda-section-title agenda-section-title--city">Altres activitats gratuïtes a la ciutat (' + cityList.length + ')</h2>';
      html += buildGroupedActivitiesHtml(cityList, buildCardHtml);
    } else if (xarxaList.length > 0) {
      html += '<h2 class="agenda-section-title agenda-section-title--xarxa">🤝 Quedem amb la Xarxa</h2>';
      html += xarxaList.map(buildCardHtml).join('');
    } else {
      html += buildGroupedActivitiesHtml(cityList, buildCardHtml);
    }

    if (hiddenCityCount > 0) {
      html +=
        '<div class="card agenda-city-teaser">' +
          '<div>' +
            '<strong>També hi ha ' + hiddenCityCount + (hiddenCityCount === 1 ? ' altra activitat gratuïta' : ' altres activitats gratuïtes') + ' a Terrassa</strong>' +
            '<p>Exposicions, concerts, xerrades i propostes culturals de la ciutat on també us podeu apuntar per anar-hi plegats.</p>' +
          '</div>' +
          '<button type="button" class="button button--ghost" data-action="enable-city">Veure activitats de la ciutat</button>' +
        '</div>';
    }

    container.innerHTML = html;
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
    else if (action === 'clear-filters') clearAllFilters();
    else if (action === 'enable-city') {
      filters.showCity = true;
      applyFiltersAndRender();
    }
  }

  // Estat inicial del panell de filtres (obert a ordinador, plegat a mòbil <= 640px)
  const filtersPanel = document.getElementById('agendaFiltersPanel');
  const toggleFiltersBtn = document.getElementById('toggleFiltersBtn');
  if (filtersPanel && toggleFiltersBtn) {
    const startCollapsed = window.matchMedia('(max-width: 640px)').matches;
    if (startCollapsed) {
      filtersPanel.classList.add('is-collapsed');
      toggleFiltersBtn.setAttribute('aria-expanded', 'false');
    }
    toggleFiltersBtn.addEventListener('click', function () {
      const collapsed = filtersPanel.classList.toggle('is-collapsed');
      toggleFiltersBtn.setAttribute('aria-expanded', String(!collapsed));
    });
  }

  // Esdeveniments del cercador i xips de filtres
  const searchInput = document.getElementById('agendaSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      filters.search = searchInput.value;
      applyFiltersAndRender();
    });
  }

  const clearSearchBtn = document.getElementById('clearSearchBtn');
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', function () {
      filters.search = '';
      if (searchInput) { searchInput.value = ''; searchInput.focus(); }
      applyFiltersAndRender();
    });
  }

  const clearAllBtn = document.getElementById('clearAllFiltersBtn');
  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', clearAllFilters);
  }

  document.querySelectorAll('[data-filter-origin]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const val = btn.getAttribute('data-filter-origin');
      if (val === 'Proposta Xarxa') {
        if (filters.showXarxa && !filters.showCity) {
          // Si és l'única activa, activar també la ciutat en lloc de deixar la pantalla buida
          filters.showXarxa = false;
          filters.showCity = true;
        } else {
          filters.showXarxa = !filters.showXarxa;
        }
      } else {
        if (filters.showCity && !filters.showXarxa) {
          filters.showCity = false;
          filters.showXarxa = true;
        } else {
          filters.showCity = !filters.showCity;
        }
      }
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('[data-filter-participation]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.getAttribute('data-filter-participation');
      const nextVal = !filters[key];
      if (key === 'mine' && nextVal && !getSavedName()) {
        showToast("Apunta't primer a alguna activitat perquè puguem recordar el teu nom en aquest dispositiu.");
      }
      filters[key] = nextVal;
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('[data-filter-theme]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.getAttribute('data-filter-theme');
      if (filters.themes.has(key)) filters.themes.delete(key);
      else filters.themes.add(key);
      applyFiltersAndRender();
    });
  });

  // Inicialització d'esdeveniments principals
  document.getElementById('activitiesContainer').addEventListener('click', handleActivitiesClick);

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
    const whatsappEl = document.getElementById('propWhatsapp');
    const gratuitaEl = document.getElementById('propGratuita');
    const privacitatEl = document.getElementById('propPrivacitat');

    const titol = titolEl.value.trim();
    const dataVal = dataEl.value;
    const lloc = llocEl.value.trim();
    const link = linkEl.value.trim();
    const whatsappRaw = whatsappEl.value.trim();
    const whatsappInfo = parseWhatsappInfo(whatsappRaw, titol);

    if (!titol) { showToast("Escriu el títol de l'activitat."); titolEl.focus(); return; }
    if (!dataVal) { showToast("Selecciona una data per a l'activitat."); dataEl.focus(); return; }
    if (dataVal < toISO(new Date())) { showToast("La data de l'activitat ha de ser d'avui o futura."); dataEl.focus(); return; }
    if (!lloc) { showToast('Indica el lloc o equipament.'); llocEl.focus(); return; }
    if (link && !/^https?:\/\/.+/i.test(link)) { showToast("L'enllaç ha de començar per https:// o http://"); linkEl.focus(); return; }
    if (!whatsappInfo) { showToast('Indica un número de WhatsApp vàlid (p. ex. 612 345 678).'); whatsappEl.focus(); return; }
    if (!gratuitaEl.checked) { showToast("Cal marcar la casella confirmant que l'activitat és gratuïta."); gratuitaEl.focus(); return; }
    if (privacitatEl && !privacitatEl.checked) { showToast("Cal acceptar la Política de privacitat per enviar la proposta."); privacitatEl.focus(); return; }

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
        enllac_font: link,
        whatsapp: whatsappInfo.url,
        whatsapp_telefon: whatsappInfo.display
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
    applyFiltersAndRender();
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
  loadActivities();
})();
