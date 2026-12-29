(function () {
  'use strict';

  var MAX_PHOTOS = 6;
  var MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per arxiu original
  var MAX_COMPRESSED_DIM = 1600;
  var JPEG_QUALITY = 0.82;
  var ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

  var openBtn = document.getElementById('openPassadaBtn');
  var modal = document.getElementById('passadaModal');
  var successModal = document.getElementById('passadaSuccessModal');
  var form = document.getElementById('passadaForm');
  if (!openBtn || !modal || !successModal || !form) return;

  var submitUrl = (modal.getAttribute('data-submit-url') || '').trim();
  var titolInput = document.getElementById('passadaTitol');
  var dataInput = document.getElementById('passadaData');
  var horaInput = document.getElementById('passadaHora');
  var llocInput = document.getElementById('passadaLloc');
  var categoriaInput = document.getElementById('passadaCategoria');
  var cronicaInput = document.getElementById('passadaCronica');
  var charCountEl = document.getElementById('passadaCharCount');
  var fotosInput = document.getElementById('passadaFotos');
  var dropzone = document.getElementById('passadaDropzone');
  var previewsEl = document.getElementById('passadaFotosPreview');
  var whatsappInput = document.getElementById('passadaWhatsapp');
  var consentimentInput = document.getElementById('passadaConsentiment');
  var websiteInput = document.getElementById('passadaWebsite');
  var errorBox = document.getElementById('passadaFormError');
  var submitBtn = document.getElementById('passadaSubmitBtn');
  var successTitleEl = document.getElementById('passadaSuccessActivity');
  var successMetaEl = document.getElementById('passadaSuccessMeta');
  var toastEl = document.getElementById('passadaToast');

  var selectedPhotos = []; // Array de { id, file, objectUrl }
  var nextPhotoSeq = 1;
  var toastTimer = null;
  var isSubmitting = false;

  function toTodayISO() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function showToast(msg) {
    if (!toastEl) return;
    // Els <dialog> modals van a la "top layer": si n'hi ha un d'obert, el toast
    // hi ha de viure a dins per ser visible i no quedar inert.
    var host = successModal.open ? successModal : (modal.open ? modal : document.body);
    if (toastEl.parentNode !== host) host.appendChild(toastEl);
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 3600);
  }

  function showFormError(msg) {
    if (!errorBox) return;
    if (!msg) {
      errorBox.textContent = '';
      errorBox.hidden = true;
      return;
    }
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }

  function updateCharCount() {
    if (!charCountEl || !cronicaInput) return;
    charCountEl.textContent = cronicaInput.value.length + ' / 6000';
  }

  // Els modals son <dialog> natius: showModal() atrapa el focus, fa inert la
  // resta de la pagina i tanca amb Esc. Quan es tanquen, el focus torna al boto.
  function openModal(el) {
    if (!el || el.open) return;
    if (typeof el.showModal === 'function') {
      el.showModal();
    } else {
      el.setAttribute('open', '');
    }
    document.body.style.overflow = 'hidden';
  }

  function closeModal(el) {
    if (!el || !el.open) return;
    if (typeof el.close === 'function') {
      el.close();
    } else {
      el.removeAttribute('open');
      el.dispatchEvent(new Event('close'));
    }
  }

  function onDialogClosed() {
    if (modal.open || successModal.open) return; // p. ex. formulari -> confirmacio
    document.body.style.overflow = '';
    openBtn.focus();
  }

  function parseWhatsappInfo(rawPhone, titol) {
    var cleaned = String(rawPhone || '').trim();
    if (!cleaned) return null;
    var digits = '';
    var mUrl = cleaned.match(/^https?:\/\/wa\.me\/(\d{9,15})/i);
    if (mUrl) {
      digits = mUrl[1];
    } else {
      var hasPlus = cleaned.indexOf('+') === 0;
      digits = cleaned.replace(/\D/g, '');
      if (!digits) return null;
      if (!hasPlus && digits.indexOf('00') === 0) {
        digits = digits.slice(2);
      } else if (!hasPlus && digits.length === 9) {
        digits = '34' + digits;
      }
    }
    if (digits.length < 9 || digits.length > 15) return null;
    var display = (digits.length === 11 && digits.indexOf('34') === 0)
      ? digits.slice(2, 5) + ' ' + digits.slice(5, 8) + ' ' + digits.slice(8, 11)
      : '+' + digits;
    var msg = titol
      ? "Hola! T'escric des de la Xarxa de Favors en relació amb l'activitat «" + titol + "»."
      : "Hola! T'escric des de la Xarxa de Favors.";
    return {
      digits: digits,
      display: display,
      url: 'https://wa.me/' + digits + '?text=' + encodeURIComponent(msg)
    };
  }

  function formatFileSize(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function clearSelectedPhotos() {
    selectedPhotos.forEach(function (item) {
      try { URL.revokeObjectURL(item.objectUrl); } catch (e) {}
    });
    selectedPhotos = [];
    if (fotosInput) fotosInput.value = '';
    renderPreviews();
  }

  function removePhotoById(id) {
    var next = [];
    selectedPhotos.forEach(function (item) {
      if (item.id === id) {
        try { URL.revokeObjectURL(item.objectUrl); } catch (e) {}
      } else {
        next.push(item);
      }
    });
    selectedPhotos = next;
    renderPreviews();
  }

  function renderPreviews() {
    if (!previewsEl) return;
    previewsEl.textContent = '';

    selectedPhotos.forEach(function (item) {
      var card = document.createElement('div');
      card.className = 'passada-preview-item';

      var img = document.createElement('img');
      img.className = 'passada-preview-img';
      img.src = item.objectUrl;
      img.alt = 'Previsualització: ' + item.file.name;

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'passada-preview-remove';
      removeBtn.setAttribute('aria-label', 'Treure foto ' + item.file.name);
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', function () {
        removePhotoById(item.id);
      });

      var caption = document.createElement('span');
      caption.className = 'passada-preview-caption';
      caption.textContent = formatFileSize(item.file.size);

      card.appendChild(img);
      card.appendChild(removeBtn);
      card.appendChild(caption);
      previewsEl.appendChild(card);
    });
  }

  function addFiles(fileList) {
    showFormError('');
    var files = Array.prototype.slice.call(fileList || []);
    if (files.length === 0) return;

    var rejectedMessages = [];

    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (selectedPhotos.length >= MAX_PHOTOS) {
        rejectedMessages.push('Màxim ' + MAX_PHOTOS + ' fotos per crònica.');
        break;
      }

      var mime = (file.type || '').toLowerCase();
      if (ALLOWED_MIME.indexOf(mime) === -1) {
        rejectedMessages.push('«' + file.name + '» no és JPG, PNG ni WebP.');
        continue;
      }

      if (file.size > MAX_RAW_FILE_BYTES) {
        rejectedMessages.push('«' + file.name + '» supera els 10 MB.');
        continue;
      }

      selectedPhotos.push({
        id: nextPhotoSeq++,
        file: file,
        objectUrl: URL.createObjectURL(file)
      });
    }

    if (fotosInput) fotosInput.value = '';
    renderPreviews();

    if (rejectedMessages.length > 0) {
      showFormError(rejectedMessages.join(' '));
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('No s\'ha pogut llegir la imatge ' + file.name)); };
      reader.readAsDataURL(file);
    });
  }

  function compressImageFile(file) {
    return readFileAsDataUrl(file).then(function (dataUrl) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            if (!w || !h) {
              reject(new Error('Imatge no vàlida: ' + file.name));
              return;
            }

            var scale = Math.min(1, MAX_COMPRESSED_DIM / Math.max(w, h));
            var targetW = Math.max(1, Math.round(w * scale));
            var targetH = Math.max(1, Math.round(h * scale));

            // Si ja és petita i dins les dimensions, podem conservar-la tal qual
            if (scale === 1 && file.size <= 350 * 1024 && ALLOWED_MIME.indexOf(file.type) !== -1) {
              var rawB64 = String(dataUrl).split(',')[1] || '';
              resolve({
                name: file.name,
                mimeType: file.type,
                dataBase64: rawB64
              });
              return;
            }

            var canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);

            var outDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
            var b64 = outDataUrl.split(',')[1] || '';
            resolve({
              name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
              mimeType: 'image/jpeg',
              dataBase64: b64
            });
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = function () {
          reject(new Error('No s\'ha pogut processar la foto ' + file.name));
        };
        img.src = dataUrl;
      });
    });
  }

  // Esdeveniments d'obertura i tancament
  openBtn.addEventListener('click', function () {
    showFormError('');
    if (dataInput) dataInput.max = toTodayISO();
    updateCharCount();
    openModal(modal);
    if (titolInput) titolInput.focus();
  });

  document.querySelectorAll('[data-close-passada-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var targetId = btn.getAttribute('data-close-passada-modal');
      if (isSubmitting && targetId === 'passadaModal') return;
      closeModal(document.getElementById(targetId));
    });
  });

  [modal, successModal].forEach(function (dialog) {
    dialog.addEventListener('close', onDialogClosed);

    // Esc: no es pot tancar mentre s'envia la cronica
    dialog.addEventListener('cancel', function (e) {
      if (isSubmitting) e.preventDefault();
    });

    // Clic fora de la caixa (al fons): el <dialog> no te padding, aixi que
    // nomes rep el clic directament quan es fa sobre el ::backdrop.
    dialog.addEventListener('click', function (e) {
      if (e.target !== dialog) return;
      if (dialog.getAttribute('data-close-only-x') === 'true') return;
      if (isSubmitting) return;
      closeModal(dialog);
    });
  });

  if (cronicaInput) {
    cronicaInput.addEventListener('input', updateCharCount);
  }

  if (fotosInput) {
    fotosInput.addEventListener('change', function () {
      addFiles(fotosInput.files);
    });
  }

  if (dropzone) {
    ['dragenter', 'dragover'].forEach(function (evtName) {
      dropzone.addEventListener(evtName, function (e) {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evtName) {
      dropzone.addEventListener(evtName, function (e) {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
      });
    });
    dropzone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) {
        addFiles(e.dataTransfer.files);
      }
    });
  }

  // Enviament del formulari
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (isSubmitting) return;
    showFormError('');

    if (!submitUrl) {
      showFormError('El formulari encara no té configurada la connexió amb el servidor.');
      return;
    }

    var titol = titolInput.value.trim();
    var dataVal = dataInput.value.trim();
    var horaVal = horaInput.value.trim();
    var lloc = llocInput.value.trim();
    var categoria = categoriaInput ? categoriaInput.value.trim() : '';
    var cronica = cronicaInput.value.trim();
    var whatsappRaw = whatsappInput ? whatsappInput.value.trim() : '';
    var websiteVal = websiteInput ? websiteInput.value.trim() : '';

    if (!titol) {
      showFormError("Escriu el títol de l'activitat.");
      titolInput.focus();
      return;
    }
    if (!dataVal) {
      showFormError("Selecciona la data en què es va fer l'activitat.");
      dataInput.focus();
      return;
    }
    if (dataVal > toTodayISO()) {
      showFormError("La data d'una activitat realitzada no pot ser futura.");
      dataInput.focus();
      return;
    }
    if (!horaVal) {
      showFormError("Indica l'hora de l'activitat.");
      horaInput.focus();
      return;
    }
    if (!lloc) {
      showFormError("Indica el lloc on es va celebrar l'activitat.");
      llocInput.focus();
      return;
    }
    if (cronica.length < 10) {
      showFormError("Escriu una crònica d'almenys 10 caràcters.");
      cronicaInput.focus();
      return;
    }

    var whatsappInfo = parseWhatsappInfo(whatsappRaw, titol);
    if (!whatsappInfo) {
      showFormError('Indica un número de WhatsApp vàlid (p. ex. 612 345 678).');
      if (whatsappInput) whatsappInput.focus();
      return;
    }

    if (consentimentInput && !consentimentInput.checked) {
      showFormError("Cal confirmar que les persones que surten a les fotos i a la crònica hi estan d'acord i acceptar la Política de privacitat.");
      consentimentInput.focus();
      return;
    }

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = selectedPhotos.length > 0 ? 'Processant fotos...' : 'Enviant...';

    try {
      var fotosPayload = [];
      for (var i = 0; i < selectedPhotos.length; i++) {
        submitBtn.textContent = 'Processant foto ' + (i + 1) + ' de ' + selectedPhotos.length + '...';
        var compressed = await compressImageFile(selectedPhotos[i].file);
        fotosPayload.push(compressed);
      }

      submitBtn.textContent = 'Enviant crònica...';

      var response = await fetch(submitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          accio: 'enviar_passada',
          titol: titol,
          data: dataVal,
          hora: horaVal,
          lloc: lloc,
          categoria: categoria,
          cronica: cronica,
          whatsapp: whatsappInfo.url,
          whatsapp_telefon: whatsappInfo.display,
          consentiment: true,
          website: websiteVal,
          fotos: fotosPayload
        })
      });

      if (!response.ok) {
        throw new Error('Error del servidor (HTTP ' + response.status + ')');
      }

      var result = await response.json();
      if (!result || !result.ok) {
        throw new Error((result && result.error) || "No s'ha pogut desar la crònica.");
      }

      var submittedTitle = titol;
      var savedPhotosCount = typeof result.fotosDesades === 'number' ? result.fotosDesades : fotosPayload.length;

      form.reset();
      if (horaInput) horaInput.value = '10:00';
      clearSelectedPhotos();
      updateCharCount();
      closeModal(modal);

      if (successTitleEl) {
        successTitleEl.textContent = submittedTitle;
        successTitleEl.hidden = false;
      }
      if (successMetaEl) {
        if (savedPhotosCount > 0) {
          successMetaEl.textContent = savedPhotosCount === 1
            ? 'S\'ha adjuntat 1 foto correctament.'
            : 'S\'han adjuntat ' + savedPhotosCount + ' fotos correctament.';
          successMetaEl.hidden = false;
        } else {
          successMetaEl.hidden = true;
        }
      }

      openModal(successModal);
      var successCloseBtn = successModal.querySelector('[data-close-passada-modal]');
      if (successCloseBtn) successCloseBtn.focus();
      try {
        if (window.goatcounter && typeof window.goatcounter.count === 'function') {
          var activeModeBtn = modal.querySelector('.passada-mode-btn.is-active');
          var isFavorMode = (activeModeBtn && activeModeBtn.getAttribute('data-passada-mode') === 'favor') ||
            categoria === 'Algú pot?' || categoria === 'De mà en mà';
          window.goatcounter.count({
            path: isFavorMode ? 'submit-favor-story' : 'submit-passada-story',
            title: isFavorMode ? 'Crònica de favor enviada' : 'Crònica d\'activitat enviada',
            event: true
          });
        }
      } catch (gcErr) {}
      showToast('Crònica enviada per a revisió!');
    } catch (err) {
      var msg = (err && err.message) ? err.message : 'Error de connexió. Torna-ho a provar en uns segons.';
      showFormError(msg);
      showToast('No s\'ha pogut enviar la crònica.');
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enviar crònica';
    }
  });
})();

/* Filtres per grups de WhatsApp a /blog/passades/ */
(function () {
  'use strict';

  var filterBar = document.querySelector('[data-passades-filters]');
  var listEl = document.querySelector('[data-passades-list]');
  if (!filterBar || !listEl) return;

  var buttons = Array.prototype.slice.call(filterBar.querySelectorAll('[data-passada-filter]'));
  var cards = Array.prototype.slice.call(listEl.querySelectorAll('.event-card'));
  var statusEl = document.querySelector('[data-passades-filter-status]');
  var emptyEl = document.querySelector('[data-passades-filter-empty]');
  if (buttons.length === 0 || cards.length === 0) return;

  function applyFilter(selected, updateUrl) {
    var activeVal = selected || 'all';
    var hasButton = buttons.some(function (b) { return b.getAttribute('data-passada-filter') === activeVal; });
    if (!hasButton) activeVal = 'all';

    var visibleCount = 0;
    cards.forEach(function (card) {
      var cat = (card.getAttribute('data-category') || '').trim();
      var show = activeVal === 'all' || cat === activeVal;
      card.hidden = !show;
      if (show) visibleCount += 1;
    });

    buttons.forEach(function (btn) {
      var isMatch = btn.getAttribute('data-passada-filter') === activeVal;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    if (emptyEl) {
      emptyEl.hidden = visibleCount > 0;
    }

    if (statusEl) {
      statusEl.textContent = activeVal === 'all'
        ? 'Mostrant totes les ' + visibleCount + ' activitats passades.'
        : 'Mostrant ' + visibleCount + ' activitats del grup ' + activeVal + '.';
    }

    if (updateUrl && window.history && typeof window.history.replaceState === 'function') {
      try {
        var url = new URL(window.location.href);
        if (activeVal === 'all') {
          url.searchParams.delete('grup');
        } else {
          url.searchParams.set('grup', activeVal);
        }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (err) {
        // Ignorar si URL API no està disponible
      }
    }
  }

  filterBar.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-passada-filter]') : null;
    if (!btn) return;
    applyFilter(btn.getAttribute('data-passada-filter'), true);
  });

  try {
    var initialGroup = new URLSearchParams(window.location.search).get('grup');
    if (initialGroup) {
      applyFilter(initialGroup, false);
    }
  } catch (err) {
    // Ignorar
  }
})();

/* Mode ràpid «Favor realitzat» al modal de /blog/passades/ */
(function () {
  'use strict';

  var modal = document.getElementById('passadaModal');
  var openBtn = document.getElementById('openPassadaBtn');
  if (!modal) return;

  var modeBtns = Array.prototype.slice.call(modal.querySelectorAll('[data-passada-mode]'));
  if (modeBtns.length === 0) return;

  var titleEl = document.getElementById('passadaModalTitle');
  var subtitleEl = document.getElementById('passadaModalSubtitle');
  var titolLabel = document.getElementById('passadaTitolLabel');
  var titolInput = document.getElementById('passadaTitol');
  var horaField = document.getElementById('passadaHoraField');
  var horaInput = document.getElementById('passadaHora');
  var llocInput = document.getElementById('passadaLloc');
  var categoriaInput = document.getElementById('passadaCategoria');
  var cronicaLabel = document.getElementById('passadaCronicaLabel');
  var cronicaInput = document.getElementById('passadaCronica');
  var submitBtn = document.getElementById('passadaSubmitBtn');

  function setMode(mode) {
    var isFavor = mode === 'favor';
    modeBtns.forEach(function (b) {
      var active = b.getAttribute('data-passada-mode') === (isFavor ? 'favor' : 'activitat');
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (titleEl) {
      titleEl.textContent = isFavor ? 'Compartir un favor viscut' : 'Compartir una activitat realitzada';
    }
    if (subtitleEl) {
      subtitleEl.textContent = isFavor
        ? 'Explicar un petit favor real anima altres veïnes a demanar ajuda sense vergonya. Les fotos són opcionals i es revisarà abans de publicar.'
        : 'Explica\'ns com va anar una trobada o activitat ja celebrada. Quedarà pendent de revisió i, un cop aprovada per l\'administració, es publicarà aquí.';
    }
    if (titolLabel) titolLabel.textContent = isFavor ? 'Títol del favor *' : 'Títol de l\'activitat *';
    if (titolInput) {
      titolInput.placeholder = isFavor
        ? 'Ex: Un cop de mà per arreglar la bicicleta o configurar el mòbil'
        : 'Ex: Passejada matinal pel Parc de Vallparadís';
    }
    if (horaField) horaField.hidden = isFavor;
    if (isFavor && horaInput && !horaInput.value) horaInput.value = '10:00';
    if (isFavor && llocInput && !llocInput.value.trim()) llocInput.value = 'Terrassa';
    if (isFavor && categoriaInput && !categoriaInput.value) categoriaInput.value = 'Algú pot?';
    if (cronicaLabel) {
      cronicaLabel.textContent = isFavor ? 'Quin favor heu compartit i com us heu sentit? *' : 'Crònica *';
    }
    if (cronicaInput) {
      cronicaInput.placeholder = isFavor
        ? 'En dues o tres línies: què necessitaves o vas oferir, com va anar i què t\'emportes de l\'experiència...'
        : 'Com va anar l\'activitat? Qui hi va participar, què vau fer o quins bons moments en guardeu...';
    }
    if (submitBtn) submitBtn.textContent = isFavor ? 'Enviar favor' : 'Enviar crònica';
  }

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMode(btn.getAttribute('data-passada-mode'));
    });
  });

  try {
    var modeParam = new URLSearchParams(window.location.search).get('mode');
    if (modeParam === 'favor') {
      setMode('favor');
      if (openBtn) {
        window.setTimeout(function () { openBtn.click(); }, 180);
      }
    }
  } catch (err) {
    // Ignorar
  }
})();
