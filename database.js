const STORAGE_KEY = window.KNOWLEDGE_BASE_KEY || 'baltic_knowledge_base_events';
const PALETTE_KEY = 'baltic_color_palette';
const MAP_CENTER = window.MAP_CENTER || [57.8, 20];
const BALTIC_BOUNDS_ARRAY = window.BALTIC_BOUNDS_ARRAY || [[50.5, 5], [62.5, 32]];
const BALTIC_BOUNDS = typeof L !== 'undefined' ? L.latLngBounds(BALTIC_BOUNDS_ARRAY[0], BALTIC_BOUNDS_ARRAY[1]) : { _isDummy: true };

const DEFAULT_PALETTE = [
  '#0d2139', '#1a7f37', '#c47100', '#b38600', '#5a4ab3',
  '#c53030', '#2b6b9e', '#4a5a7a', '#1a5f1a', '#8b4513'
];

function getSavedColors() {
  try {
    const raw = localStorage.getItem(PALETTE_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length) return list;
    }
  } catch (e) {}
  return [...DEFAULT_PALETTE];
}

function setSavedColors(colors) {
  localStorage.setItem(PALETTE_KEY, JSON.stringify(colors));
}

function normalizeHex(c) {
  const hex = (c || '').replace(/^#/, '');
  if (hex.length === 3) return '#' + hex.split('').map(x => x + x).join('');
  return hex.length === 6 ? '#' + hex.toLowerCase() : null;
}

function renderColorPalette() {
  const container = document.getElementById('color-palette');
  const colorInput = document.getElementById('event-color-input');
  if (!container || !colorInput) return;
  const colors = getSavedColors();
  container.innerHTML = colors.map((hex, i) => {
    const safe = escapeHtml(hex);
    return `<span class="color-swatch" data-hex="${safe}" style="background:${safe}" title="${safe}"><span class="color-swatch-remove" title="Удалить из палитры">×</span></span>`;
  }).join('');

  container.querySelectorAll('.color-swatch').forEach(swatch => {
    const hex = swatch.getAttribute('data-hex');
    swatch.addEventListener('click', e => {
      if (e.target.classList.contains('color-swatch-remove')) return;
      colorInput.value = hex;
      container.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      swatch.classList.add('selected');
    });
  });
  container.querySelectorAll('.color-swatch-remove').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const hex = btn.closest('.color-swatch').getAttribute('data-hex');
      const colors = getSavedColors().filter(c => normalizeHex(c) !== normalizeHex(hex));
      setSavedColors(colors);
      renderColorPalette();
    });
  });

  const currentHex = normalizeHex(colorInput.value);
  container.querySelectorAll('.color-swatch').forEach(s => {
    s.classList.toggle('selected', normalizeHex(s.getAttribute('data-hex')) === currentHex);
  });
}

function getEvents() {
  if (window._useServer && window._eventsCache) return window._eventsCache;
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    var list = raw ? JSON.parse(raw) : [];
    var changed = false;
    list.forEach(function(e, i) {
      if (!e.id) {
        e.id = 'kb_' + Date.now() + '_' + i;
        changed = true;
      }
    });
    if (changed) setEvents(list);
    return list;
  } catch (e) {}
  return [];
}

function setEvents(events) {
  if (window._useServer) {
    window._eventsCache = events;
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch (e) {
    if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22) {
      alert('Хранилище браузера переполнено. Выгрузите старые данные и освободите место.');
    }
  }
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.setAttribute('aria-hidden', 'false');
    modal.classList.add('modal-open');
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.setAttribute('aria-hidden', 'true');
    modal.classList.remove('modal-open');
  }
}

function updateSelectionInfo() {
  const infoEl = document.getElementById('db-selection-info');
  const numEl = document.getElementById('db-selected-num');
  const totalEl = document.getElementById('db-total-num');
  const checked = document.querySelectorAll('.db-row-check:checked');
  const total = document.querySelectorAll('.db-row-check');
  if (numEl) numEl.textContent = checked.length;
  if (totalEl) totalEl.textContent = total.length;
  if (infoEl) infoEl.classList.toggle('hidden', checked.length === 0);
  const checkAll = document.getElementById('db-check-all');
  if (checkAll) checkAll.indeterminate = checked.length > 0 && checked.length < total.length;
  if (checkAll) checkAll.checked = total.length > 0 && checked.length === total.length;
}

function renderTable(events, filterCategory) {
  const tbody = document.getElementById('db-table-body');
  const filtered = filterCategory
    ? events.filter(e => e.category === filterCategory)
    : events;
  const sorted = [...filtered].sort((a, b) => new Date(b.date) - new Date(a.date));
  const esc = window.escapeHtml || (s => { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; });
  tbody.innerHTML = sorted
    .map(e => `
      <tr data-id="${esc(e.id)}">
        <td>${formatDate(e.date)}</td>
        <td><span class="db-category" style="background:${e.color || '#0d2139'}"></span> ${esc(e.category)}</td>
        <td>${esc(e.internationalActor || '—')}</td>
        <td>${esc(e.description || '—')}</td>
        <td class="db-td-actions">
          <button type="button" class="btn-edit-event" title="Изменить">Изменить</button>
          <button type="button" class="btn-delete-event" title="Удалить">Удалить</button>
        </td>
        <td class="db-td-check"><input type="checkbox" class="db-row-check" aria-label="Выбрать событие"></td>
      </tr>
    `).join('');

  tbody.querySelectorAll('.db-row-check').forEach(function(cb) {
    cb.addEventListener('change', updateSelectionInfo);
  });
  updateSelectionInfo();

  tbody.querySelectorAll('.btn-delete-event').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var tr = this.closest('tr');
      var id = tr && tr.getAttribute('data-id');
      if (!id) return;
      if (!confirm('Удалить это событие?')) return;
      if (window._useServer && window.balticApi) {
        window.balticApi.deleteEvent(id).then(function(res) {
          if (res && res.error) {
            alert(res.error);
            return;
          }
          window._eventsCache = getEvents().filter(function(e) { return e.id !== id; });
          setEvents(window._eventsCache);
          fillCategoryFilter(window._eventsCache);
          renderTable(window._eventsCache, document.getElementById('filter-category').value || null);
        }).catch(function() { alert('Ошибка при удалении'); });
        return;
      }
      var events = getEvents().filter(function(e) { return e.id !== id; });
      setEvents(events);
      fillCategoryFilter(events);
      renderTable(events, document.getElementById('filter-category').value || null);
    });
  });

  tbody.querySelectorAll('.btn-edit-event').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var tr = this.closest('tr');
      var id = tr && tr.getAttribute('data-id');
      if (!id) return;
      var events = getEvents();
      var ev = events.find(function(e) { return e.id === id; });
      if (!ev) return;
      editingEventId = id;

      var form = document.getElementById('event-form');
      if (!form) return;
      form.date.value = ev.date ? ev.date.slice(0, 10) : '';
      if (form.dateEnd) form.dateEnd.value = ev.dateEnd ? ev.dateEnd.slice(0, 10) : '';
      form.category.value = ev.category || '';
      var colorInput = document.getElementById('event-color-input');
      if (colorInput) colorInput.value = ev.color || '#0d2139';
      var iconTypeInput = document.getElementById('event-icon-type');
      if (iconTypeInput) iconTypeInput.value = ev.iconType || 'default';
      if (form.link) form.link.value = ev.link || '';

      renderColorPalette();
      renderEventIconPicker();
      if (typeof window.setActorMultiselectFromValue === 'function') {
        window.setActorMultiselectFromValue(ev.internationalActor || '');
      }

      var titleEl = document.querySelector('#modal-form .modal-title');
      if (titleEl) titleEl.textContent = 'Изменить событие';

      openModal('modal-form');
      setTimeout(() => {
        const first = document.querySelector('#modal-form input, #modal-form select, #modal-form button');
        if (first) first.focus();
      }, 50);
    });
  });

  if (typeof getIsAdmin === 'function' && !getIsAdmin()) {
    var table = tbody.closest('table');
    if (table) {
      table.querySelectorAll('th.db-th-actions, td.db-td-actions').forEach(function(c) { c.style.display = 'none'; });
    }
  }
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fillCategoryFilter(events) {
  const select = document.getElementById('filter-category');
  const opts = select.querySelectorAll('option:not([value=""])');
  opts.forEach(o => o.remove());
  const categories = [...new Set(events.map(e => e.category).filter(Boolean))].sort();
  categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    select.appendChild(opt);
  });
}

function renderEventIconPicker() {
  const container = document.getElementById('event-icon-picker');
  const hiddenInput = document.getElementById('event-icon-type');
  if (!container || !window.EVENT_ICONS || !hiddenInput) return;
  var currentValue = hiddenInput.value || 'default';
  container.innerHTML = '';
  Object.keys(window.EVENT_ICONS).forEach(function(key) {
    var def = window.EVENT_ICONS[key];
    var item = document.createElement('button');
    item.type = 'button';
    item.className = 'event-icon-picker-item' + (key === currentValue ? ' selected' : '');
    item.setAttribute('data-icon-type', key);
    item.setAttribute('title', def.label);
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', key === currentValue ? 'true' : 'false');
    if (window.getEventIconHtml) {
      item.innerHTML = window.getEventIconHtml(key);
    } else {
      var color = def.color || '#0d2139';
      item.innerHTML = '<span class="event-marker-dot" style="background:' + color + '"></span>';
    }
    item.addEventListener('click', function() {
      hiddenInput.value = key;
      container.querySelectorAll('.event-icon-picker-item').forEach(function(el) {
        el.classList.remove('selected');
        el.setAttribute('aria-selected', 'false');
      });
      item.classList.add('selected');
      item.setAttribute('aria-selected', 'true');
      if (key !== 'default') {
        var catInput = document.querySelector('#event-form input[name="category"]');
        if (catInput) catInput.value = def.label;
      }
    });
    container.appendChild(item);
  });
}

let pickerMap = null;
let pickerMarker = null;
let pendingEvent = null;
let editingEventId = null;

function initMapPicker() {
  const container = document.getElementById('map-picker');
  if (!container || pickerMap) return;
  pickerMap = L.map(container, {
    center: MAP_CENTER,
    zoom: 6,
    minZoom: 5,
    maxZoom: 12,
    maxBounds: BALTIC_BOUNDS,
    maxBoundsViscosity: 1
  });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(pickerMap);

  pickerMap.on('click', e => {
    const { lat, lng } = e.latlng;
    if (pickerMarker) {
      pickerMarker.setLatLng([lat, lng]);
    } else {
      pickerMarker = L.marker([lat, lng], { draggable: true }).addTo(pickerMap);
    }
  });
}

function openMapModal(eventData) {
  pendingEvent = { ...eventData };
  initMapPicker();
  if (pickerMarker) {
    pickerMarker.remove();
    pickerMarker = null;
  }
  pickerMap.setView(MAP_CENTER, 6);
  openModal('modal-map');
  setTimeout(() => pickerMap.invalidateSize(), 100);
}

function closeMapModal() {
  closeModal('modal-map');
  pendingEvent = null;
}

function exportData() {
  var allEvents = getEvents();
  var checkedBoxes = Array.from(document.querySelectorAll('.db-row-check:checked'));
  var events;
  if (checkedBoxes.length > 0) {
    var selectedIds = checkedBoxes.map(function(cb) { return cb.closest('tr').getAttribute('data-id'); });
    events = allEvents.filter(function(e) { return selectedIds.includes(e.id); });
  } else {
    events = allEvents;
  }
  var json = JSON.stringify(events, null, 2);
  var blob = new Blob([json], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'baltic_events_' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv() {
  var allEvents = getEvents();
  var checkedBoxes = Array.from(document.querySelectorAll('.db-row-check:checked'));
  var events;
  if (checkedBoxes.length > 0) {
    var selectedIds = checkedBoxes.map(function(cb) { return cb.closest('tr').getAttribute('data-id'); });
    events = allEvents.filter(function(e) { return selectedIds.includes(e.id); });
  } else {
    events = allEvents;
  }
  function csvField(val) {
    var s = val == null ? '' : String(val);
    if (s.indexOf('"') !== -1 || s.indexOf(',') !== -1 || s.indexOf('\n') !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }
  var headers = ['Дата начала', 'Дата окончания', 'Категория', 'Международный актор', 'Описание', 'Ссылка', 'Широта', 'Долгота'];
  var rows = [headers.map(csvField).join(',')];
  events.forEach(function(e) {
    rows.push([
      e.date,
      e.dateEnd || '',
      e.category,
      e.internationalActor,
      e.description,
      e.link,
      e.lat,
      e.lng
    ].map(csvField).join(','));
  });
  var csv = '\uFEFF' + rows.join('\r\n');
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'baltic_events_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
}

document.addEventListener('DOMContentLoaded', async function() {
  if (window._authReady) await window._authReady;
  if (window._useServer && window.balticApi) {
    try {
      window._eventsCache = await window.balticApi.getEvents();
    } catch (e) {
      window._eventsCache = [];
    }
  }

  var events = getEvents();
  fillCategoryFilter(events);
  renderTable(events);
  renderColorPalette();
  renderEventIconPicker();

  var isAdmin = typeof getIsAdmin === 'function' && getIsAdmin();
  if (!isAdmin) {
    var createBtn = document.getElementById('btn-create-event');
    if (createBtn) createBtn.style.display = 'none';
  }

  // Кнопка "Резервная копия" — только для администратора и только в серверном режиме
  var backupBtn = document.getElementById('btn-backup-download');
  if (backupBtn) {
    if (isAdmin && window._useServer) {
      backupBtn.classList.remove('hidden');
      backupBtn.addEventListener('click', function() {
        var a = document.createElement('a');
        a.href = '/api/backup/download';
        a.download = '';
        a.click();
      });
    }
  }

  document.getElementById('btn-export-data').addEventListener('click', exportData);
  var csvBtn = document.getElementById('btn-export-csv');
  if (csvBtn) csvBtn.addEventListener('click', exportCsv);

  var checkAllEl = document.getElementById('db-check-all');
  if (checkAllEl) {
    checkAllEl.addEventListener('change', function() {
      var checked = this.checked;
      document.querySelectorAll('.db-row-check').forEach(function(cb) { cb.checked = checked; });
      updateSelectionInfo();
    });
  }

  document.getElementById('filter-category').addEventListener('change', function(e) {
    // Preserve selected event IDs across table rebuild
    var selectedIds = Array.from(document.querySelectorAll('.db-row-check:checked'))
      .map(function(cb) { var tr = cb.closest('tr'); return tr ? tr.getAttribute('data-id') : null; })
      .filter(Boolean);
    renderTable(getEvents(), e.target.value || null);
    if (selectedIds.length) {
      selectedIds.forEach(function(id) {
        var tr = document.querySelector('tr[data-id="' + id + '"]');
        if (tr) { var cb = tr.querySelector('.db-row-check'); if (cb) cb.checked = true; }
      });
      updateSelectionInfo();
    }
  });

  initActorMultiselect();


  var createBtnEl = document.getElementById('btn-create-event');
  if (createBtnEl) createBtnEl.addEventListener('click', () => {
    document.getElementById('event-form').reset();
    const colorInput = document.getElementById('event-color-input');
    if (colorInput) colorInput.value = '#0d2139';
    const iconTypeInput = document.getElementById('event-icon-type');
    if (iconTypeInput) iconTypeInput.value = 'default';
    renderColorPalette();
    renderEventIconPicker();
    editingEventId = null;
    if (typeof window.setActorMultiselectFromValue === 'function') {
      window.setActorMultiselectFromValue('');
    }
    var titleEl = document.querySelector('#modal-form .modal-title');
    if (titleEl) titleEl.textContent = 'Новое событие';
    openModal('modal-form');
    setTimeout(() => {
      const first = document.querySelector('#modal-form input, #modal-form select, #modal-form button');
      if (first) first.focus();
    }, 50);
  });

  document.getElementById('btn-add-color').addEventListener('click', () => {
    const colorInput = document.getElementById('event-color-input');
    if (!colorInput) return;
    const hex = normalizeHex(colorInput.value);
    if (!hex) return;
    const colors = getSavedColors();
    if (colors.some(c => normalizeHex(c) === hex)) return;
    colors.push(hex);
    setSavedColors(colors);
    renderColorPalette();
    document.querySelectorAll('#color-palette .color-swatch').forEach(s => {
      s.classList.toggle('selected', s.getAttribute('data-hex') === hex);
    });
  });

  document.getElementById('event-color-input').addEventListener('input', () => {
    const hex = normalizeHex(document.getElementById('event-color-input').value);
    document.querySelectorAll('#color-palette .color-swatch').forEach(s => {
      s.classList.toggle('selected', normalizeHex(s.getAttribute('data-hex')) === hex);
    });
  });

  document.querySelectorAll('.modal-backdrop, .btn-modal-cancel').forEach(el => {
    el.addEventListener('click', () => {
      closeModal('modal-form');
      closeModal('modal-map');
      editingEventId = null;
    });
  });

  document.getElementById('event-form').addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target;
    const actorsHidden = document.getElementById('international-actor-value');
    const actorsValue = actorsHidden ? actorsHidden.value.trim() : (form.internationalActor ? form.internationalActor.value.trim() : '');
    var iconType = (document.getElementById('event-icon-type') && document.getElementById('event-icon-type').value) || 'default';
    var category = form.category.value.trim();
    if (iconType !== 'default' && window.EVENT_ICONS && window.EVENT_ICONS[iconType]) {
      category = window.EVENT_ICONS[iconType].label;
    }
    if (editingEventId) {
      // Редактирование существующего события без изменения координат
      var events = getEvents();
      var idx = events.findIndex(function(ev) { return ev.id === editingEventId; });
      if (idx !== -1) {
        var old = events[idx];
        events[idx] = {
          id: old.id,
          date: form.date.value,
          dateEnd: form.dateEnd ? (form.dateEnd.value || null) : (old.dateEnd || null),
          category: category,
          color: form.color.value || '#0d2139',
          iconType: iconType,
          internationalActor: actorsValue,
          description: form.description.value.trim(),
          link: (form.link && form.link.value.trim()) || old.link || '',
          lat: old.lat,
          lng: old.lng
        };
        setEvents(events);
        fillCategoryFilter(events);
        renderTable(events, document.getElementById('filter-category').value || null);
      }
      editingEventId = null;
      closeModal('modal-form');
      return;
    }

    const eventData = {
      id: 'kb_' + Date.now(),
      date: form.date.value,
      dateEnd: form.dateEnd ? (form.dateEnd.value || null) : null,
      category: category,
      color: form.color.value || '#0d2139',
      iconType: iconType,
      internationalActor: actorsValue,
      description: form.description.value.trim(),
      link: (form.link && form.link.value.trim()) || ''
    };
    closeModal('modal-form');
    openMapModal(eventData);
  });

  document.getElementById('btn-map-save').addEventListener('click', function() {
    if (!pendingEvent) return;
    if (!pickerMarker) {
      alert('Выберите место на карте: кликните по карте или перетащите маркер.');
      return;
    }
    var latlng = pickerMarker.getLatLng();
    var event = {
      id: pendingEvent.id,
      date: pendingEvent.date,
      category: pendingEvent.category,
      color: pendingEvent.color,
      iconType: pendingEvent.iconType || 'default',
      internationalActor: pendingEvent.internationalActor,
      description: pendingEvent.description,
      lat: latlng.lat,
      lng: latlng.lng
    };
    if (window._useServer && window.balticApi) {
      window.balticApi.createEvent(event).then(function(created) {
        if (created && created.error) {
          alert(created.error);
          return;
        }
        if (created && created.id) {
          window._eventsCache = getEvents().concat(created);
        } else {
          window._eventsCache = getEvents();
        }
        setEvents(window._eventsCache);
        fillCategoryFilter(window._eventsCache);
        renderTable(window._eventsCache, document.getElementById('filter-category').value || null);
        closeMapModal();
      }).catch(function() { alert('Ошибка при сохранении'); });
      return;
    }
    var events = getEvents();
    events.push(event);
    setEvents(events);
    fillCategoryFilter(events);
    renderTable(events, document.getElementById('filter-category').value || null);
    closeMapModal();
  });

  document.getElementById('btn-map-cancel').addEventListener('click', closeMapModal);
});

const ACTOR_ALLIANCES = {
  nato: ['Швеция', 'Норвегия', 'Финляндия', 'Эстония', 'Латвия', 'Литва', 'Польша', 'Дания', 'Германия'],
  ru_by: ['Россия', 'Беларусь']
};

function initActorMultiselect() {
  const root = document.getElementById('actor-multiselect');
  const displayInput = document.getElementById('international-actor-display');
  const dropdown = document.getElementById('actor-dropdown');
  const hidden = document.getElementById('international-actor-value');
  if (!root || !displayInput || !dropdown || !hidden) return;

  function updateFromChecks() {
    const checks = dropdown.querySelectorAll('.actor-check');
    const countries = [];
    const alliances = [];
    checks.forEach(ch => {
      if (!ch.checked) return;
      const type = ch.getAttribute('data-type');
      const value = ch.value || ch.getAttribute('data-id') || '';
      if (!value) return;
      if (type === 'country') countries.push(value);
      else if (type === 'alliance') alliances.push(value === 'nato' ? 'НАТО' : 'Союзное государство');
    });
    const all = alliances.concat(countries);
    hidden.value = all.join(', ');
    displayInput.value = all.join(', ');
  }

  function setAlliance(alianceId, checked) {
    const list = ACTOR_ALLIANCES[alianceId] || [];
    const countryChecks = dropdown.querySelectorAll('.actor-check[data-type="country"]');
    countryChecks.forEach(ch => {
      if (list.includes(ch.value)) {
        ch.checked = checked;
      }
    });
  }

  displayInput.addEventListener('click', () => {
    dropdown.classList.toggle('actor-dropdown-open');
  });

  document.addEventListener('click', e => {
    if (!root.contains(e.target)) {
      dropdown.classList.remove('actor-dropdown-open');
    }
  });

  dropdown.querySelectorAll('.actor-check').forEach(ch => {
    ch.addEventListener('change', () => {
      const type = ch.getAttribute('data-type');
      const id = ch.getAttribute('data-id');
      if (type === 'alliance' && id) {
        setAlliance(id, ch.checked);
      }
      updateFromChecks();
    });
  });

  const addCustomBtn = document.getElementById('actor-add-custom');
  if (addCustomBtn) {
    addCustomBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const name = (prompt('Введите название актора (страна или организация):') || '').trim();
      if (!name) return;
      // Проверяем, есть ли уже такой актор
      const existing = Array.from(dropdown.querySelectorAll('.actor-check[data-type=\"country\"]'))
        .find(ch => ch.value === name);
      if (existing) {
        existing.checked = true;
        updateFromChecks();
        return;
      }
      // Создаём новую строчку в списке стран без привязки к альянсу
      const countriesGroup = dropdown.querySelector('.actor-group:last-child');
      if (!countriesGroup) return;
      const label = document.createElement('label');
      label.className = 'actor-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'actor-check';
      input.setAttribute('data-type', 'country');
      input.value = name;
      input.checked = true;
      const span = document.createElement('span');
      span.textContent = name;
      label.appendChild(input);
      label.appendChild(span);
      countriesGroup.appendChild(label);
      input.addEventListener('change', () => {
        updateFromChecks();
      });
      updateFromChecks();
    });
  }

  // Делаем функцию доступной снаружи, чтобы проставлять акторов при редактировании
  window.setActorMultiselectFromValue = function(value) {
    const checks = dropdown.querySelectorAll('.actor-check');
    checks.forEach(ch => { ch.checked = false; });
    const parts = (value || '').split(',').map(s => s.trim()).filter(Boolean);
    parts.forEach(name => {
      if (name === 'НАТО') {
        const ali = dropdown.querySelector('.actor-check[data-type="alliance"][data-id="nato"]');
        if (ali) {
          ali.checked = true;
          setAlliance('nato', true);
        }
      } else if (name === 'Союзное государство') {
        const ali = dropdown.querySelector('.actor-check[data-type="alliance"][data-id="ru_by"]');
        if (ali) {
          ali.checked = true;
          setAlliance('ru_by', true);
        }
      } else {
        const ch = Array.from(dropdown.querySelectorAll('.actor-check[data-type="country"]'))
          .find(c => c.value === name);
        if (ch) ch.checked = true;
      }
    });
    updateFromChecks();
  };
}
