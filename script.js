// Настройки карты (константы из common.js)
const MAP_SETTINGS_KEY = window.MAP_SETTINGS_KEY || 'balticMapSettings';
const MAP_CENTER = window.MAP_CENTER || [57.8, 20];
const BALTIC_BOUNDS_ARRAY = window.BALTIC_BOUNDS_ARRAY || [[50.5, 5], [62.5, 32]];
const BALTIC_BOUNDS = L.latLngBounds(BALTIC_BOUNDS_ARRAY[0], BALTIC_BOUNDS_ARRAY[1]);
const MAP_WHITE_MASK_SOUTH_LAT = window.MAP_WHITE_MASK_SOUTH_LAT || 50.5;

function loadMapSettings() {
  try {
    const saved = localStorage.getItem(MAP_SETTINGS_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      if (data.center && data.zoom != null) return data;
    }
  } catch (e) {}
  return { center: [57.5, 22], zoom: 6 };
}

const savedSettings = loadMapSettings();
const FIXED_ZOOM = 6;

/** Выбранные категории по клику на блоки статистики (фильтр по карте) */
let selectedCategories = new Set();

/** Фильтр по альянсам (НАТО, Россия/Беларусь) */
const ALLIANCE_ACTORS = {
  nato: ['Швеция', 'Норвегия', 'Финляндия', 'Эстония', 'Латвия', 'Литва', 'Польша', 'Дания', 'Германия'],
  ru_by: ['Россия', 'Беларусь']
};
let selectedAlliance = null;

const map = L.map('map', {
  center: MAP_CENTER,
  zoom: FIXED_ZOOM,
  minZoom: FIXED_ZOOM,
  maxZoom: 12,
  maxBounds: BALTIC_BOUNDS,
  maxBoundsViscosity: 1.0,
  dragging: true,
  scrollWheelZoom: true,
  doubleClickZoom: true,
  boxZoom: true,
  keyboard: true,
  touchZoom: true,
  zoomControl: false
});

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

// Белая маска южнее заданной широты (перекрывает карту ниже линии)
map.createPane('southMaskPane');
map.getPane('southMaskPane').style.zIndex = '650';
map.getPane('southMaskPane').style.pointerEvents = 'none';
L.rectangle([[-90, -360], [MAP_WHITE_MASK_SOUTH_LAT, 360]], {
  pane: 'southMaskPane',
  stroke: false,
  fill: true,
  fillColor: '#ffffff',
  fillOpacity: 1,
  interactive: false
}).addTo(map);

map.whenReady(() => {
  map.setView(MAP_CENTER, FIXED_ZOOM);
  map.setMinZoom(FIXED_ZOOM);
  setTimeout(() => map.invalidateSize({ animate: false }), 50);
});

map.on('zoomend', () => {
  if (map.getZoom() < FIXED_ZOOM) map.setZoom(FIXED_ZOOM);
});

window.addEventListener('resize', () => {
  map.invalidateSize();
  if (map.getZoom() < FIXED_ZOOM) map.setZoom(FIXED_ZOOM);
});

function updateDragging() {
  map.dragging.enable();
}
map.on('zoomend', updateDragging);
map.whenReady(updateDragging);

L.control.zoom({ position: 'topleft' }).addTo(map);

// Кнопка возврата к обзорному виду
const HomeControl = L.Control.extend({
  options: { position: 'topleft' },
  onAdd: function() {
    const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
    const btn = L.DomUtil.create('a', 'leaflet-control-home', container);
    btn.href = '#';
    btn.title = 'Вернуться к обзору всего региона';
    btn.setAttribute('role', 'button');
    btn.setAttribute('aria-label', 'Вернуться к обзору');
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>';
    L.DomEvent.on(btn, 'click', function(e) {
      L.DomEvent.stop(e);
      map.setView(MAP_CENTER, FIXED_ZOOM);
    });
    return container;
  }
});
new HomeControl().addTo(map);

const KNOWLEDGE_BASE_KEY = window.KNOWLEDGE_BASE_KEY || 'baltic_knowledge_base_events';
const DEFAULT_DATE_FROM = window.DEFAULT_DATE_FROM || '2022-01-01';
let knowledgeBaseLayer = null;
let clusterPopup = null;

function getKBEvents() {
  if (window._useServer && window._eventsCache) return window._eventsCache;
  try {
    const raw = localStorage.getItem(KNOWLEDGE_BASE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {}
  return [];
}

function normalizeEventDate(value) {
  if (!value || typeof value !== 'string') return '';
  var raw = value.trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  var m = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) return m[3] + '-' + m[2] + '-' + m[1];
  var d = new Date(raw);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return '';
}

function formatCategoryLabelForStats(name) {
  const esc = window.escapeHtml;
  if (!name) return '';
  // Разносим «Военные учения/База (НАТО/Россия)» по двум строкам
  function splitLabel(base) {
    let suffix = '';
    if (name.includes('НАТО')) suffix = 'НАТО';
    else if (name.includes('Россия')) suffix = 'Россия';
    if (suffix) {
      return esc(base) + '<br><span class="stat-label-sub">(' + esc(suffix) + ')</span>';
    }
    return esc(name);
  }

  if (name.indexOf('Военные учения') === 0) {
    return splitLabel('Военные учения');
  }
  return esc(name);
}

function isObjectCategory(name) {
  if (!name) return false;
  name = name.trim();
  return (
    name === 'База (Россия)' ||
    name === 'База (НАТО)' ||
    name.indexOf('Военная база') === 0 ||
    name === 'Инфраструктура'
  );
}

function normalizeBaseCategory(name) {
  if (!name) return null;
  name = name.trim();
  if (
    name === 'База (НАТО)' ||
    name === 'Военная база — НАТО'
  ) return 'База (НАТО)';
  if (
    name === 'База (Россия)' ||
    name === 'Военная база — Россия'
  ) return 'База (Россия)';
  return null;
}

function getCategoryIconType(label) {
  if (!window.EVENT_ICONS) return null;
  for (var key in window.EVENT_ICONS) {
    if (window.EVENT_ICONS[key].label === label) return key;
  }
  return null;
}

function updateStats() {
  const totalEl = document.getElementById('stat-total');
  const categoriesEl = document.getElementById('stats-categories');
  const basesEl = document.getElementById('stats-bases');
  if (!totalEl || !categoriesEl) return;
  const events = getKBEvents();
  const valid = events.filter(e => e.lat != null && e.lng != null);
  const validEventsOnly = valid.filter(e => !isObjectCategory(e.category));
  const filtered = applyFilters(validEventsOnly);
  totalEl.textContent = filtered.length;
  const forCategoryList = applyFilters(validEventsOnly, true);
  const byCategory = {};
  forCategoryList.forEach(e => {
    const cat = (e.category && e.category.trim()) || 'Без категории';
    byCategory[cat] = (byCategory[cat] || 0) + 1;
  });
  const categories = Object.entries(byCategory).filter(pair => pair[0] !== 'Без категории').sort((a, b) => a[0].localeCompare(b[0]));
  if (byCategory['Без категории']) categories.push(['Без категории', byCategory['Без категории']]);

  // Remove stale selected categories that no longer exist in data
  if (selectedCategories.size > 0) {
    const validNames = new Set(Object.keys(byCategory));
    selectedCategories.forEach(cat => { if (!validNames.has(cat)) selectedCategories.delete(cat); });
  }

  categoriesEl.innerHTML = categories.map(pair => {
    const name = pair[0], count = pair[1];
    const selected = selectedCategories.has(name);
    const cls = 'stat-box stat-box-category' + (selected ? ' stat-box-category-selected' : '');
    const iconType = getCategoryIconType(name);
    const iconHtml = (iconType && window.getEventIconHtml)
      ? '<span class="stat-category-icon">' + window.getEventIconHtml(iconType) + '</span>'
      : '';
    return '<button type="button" class="' + cls + '" data-category="' + window.escapeHtml(name) + '" title="' + window.escapeHtml(name) + ' — нажмите для фильтрации">' +
      iconHtml +
      '<span class="stat-category-text"><span class="stat-value">' + window.escapeHtml(String(count)) + '</span><span class="stat-label">' + formatCategoryLabelForStats(name) + '</span></span>' +
    '</button>';
  }).join('');

  categoriesEl.querySelectorAll('.stat-box-category').forEach(function(btn) {
    btn.addEventListener('click', function() {
      const cat = btn.getAttribute('data-category') || '';
      if (!cat) return;
      if (selectedCategories.has(cat)) selectedCategories.delete(cat);
      else selectedCategories.add(cat);
      updateStats();
      updateKnowledgeBaseMarkers();
    });
  });

  if (basesEl) {
    const baseCounts = {};
    valid.forEach(e => {
      const kind = normalizeBaseCategory(e.category);
      if (!kind) return;
      baseCounts[kind] = (baseCounts[kind] || 0) + 1;
    });
    const entries = Object.entries(baseCounts);
    if (!entries.length) {
      basesEl.innerHTML = '';
    } else {
      const htmlItems = entries.map(([name, count]) => {
        const iconType = getCategoryIconType(name);
        const iconHtml = (iconType && window.getEventIconHtml)
          ? '<span class="stat-category-icon">' + window.getEventIconHtml(iconType) + '</span>'
          : '';
        return '<div class="stat-box stat-box-base">' +
          iconHtml +
          '<span class="stat-category-text">' +
            '<span class="stat-value">' + window.escapeHtml(String(count)) + '</span>' +
            '<span class="stat-label">' + window.escapeHtml(name) + '</span>' +
          '</span>' +
        '</div>';
      }).join('');
      basesEl.innerHTML =
        '<div class="stats-bases-title">Военные базы</div>' +
        '<div class="stats-bases-list">' + htmlItems + '</div>';
    }
  }

  renderMonthlyChart();
}

function getFilterState() {
  const dateFromEl = document.getElementById('filter-date-from');
  const dateToEl = document.getElementById('filter-date-to');
  const categoryEl = document.getElementById('filter-category');
  const actorEl = document.getElementById('filter-actor');
  const searchEl = document.getElementById('filter-search');
  return {
    dateFrom: dateFromEl ? dateFromEl.value : DEFAULT_DATE_FROM,
    dateTo: dateToEl ? dateToEl.value : '',
    category: categoryEl ? categoryEl.value.trim() : '',
    actor: actorEl ? actorEl.value.trim() : '',
    search: searchEl ? searchEl.value.trim().toLowerCase() : ''
  };
}

function setDefaultDateTo() {
  const el = document.getElementById('filter-date-to');
  if (!el || el.value) return;
  const d = new Date();
  el.value = d.toISOString().slice(0, 10);
}

async function reloadEventsFromServer() {
  if (!window._useServer || !window.balticApi) return;
  try {
    window._eventsCache = await window.balticApi.getEvents();
  } catch (e) {
    window._eventsCache = [];
  }
  initTimeline(true);
  fillFilterOptions();
  updateStats();
  updateKnowledgeBaseMarkers();
}

function fillFilterOptions() {
  const events = getKBEvents();
  const categories = [...new Set(events.map(e => e.category).filter(Boolean))].sort();
  const actors = [...new Set(events.map(e => e.internationalActor).filter(Boolean))].sort();

  const catSelect = document.getElementById('filter-category');
  const actorSelect = document.getElementById('filter-actor');
  if (!catSelect || !actorSelect) return;
  const savedCat = catSelect.value;
  const savedActor = actorSelect.value;

  const esc = window.escapeHtml;
  catSelect.innerHTML = '<option value="">Категория (все)</option>' +
    categories.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  actorSelect.innerHTML = '<option value="">Международный актор (все)</option>' +
    actors.map(a => '<option value="' + esc(a) + '">' + esc(a) + '</option>').join('');

  if (savedCat && categories.includes(savedCat)) catSelect.value = savedCat;
  if (savedActor && actors.includes(savedActor)) actorSelect.value = savedActor;
}

function applyFilters(events, ignoreSelectedCategories) {
  const f = getFilterState();
  return events.filter(e => {
    if (e.lat == null || e.lng == null) return false;
    const isObject = isObjectCategory(e.category);
    const normDate = normalizeEventDate(e.date);
    if (!isObject && f.dateFrom && normDate) {
      const d = normDate;
      if (d < f.dateFrom) return false;
    }
    if (!isObject && f.dateTo && normDate) {
      const d = normDate;
      if (d > f.dateTo) return false;
    }
    if (f.category && e.category !== f.category) return false;
    if (selectedAlliance) {
      const list = ALLIANCE_ACTORS[selectedAlliance] || [];
      if (list.length) {
        const actors = (e.internationalActor || '').split(',').map(s => s.trim()).filter(Boolean);
        if (!actors.some(a => list.includes(a))) return false;
      }
    }
    if (!ignoreSelectedCategories && selectedCategories.size > 0) {
      const cat = (e.category && e.category.trim()) || 'Без категории';
      if (!selectedCategories.has(cat)) return false;
    }
    if (f.actor) {
      const actors = (e.internationalActor || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!actors.includes(f.actor)) return false;
    }
    if (f.search) {
      const text = [e.category, e.internationalActor, e.description].filter(Boolean).join(' ').toLowerCase();
      if (!text.includes(f.search)) return false;
    }
    return true;
  });
}

function formatEventPopup(e) {
  const esc = window.escapeHtml;
  const parts = [];
  const dateStart = normalizeEventDate(e.date);
  const dateEnd = normalizeEventDate(e.dateEnd);
  if (dateStart && dateEnd) {
    parts.push(
      '<strong>Период учений:</strong> ' +
      new Date(dateStart).toLocaleDateString('ru-RU') +
      ' — ' +
      new Date(dateEnd).toLocaleDateString('ru-RU')
    );
  } else if (dateStart) {
    parts.push('<strong>Дата:</strong> ' + new Date(dateStart).toLocaleDateString('ru-RU'));
  }
  if (e.category) parts.push('<strong>Категория:</strong> ' + esc(e.category));
  if (e.internationalActor) parts.push('<strong>Международный актор:</strong> ' + esc(e.internationalActor));
  if (e.description) parts.push('<strong>Описание:</strong> ' + esc(e.description));
  return parts.length ? parts.join('<br>') : '—';
}

function createEventMarker(e) {
  const color = e.color || '#0d2139';
  const iconType = e.iconType || 'default';
  let html;
  if (window.getEventIconHtml) {
    html = window.getEventIconHtml(iconType, color);
  } else {
    html = '<span class="event-marker-dot" style="background:' + color + ';border:2px solid #fff;border-radius:50%;width:20px;height:20px;display:block;box-shadow:0 1px 3px rgba(0,0,0,0.3)"></span>';
  }
  const icon = L.divIcon({
    className: 'kb-marker',
    html: html,
    iconSize: [40, 40],
    iconAnchor: [20, 20]
  });
  const marker = L.marker([e.lat, e.lng], { icon: icon });
  marker._eventData = e;
  const text = [e.category, e.description].filter(Boolean).join(': ');
  if (text) marker.bindTooltip(text, { permanent: false, direction: 'top' });
  marker.bindPopup(formatEventPopup(e), { maxWidth: 320 });
  return marker;
}

function buildClusterPopupContent(events, latlng) {
  const wrap = document.createElement('div');
  wrap.className = 'cluster-popup';
  const list = document.createElement('div');
  list.className = 'cluster-popup-list';

  // Сортировка: сверху новый, снизу старый (по дате по убыванию)
  const sorted = events.slice().sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db = b.date ? new Date(b.date).getTime() : 0;
    return db - da;
  });

  const popupIconSize = 48;
  sorted.forEach(function(e) {
    const item = document.createElement('div');
    item.className = 'cluster-popup-item';
    const iconHtml = window.getEventIconHtml ? window.getEventIconHtml(e.iconType || 'default', e.color || '#0d2139', popupIconSize) : '';
    item.innerHTML = '<span class="cluster-popup-item-icon">' + iconHtml + '</span><span class="cluster-popup-item-text">' + formatEventPopup(e) + '</span>';
    list.appendChild(item);
  });

  wrap.appendChild(list);
  return wrap;
}

function updateKnowledgeBaseMarkers() {
  if (knowledgeBaseLayer) {
    map.removeLayer(knowledgeBaseLayer);
    knowledgeBaseLayer = null;
  }
  if (clusterPopup) {
    map.closePopup();
    clusterPopup = null;
  }
  try {
    const events = getKBEvents();
    const valid = events.filter(e => e.lat != null && e.lng != null);
    const filtered = applyFilters(valid);
    if (filtered.length === 0) {
      updateStats();
      return;
    }

    const clusterGroup = L.markerClusterGroup({
      maxClusterRadius: 30,
      spiderfyOnMaxZoom: false,
      zoomToBoundsOnClick: false,
      disableClusteringAtZoom: 12,
      iconCreateFunction: function(cluster) {
        const count = cluster.getChildCount();
        return L.divIcon({
          html: '<span class="cluster-count">' + count + '</span>',
          className: 'kb-cluster',
          iconSize: L.point(40, 40),
          iconAnchor: L.point(20, 20)
        });
      }
    });

    clusterGroup.on('clusterclick', function(ev) {
      const markers = ev.layer.getAllChildMarkers();
      const eventsList = markers.map(m => m._eventData).filter(Boolean);
      if (eventsList.length === 0) return;
      const content = buildClusterPopupContent(eventsList, ev.latlng);
      const popup = L.popup({ maxWidth: 340 })
        .setLatLng(ev.latlng)
        .setContent(content)
        .openOn(map);
      clusterPopup = popup;
    });

    filtered.forEach(e => {
      clusterGroup.addLayer(createEventMarker(e));
    });
    map.addLayer(clusterGroup);
    knowledgeBaseLayer = clusterGroup;
  } catch (err) { /* ignore */ }
  updateStats();
}


function debounce(fn, ms) {
  let timer = null;
  return function() {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, arguments), ms);
  };
}

function initTimeline(forceReinit) {
  var tlFrom = document.getElementById('tl-from');
  var tlTo = document.getElementById('tl-to');
  var tlFill = document.getElementById('tl-fill');
  var tlFromLabel = document.getElementById('tl-from-label');
  var tlToLabel = document.getElementById('tl-to-label');
  var tlTicks = document.getElementById('tl-ticks');
  if (!tlFrom || !tlTo) return;
  if (forceReinit) {
    tlFrom._tlInitialized = false;
    tlFrom.replaceWith(tlFrom.cloneNode(true));
    tlTo.replaceWith(tlTo.cloneNode(true));
    tlFrom = document.getElementById('tl-from');
    tlTo = document.getElementById('tl-to');
  }
  if (tlFrom._tlInitialized) return;
  tlFrom._tlInitialized = true;

  var events = getKBEvents();
  var dates = events
    .map(function(e) { return normalizeEventDate(e.date); })
    .filter(Boolean)
    .sort();
  if (!dates.length) return;

  var minDate = dates[0];
  var maxDate = dates[dates.length - 1];
  var minTime = new Date(minDate).getTime();
  var maxTime = new Date(maxDate).getTime();
  var range = maxTime - minTime || 1;

  if (tlTicks) {
    var tlMonthNames = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
    var ticksHtml = '';
    var cur = new Date(minDate.slice(0, 7) + '-01');
    var endTick = new Date(maxDate.slice(0, 7) + '-01');
    while (cur <= endTick) {
      var t = cur.getTime();
      var pct = Math.max(0, Math.min(100, (t - minTime) / range * 100));
      var mo = cur.getMonth();
      var yy = String(cur.getFullYear()).slice(2);
      var isJanTick = mo === 0;
      var monthText = tlMonthNames[mo] + (isJanTick ? "'" + yy : '');
      ticksHtml += '<span class="tl-tick tl-tick-month" style="left:' + pct.toFixed(2) + '%">' + monthText + '</span>';
      cur.setMonth(cur.getMonth() + 1);
    }
    tlTicks.innerHTML = ticksHtml;
  }

  function getDateAtPos(val) {
    var t = minTime + (val / 1000) * range;
    return new Date(t).toISOString().slice(0, 10);
  }

  function formatMonthLabel(d) {
    return d.slice(5, 7) + '.' + d.slice(0, 4);
  }

  function updateFill() {
    var from = parseInt(tlFrom.value);
    var to = parseInt(tlTo.value);
    if (tlFill) {
      tlFill.style.left = (from / 10) + '%';
      tlFill.style.right = ((1000 - to) / 10) + '%';
    }
    var dateFrom = getDateAtPos(from);
    var dateTo = getDateAtPos(to);
    if (tlFromLabel) tlFromLabel.textContent = formatMonthLabel(dateFrom);
    if (tlToLabel) tlToLabel.textContent = formatMonthLabel(dateTo);
    var df = document.getElementById('filter-date-from');
    var dt = document.getElementById('filter-date-to');
    if (df) df.value = dateFrom;
    if (dt) dt.value = dateTo;
  }

  window._tlUpdateFill = updateFill;

  var debouncedUpdate = debounce(function() {
    updateKnowledgeBaseMarkers();
    updateStats();
  }, 200);

  tlFrom.addEventListener('input', function() {
    if (parseInt(tlFrom.value) > parseInt(tlTo.value)) tlTo.value = tlFrom.value;
    updateFill();
    debouncedUpdate();
  });

  tlTo.addEventListener('input', function() {
    if (parseInt(tlTo.value) < parseInt(tlFrom.value)) tlFrom.value = tlTo.value;
    updateFill();
    debouncedUpdate();
  });

  // Default view: show last ~12 months instead of full history
  var oneYearMs = 365 * 24 * 60 * 60 * 1000;
  var showFromTime = maxTime - oneYearMs;
  var initFrom = Math.max(0, Math.min(950, Math.round((showFromTime - minTime) / range * 1000)));
  tlFrom.value = initFrom;
  tlTo.value = 1000;
  updateFill();

  updateKnowledgeBaseMarkers();
  updateStats();
}

function renderMonthlyChart() {
  var chartEl = document.getElementById('monthly-chart');
  if (!chartEl) return;

  var allEvents = getKBEvents().filter(function(e) {
    return normalizeEventDate(e.date) && e.lat != null && e.lng != null && !isObjectCategory(e.category);
  });
  var f = getFilterState();

  // Apply category/actor/search filters but NOT date range (chart shows full time span)
  var filtered = allEvents.filter(function(e) {
    if (f.category && e.category !== f.category) return false;
    if (selectedAlliance) {
      var list = ALLIANCE_ACTORS[selectedAlliance] || [];
      if (list.length) {
        var actors = (e.internationalActor || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean);
        if (!actors.some(function(a) { return list.indexOf(a) !== -1; })) return false;
      }
    }
    if (selectedCategories.size > 0) {
      var cat = (e.category && e.category.trim()) || 'Без категории';
      if (!selectedCategories.has(cat)) return false;
    }
    if (f.actor) {
      var actors2 = (e.internationalActor || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean);
      if (actors2.indexOf(f.actor) === -1) return false;
    }
    if (f.search) {
      var text = [e.category, e.internationalActor, e.description].filter(Boolean).join(' ').toLowerCase();
      if (text.indexOf(f.search) === -1) return false;
    }
    return true;
  });

  if (!filtered.length) {
    chartEl.innerHTML = '<div class="chart-no-data">Нет данных</div>';
    return;
  }

  var byMonth = {};
  filtered.forEach(function(e) {
    var d = normalizeEventDate(e.date);
    if (!d) return;
    var m = d.slice(0, 7);
    byMonth[m] = (byMonth[m] || 0) + 1;
  });

  var months = Object.keys(byMonth).sort();
  var firstMonth = months[0];
  var lastMonth = months[months.length - 1];

  var allMonths = [];
  var cur = new Date(firstMonth + '-01');
  var end = new Date(lastMonth + '-01');
  while (cur <= end) {
    var key = cur.toISOString().slice(0, 7);
    allMonths.push({ key: key, count: byMonth[key] || 0 });
    cur.setMonth(cur.getMonth() + 1);
  }

  var maxCount = Math.max.apply(null, allMonths.map(function(m) { return m.count; }));
  if (!maxCount) maxCount = 1;

  var peakEl = document.getElementById('monthly-chart-peak');
  if (peakEl) peakEl.textContent = maxCount > 0 ? 'пик: ' + maxCount : '';

  var monthNames = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  var html = allMonths.map(function(m) {
    var barPx = m.count === 0 ? 2 : Math.max(3, Math.round(m.count / maxCount * 58));
    var mm = m.key.slice(5);
    var mmIdx = parseInt(mm, 10) - 1;
    var yy = m.key.slice(2, 4);
    var isJan = mm === '01';
    var isFirst = m.key === allMonths[0].key;
    var showYear = isJan || isFirst;
    var monthLabel = monthNames[mmIdx] || mm;
    var title = monthLabel + ' 20' + yy + ': ' + m.count + (m.count === 1 ? ' событие' : m.count < 5 ? ' события' : ' событий');
    var colClass = 'chart-col' + (isJan && !isFirst ? ' chart-col-jan' : '') + (m.count === 0 ? ' chart-col-zero' : '');
    var dataCount = m.count > 0 ? ' data-count="' + m.count + '"' : '';
    return '<div class="' + colClass + '" title="' + title + '">' +
      '<div class="chart-col-bar" style="height:' + barPx + 'px"' + dataCount + '></div>' +
      '<div class="chart-col-label">' + monthLabel +
        (showYear ? '<span class="chart-col-year">\''+yy+'</span>' : '') +
      '</div>' +
    '</div>';
  }).join('');

  chartEl.innerHTML = html;
}

function initFilters() {
  setDefaultDateTo();
  fillFilterOptions();
  updateStats();
  updateKnowledgeBaseMarkers();
  function onFilterChange() {
    updateKnowledgeBaseMarkers();
  }
  document.getElementById('filter-category').addEventListener('change', onFilterChange);
  document.getElementById('filter-actor').addEventListener('change', onFilterChange);
  document.getElementById('filter-date-from').addEventListener('change', onFilterChange);
  document.getElementById('filter-date-to').addEventListener('change', onFilterChange);
  const searchEl = document.getElementById('filter-search');
  if (searchEl) searchEl.addEventListener('input', debounce(onFilterChange, 300));

  const refreshBtn = document.querySelector('.btn-refresh');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      await reloadEventsFromServer();
      if (typeof initNewsFeed === 'function') initNewsFeed();
    });
  }

  initAllianceFilters();
  initTimeline();
  reloadEventsFromServer();
}

function initAllianceFilters() {
  const allianceButtons = document.querySelectorAll('.country-alliance-badge[data-alliance]');
  allianceButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-alliance');
      if (!id) return;
      selectedAlliance = selectedAlliance === id ? null : id;
      document.querySelectorAll('.country-alliance-badge-active').forEach(el => el.classList.remove('country-alliance-badge-active'));
      if (selectedAlliance) btn.classList.add('country-alliance-badge-active');
      updateStats();
      updateKnowledgeBaseMarkers();
    });
  });
}

map.whenReady(function() {
  (async function() {
    if (window._authReady) await window._authReady;
    if (window._useServer && window.balticApi) {
      try {
        window._eventsCache = await window.balticApi.getEvents();
      } catch (e) {
        window._eventsCache = [];
      }
    }
    initFilters();
  })();
});

window.addEventListener('storage', () => {
  fillFilterOptions();
  updateStats();
  updateKnowledgeBaseMarkers();
});

const TELEGRAM_CHANNEL_KEY = window.TELEGRAM_CHANNEL_KEY || 'baltic_telegram_channel';
const TELEGRAM_RSS_KEY = window.TELEGRAM_RSS_KEY || 'baltic_telegram_rss';
const TELEGRAM_FEED_HIDDEN_KEY = window.TELEGRAM_FEED_HIDDEN_KEY || 'baltic_telegram_feed_hidden';
const CORS_PROXY = 'https://api.allorigins.win/raw?url=';

function getHiddenFeedLinks() {
  if (window._useServer && window._settingsCache) return window._settingsCache.feedHidden || [];
  try {
    const raw = localStorage.getItem(TELEGRAM_FEED_HIDDEN_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {}
  return [];
}

function getFeedChannelAndRss() {
  if (window._useServer && window._settingsCache) {
    return {
      channel: window._settingsCache.telegramChannel || '',
      rssUrl: window._settingsCache.telegramRss || ''
    };
  }
  return {
    channel: localStorage.getItem(TELEGRAM_CHANNEL_KEY) || '',
    rssUrl: localStorage.getItem(TELEGRAM_RSS_KEY) || ''
  };
}

function initNewsFeed() {
  const empty = document.getElementById('news-feed-empty');
  const linkWrap = document.getElementById('news-feed-link-wrap');
  const channelLink = document.getElementById('news-feed-channel-link');
  const rssWrap = document.getElementById('news-feed-rss-wrap');
  const rssList = document.getElementById('news-feed-rss-list');
  const rssLoading = document.getElementById('news-feed-rss-loading');
  const rssError = document.getElementById('news-feed-rss-error');
  if (!empty) return;

  const cr = getFeedChannelAndRss();
  const channel = cr.channel;
  const rssUrl = cr.rssUrl;

  empty.classList.toggle('hidden', !!(channel || rssUrl));
  if (linkWrap) linkWrap.classList.toggle('hidden', !channel);
  if (channelLink && channel) {
    channelLink.href = 'https://t.me/s/' + channel;
    channelLink.textContent = 'Открыть канал в Telegram';
  }

  if (rssWrap) rssWrap.classList.toggle('hidden', !rssUrl);
  if (!rssUrl) return;

  if (rssList) rssList.innerHTML = '';
  if (rssLoading) rssLoading.classList.remove('hidden');
  if (rssError) { rssError.classList.add('hidden'); rssError.textContent = ''; }

  const hidden = getHiddenFeedLinks();
  fetch(CORS_PROXY + encodeURIComponent(rssUrl))
    .then(r => r.text())
    .then(text => {
      const items = parseRss(text).filter(it => !hidden.includes(it.link));
      if (rssLoading) rssLoading.classList.add('hidden');
      if (!rssList) return;
      if (!items.length) {
        if (rssError) { rssError.textContent = 'В ленте нет записей.'; rssError.classList.remove('hidden'); }
        return;
      }
      const esc = window.escapeHtml;
      rssList.innerHTML = items.slice(0, 15).map(it => (
        '<a href="' + esc(it.link) + '" target="_blank" rel="noopener" class="news-feed-rss-item">' +
          '<span class="news-feed-rss-title">' + esc(it.title) + '</span>' +
          (it.date ? '<span class="news-feed-rss-date">' + esc(it.date) + '</span>' : '') +
        '</a>'
      )).join('');
    })
    .catch(() => {
      if (rssLoading) rssLoading.classList.add('hidden');
      if (rssError) { rssError.textContent = 'Не удалось загрузить ленту. Проверьте RSS-ссылку в Настройках.'; rssError.classList.remove('hidden'); }
    });
}

function parseRss(xmlStr) {
  const items = [];
  try {
    const doc = new DOMParser().parseFromString(xmlStr, 'text/xml');
    const list = doc.querySelectorAll('item');
    const fallback = doc.querySelectorAll('entry');
    const nodes = list.length ? list : fallback;
    nodes.forEach(node => {
      const title = node.querySelector('title');
      const link = node.querySelector('link');
      const pubDate = node.querySelector('pubDate');
      const updated = node.querySelector('updated');
      let href = link ? (link.getAttribute('href') || link.textContent || '').trim() : '';
      if (!href && link) href = link.textContent || '';
      const dateEl = pubDate || updated;
      let dateStr = '';
      if (dateEl && dateEl.textContent) {
        const d = new Date(dateEl.textContent);
        if (!isNaN(d.getTime())) dateStr = d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      items.push({
        title: (title && title.textContent) ? title.textContent.trim() : 'Без названия',
        link: href || '#',
        date: dateStr
      });
    });
  } catch (e) {}
  return items;
}

document.addEventListener('DOMContentLoaded', async function() {
  if (window._authReady) await window._authReady;
  if (window._useServer && window.balticApi) {
    try {
      window._settingsCache = await window.balticApi.getSettings();
      if (!window._settingsCache) window._settingsCache = {};
    } catch (e) {
      window._settingsCache = {};
    }
  }
  initNewsFeed();
});

document.querySelector('.btn-reset').addEventListener('click', () => {
  selectedCategories.clear();
  const searchEl = document.getElementById('filter-search');
  if (searchEl) searchEl.value = '';
  const cat = document.getElementById('filter-category');
  const actor = document.getElementById('filter-actor');
  if (cat) cat.selectedIndex = 0;
  if (actor) actor.selectedIndex = 0;
  const tlFrom = document.getElementById('tl-from');
  const tlTo = document.getElementById('tl-to');
  if (tlFrom) tlFrom.value = 0;
  if (tlTo) tlTo.value = 1000;
  if (window._tlUpdateFill) window._tlUpdateFill();
  else {
    const dateFrom = document.getElementById('filter-date-from');
    const dateTo = document.getElementById('filter-date-to');
    if (dateFrom) dateFrom.value = DEFAULT_DATE_FROM;
    if (dateTo) dateTo.value = new Date().toISOString().slice(0, 10);
  }
  updateStats();
  updateKnowledgeBaseMarkers();
});

(function initCountryPopup() {
  // Вместо всплывающего окна используем страны как быстрый фильтр по международному актору
  function setActorFilterFromCountry(countryName) {
    if (!countryName) return;
    const actorSelect = document.getElementById('filter-actor');
    if (actorSelect) {
      const options = Array.from(actorSelect.options);
      const existing = options.find(o => o.value === countryName);
      if (!existing) {
        const opt = new Option(countryName, countryName);
        actorSelect.add(opt);
      }
      actorSelect.value = countryName;
    }
    // сбрасываем выбранный альянс, чтобы не мешал ручному выбору
    selectedAlliance = null;
    document.querySelectorAll('.country-alliance-badge-active').forEach(el => el.classList.remove('country-alliance-badge-active'));
    updateStats();
    updateKnowledgeBaseMarkers();
  }

  document.querySelectorAll('.country-popup-trigger').forEach(btn => {
    btn.addEventListener('click', () => setActorFilterFromCountry(btn.getAttribute('data-country') || ''));
  });
})();
