/**
 * Общие утилиты и константы для сайта «Балтийский регион».
 * Подключать первым перед api.js, auth.js и остальными скриптами.
 */
(function() {
  'use strict';

  function escapeHtml(s) {
    if (s == null) return '';
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  window.escapeHtml = escapeHtml;

  // Стартовый центр карты смещён севернее.
  window.MAP_CENTER = [60.2, 22];
  // Расширяем северную границу, чтобы верх карты показывал более северные области.
  window.BALTIC_BOUNDS_ARRAY = [[50.5, 4], [66, 35]];
  // Все южнее этой широты закрашивается белым слоем.
  // Линия проходит в районе Харькова (чуть выше города).
  window.MAP_WHITE_MASK_SOUTH_LAT = 50.1;

  window.KNOWLEDGE_BASE_KEY = 'baltic_knowledge_base_events';
  window.TELEGRAM_CHANNEL_KEY = 'baltic_telegram_channel';
  window.TELEGRAM_RSS_KEY = 'baltic_telegram_rss';
  window.TELEGRAM_FEED_HIDDEN_KEY = 'baltic_telegram_feed_hidden';
  window.MAP_SETTINGS_KEY = 'balticMapSettings';

  window.DEFAULT_DATE_FROM = '2022-01-01';

  window.COUNTRY_DESCRIPTIONS = {
    'Россия': 'Крупнейшее государство Балтийского региона. Участник региональных организаций и диалогов.',
    'Швеция': 'Королевство Швеция — член ЕС, один из ключевых акторов региона.',
    'Норвегия': 'Королевство Норвегия — член НАТО, важный энергетический партнёр.',
    'Финляндия': 'Финляндская Республика — член ЕС, граничит с Россией.',
    'Эстония': 'Эстонская Республика — член ЕС и НАТО с 2004 года.',
    'Латвия': 'Латвийская Республика — член ЕС и НАТО с 2004 года.',
    'Литва': 'Литовская Республика — член ЕС и НАТО с 2004 года.',
    'Польша': 'Республика Польша — член ЕС и НАТО, крупный партнёр региона.',
    'Дания': 'Королевство Дания — член ЕС и НАТО, контролирует проливы.',
    'Германия': 'Федеративная Республика Германия — ключевой актор ЕС и НАТО в регионе.',
    'Беларусь': 'Республика Беларусь — партнёр России, участник региональных процессов.'
  };

  function getFocusables(container) {
    const selector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter(function(el) {
      return !el.disabled && el.offsetParent !== null;
    });
  }

  function trapFocus(e, modal) {
    if (e.key !== 'Tab' || !modal || !modal.classList.contains('modal-open')) return;
    const focusables = getFocusables(modal);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function getCurrentNavKey() {
    var path = (window.location.pathname || '').toLowerCase();
    if (path.endsWith('/database.html') || path.endsWith('\\database.html') || path.endsWith('database.html')) return 'database';
    if (path.endsWith('/settings.html') || path.endsWith('\\settings.html') || path.endsWith('settings.html')) return 'settings';
    return 'map';
  }

  function syncHeaderActiveNav() {
    var key = getCurrentNavKey();
    document.querySelectorAll('.header-nav .nav-link[data-nav]').forEach(function(link) {
      link.classList.toggle('active', link.getAttribute('data-nav') === key);
    });
  }

  window.syncHeaderActiveNav = syncHeaderActiveNav;

  document.addEventListener('DOMContentLoaded', function() {
    syncHeaderActiveNav();
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        const modal = document.querySelector('.modal.modal-open');
        if (modal) {
          const backdrop = modal.querySelector('.modal-backdrop');
          if (backdrop) backdrop.click();
        }
        const countryPopup = document.getElementById('country-popup');
        if (countryPopup && countryPopup.classList.contains('country-popup-open')) {
          countryPopup.classList.add('hidden');
          countryPopup.classList.remove('country-popup-open');
        }
      }
    });

    document.querySelectorAll('.modal').forEach(function(modal) {
      modal.addEventListener('keydown', function(e) {
        trapFocus(e, modal);
      });
    });
  });
})();
