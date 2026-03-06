const TELEGRAM_CHANNEL_KEY = window.TELEGRAM_CHANNEL_KEY || 'baltic_telegram_channel';
const TELEGRAM_RSS_KEY = window.TELEGRAM_RSS_KEY || 'baltic_telegram_rss';
const TELEGRAM_FEED_HIDDEN_KEY = window.TELEGRAM_FEED_HIDDEN_KEY || 'baltic_telegram_feed_hidden';
const EVENTS_STORAGE_KEY = window.KNOWLEDGE_BASE_KEY || 'baltic_knowledge_base_events';
const CORS_PROXY = 'https://api.allorigins.win/raw?url=';

function parseTelegramChannel(input) {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim().replace(/^https?:\/\//, '').replace(/^www\./, '');
  let match = s.match(/t\.me\/s\/([a-zA-Z0-9_]+)/);
  if (match) return match[1];
  match = s.match(/t\.me\/([a-zA-Z0-9_]+)/);
  if (match) return match[1];
  match = s.match(/^@?([a-zA-Z0-9_]+)$/);
  if (match) return match[1];
  return null;
}

function getSavedChannel() {
  if (window._useServer && window._settingsCache) return window._settingsCache.telegramChannel || '';
  try {
    return localStorage.getItem(TELEGRAM_CHANNEL_KEY) || '';
  } catch (e) {}
  return '';
}

function getSavedRss() {
  if (window._useServer && window._settingsCache) return window._settingsCache.telegramRss || '';
  try {
    return localStorage.getItem(TELEGRAM_RSS_KEY) || '';
  } catch (e) {}
  return '';
}

function getHiddenFeedLinks() {
  if (window._useServer && window._settingsCache) return window._settingsCache.feedHidden || [];
  try {
    var raw = localStorage.getItem(TELEGRAM_FEED_HIDDEN_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {}
  return [];
}

function setHiddenFeedLinks(links) {
  if (window._useServer && window.balticApi) {
    window._settingsCache = window._settingsCache || {};
    window._settingsCache.feedHidden = links;
    window.balticApi.saveSettings(window._settingsCache).catch(function() {});
    return;
  }
  try {
    localStorage.setItem(TELEGRAM_FEED_HIDDEN_KEY, JSON.stringify(links));
  } catch (e) {}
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

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function updateCurrentLabel() {
  const el = document.getElementById('settings-current');
  if (!el) return;
  const ch = getSavedChannel();
  const rss = getSavedRss();
  const parts = [];
  if (ch) parts.push('Канал: ' + ch);
  if (rss) parts.push('RSS подключён');
  el.textContent = parts.length ? parts.join('. ') : 'Канал не подключён.';
  el.classList.toggle('settings-current-empty', !ch && !rss);
}

document.addEventListener('DOMContentLoaded', async function() {
  if (window._authReady) await window._authReady;
  if (typeof getIsAdmin === 'function' && !getIsAdmin()) {
    window.location.replace('index.html');
    return;
  }

  if (window._useServer && window.balticApi) {
    try {
      window._settingsCache = await window.balticApi.getSettings();
      if (!window._settingsCache) window._settingsCache = {};
    } catch (e) {
      window._settingsCache = {};
    }
  }

  var exportBtn = document.getElementById('btn-settings-export');
  var importBtn = document.getElementById('btn-settings-import');
  var importFile = document.getElementById('settings-import-file');
  if (exportBtn) {
    exportBtn.addEventListener('click', function() {
      (async function() {
        try {
          var data = window._useServer && window.balticApi
            ? await window.balticApi.getEvents()
            : (function() {
                try {
                  var raw = localStorage.getItem(EVENTS_STORAGE_KEY);
                  return raw ? JSON.parse(raw) : [];
                } catch (e) { return []; }
              })();
          var json = JSON.stringify(data, null, 2);
          var blob = new Blob([json], { type: 'application/json' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'baltic_events_' + new Date().toISOString().slice(0, 10) + '.json';
          a.click();
          URL.revokeObjectURL(url);
        } catch (e) {
          alert('Не удалось выгрузить данные.');
        }
      })();
    });
  }
  if (importBtn && importFile) {
    importBtn.addEventListener('click', function() { importFile.click(); });
    importFile.addEventListener('change', function() {
      var file = importFile.files && importFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function() {
        try {
          var data = JSON.parse(reader.result);
          if (!Array.isArray(data)) { alert('В файле должен быть массив событий.'); return; }
          if (window._useServer && window.balticApi) {
            window.balticApi.importEvents(data).then(function(res) {
              if (res && res.error) {
                alert(res.error);
                return;
              }
              alert('Данные загружены. Обновите страницу «База знаний» или карту.');
              importFile.value = '';
            }).catch(function() { alert('Ошибка при загрузке данных.'); });
            return;
          }
          localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(data));
          alert('Данные загружены. Обновите страницу «База знаний» или карту.');
          importFile.value = '';
        } catch (e) {
          alert('Неверный формат файла.');
        }
      };
      reader.readAsText(file, 'UTF-8');
    });
  }

  var input = document.getElementById('telegram-channel-input');
  var rssInput = document.getElementById('telegram-rss-input');
  var btn = document.getElementById('btn-save-channel');
  if (input) input.value = getSavedChannel();
  if (rssInput) rssInput.value = getSavedRss();
  updateCurrentLabel();

  function save() {
    var channel = parseTelegramChannel(input ? input.value : '');
    var rss = (rssInput && rssInput.value) ? rssInput.value.trim() : '';
    if (window._useServer && window.balticApi) {
      window._settingsCache = window._settingsCache || {};
      window._settingsCache.telegramChannel = channel || '';
      window._settingsCache.telegramRss = rss || '';
      window.balticApi.saveSettings(window._settingsCache).then(function() {
        updateCurrentLabel();
        if (input && channel) input.value = channel;
        if (btn) { btn.textContent = 'Сохранено'; setTimeout(function() { btn.textContent = 'Сохранить'; }, 2000); }
        toggleFeedManageVisibility();
        if (getSavedRss()) loadAndRenderFeed();
      }).catch(function() { alert('Не удалось сохранить.'); });
      if (input && !channel && input.value.trim()) {
        alert('Укажите корректное имя канала (например: @channel или channel).');
      }
      return;
    }
    try {
      if (channel) localStorage.setItem(TELEGRAM_CHANNEL_KEY, channel);
      else localStorage.removeItem(TELEGRAM_CHANNEL_KEY);
      if (rss) localStorage.setItem(TELEGRAM_RSS_KEY, rss);
      else localStorage.removeItem(TELEGRAM_RSS_KEY);
      updateCurrentLabel();
      if (input && channel) input.value = channel;
      if (btn) {
        btn.textContent = 'Сохранено';
        setTimeout(function() { btn.textContent = 'Сохранить'; }, 2000);
      }
      toggleFeedManageVisibility();
      if (getSavedRss()) loadAndRenderFeed();
    } catch (e) {
      alert('Не удалось сохранить.');
    }
    if (input && !channel && input.value.trim()) {
      alert('Укажите корректное имя канала (например: @channel или channel).');
    }
  }

  if (btn) btn.addEventListener('click', save);
  if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });

  // Управление лентой: скрытие сообщений
  const noRssEl = document.getElementById('feed-manage-no-rss');
  const contentEl = document.getElementById('feed-manage-content');
  const btnLoad = document.getElementById('btn-load-feed');
  const visibleList = document.getElementById('feed-visible-list');
  const hiddenList = document.getElementById('feed-hidden-list');
  const visibleEmpty = document.getElementById('feed-visible-empty');
  const hiddenEmpty = document.getElementById('feed-hidden-empty');

  function toggleFeedManageVisibility() {
    const rss = getSavedRss();
    if (noRssEl) noRssEl.classList.toggle('hidden', !!rss);
    if (contentEl) contentEl.classList.toggle('hidden', !rss);
  }

  function renderFeedLists(items) {
    const hidden = getHiddenFeedLinks();
    const visible = items.filter(it => !hidden.includes(it.link));
    const hiddenItems = items.filter(it => hidden.includes(it.link));

    if (visibleList) {
      visibleList.innerHTML = visible.slice(0, 30).map(it =>
        '<li class="feed-manage-item">' +
          '<span class="feed-manage-item-title">' + escapeHtml(it.title) + '</span>' +
          (it.date ? '<span class="feed-manage-item-date">' + escapeHtml(it.date) + '</span>' : '') +
          '<button type="button" class="btn-feed-hide" data-link="' + escapeHtml(it.link) + '">Скрыть</button>' +
        '</li>'
      ).join('');
    }
    if (visibleEmpty) visibleEmpty.classList.toggle('hidden', visible.length > 0);

    if (hiddenList) {
      hiddenList.innerHTML = hiddenItems.map(it =>
        '<li class="feed-manage-item">' +
          '<span class="feed-manage-item-title">' + escapeHtml(it.title) + '</span>' +
          (it.date ? '<span class="feed-manage-item-date">' + escapeHtml(it.date) + '</span>' : '') +
          '<button type="button" class="btn-feed-show" data-link="' + escapeHtml(it.link) + '">Показать снова</button>' +
        '</li>'
      ).join('');
    }
    if (hiddenEmpty) hiddenEmpty.classList.toggle('hidden', hiddenItems.length > 0);

    visibleList && visibleList.querySelectorAll('.btn-feed-hide').forEach(btn => {
      btn.addEventListener('click', () => {
        const link = btn.getAttribute('data-link');
        if (!link) return;
        const arr = getHiddenFeedLinks();
        if (!arr.includes(link)) arr.push(link);
        setHiddenFeedLinks(arr);
        loadAndRenderFeed();
      });
    });
    hiddenList && hiddenList.querySelectorAll('.btn-feed-show').forEach(btn => {
      btn.addEventListener('click', () => {
        const link = btn.getAttribute('data-link');
        if (!link) return;
        setHiddenFeedLinks(getHiddenFeedLinks().filter(l => l !== link));
        loadAndRenderFeed();
      });
    });
  }

  function loadAndRenderFeed() {
    const rssUrl = getSavedRss();
    if (!rssUrl || !visibleList) return;
    visibleList.innerHTML = '';
    if (hiddenList) hiddenList.innerHTML = '';
    if (visibleEmpty) visibleEmpty.classList.remove('hidden');
    if (hiddenEmpty) hiddenEmpty.classList.remove('hidden');
    fetch(CORS_PROXY + encodeURIComponent(rssUrl))
      .then(r => r.text())
      .then(text => {
        const items = parseRss(text);
        renderFeedLists(items);
      })
      .catch(() => {
        if (visibleEmpty) { visibleEmpty.textContent = 'Не удалось загрузить ленту.'; visibleEmpty.classList.remove('hidden'); }
      });
  }

  toggleFeedManageVisibility();
  if (btnLoad) btnLoad.addEventListener('click', loadAndRenderFeed);
  if (getSavedRss()) loadAndRenderFeed();
});
