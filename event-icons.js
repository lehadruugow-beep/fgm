/**
 * Значки событий на карте — SVG-файлы в круглых цветных бейджах.
 * Единый дизайн: 36px круг с белой иконкой внутри, цвет фона — по типу события.
 * Синий = НАТО, красный = Россия, другие цвета — по смыслу.
 */
(function() {
  'use strict';

  // SVG-файлы из папки icons/ для каждого типа иконки
  var ICON_FILES = {
    military_exercises_blue: 'ev-soldier.svg',   // Солдат с автоматом
    military_exercises_red:  'ev-soldier.svg',
    military_base_blue:      'ev-base.svg',       // База с колючей проволокой
    military_base_red:       'ev-base.svg',
    tanker_interception:     'ev-tanker.svg',     // Танкер за решёткой
    drones:                  'ev-drone.svg',      // Военный БПЛА
    airspace_violation:      'ev-jet.svg',        // Истребитель
    border_reinforcement:    'ev-wall.svg',       // Кирпичная стена
    infrastructure:          'ev-oil.svg',        // Капля с молнией
    sabotage:                'ev-explosion.svg'   // Взрыв — диверсия
  };

  // Цвета фона бейджа
  var BADGE_COLORS = {
    military_exercises_blue: '#1e5a9e',   // НАТО — синий
    military_exercises_red:  '#c53030',   // Россия — красный
    military_base_blue:      '#1e5a9e',
    military_base_red:       '#c53030',
    tanker_interception:     '#0d4a6e',   // Морской — тёмно-синий
    drones:                  '#5b3fa6',   // БПЛА — фиолетовый
    airspace_violation:      '#006994',   // Авиация — голубой
    border_reinforcement:    '#2d6a4f',   // Граница — зелёный
    infrastructure:          '#b45309',   // Инфраструктура — янтарный
    sabotage:                '#b91c1c',   // Диверсия — тёмно-красный
    default:                 '#374151'
  };

  var ICONS = {
    military_exercises_blue: { label: 'Военные учения — НАТО',                  color: '#1e5a9e' },
    military_exercises_red:  { label: 'Военные учения — Россия',                color: '#c53030' },
    military_base_blue:      { label: 'База (НАТО)',                            color: '#1e5a9e' },
    military_base_red:       { label: 'База (Россия)',                          color: '#c53030' },
    tanker_interception:     { label: 'Перехват танкеров',                      color: '#0d4a6e' },
    drones:                  { label: 'Дроны',                                  color: '#5b3fa6' },
    airspace_violation:      { label: 'Нарушение воздушного пространства',      color: '#006994' },
    border_reinforcement:    { label: 'Укрепление границ',                      color: '#2d6a4f' },
    infrastructure:          { label: 'Инфраструктура',                         color: '#b45309' },
    sabotage:                { label: 'Диверсия',                               color: '#b91c1c' },
    default:                 { label: 'Событие',                                color: '#374151' }
  };

  /**
   * Генерирует HTML круглого цветного бейджа с SVG-иконкой.
   */
  function getIconHtml(iconType) {
    var bgColor = BADGE_COLORS[iconType] || BADGE_COLORS.default;
    var imgFile = ICON_FILES[iconType];

    if (!imgFile) {
      return '<span class="event-marker-dot" style="background:' + bgColor +
             ';border:2.5px solid #fff;border-radius:50%;width:20px;height:20px;' +
             'display:block;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></span>';
    }

    return '<span class="event-marker-badge" style="background:' + bgColor + ';">' +
      '<img src="icons/' + imgFile + '" width="20" height="20" alt="" loading="lazy">' +
      '</span>';
  }

  window.EVENT_ICONS = ICONS;
  window.getEventIconHtml = getIconHtml;
})();
