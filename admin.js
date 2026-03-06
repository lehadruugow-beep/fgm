const MAP_SETTINGS_KEY = 'balticMapSettings';

function loadMapSettings() {
  try {
    const saved = localStorage.getItem(MAP_SETTINGS_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      if (data.center && data.zoom != null) return data;
    }
  } catch (e) {}
  return { center: [56.2, 19.5], zoom: 6 };
}

const savedSettings = loadMapSettings();
const BALTIC_BOUNDS = L.latLngBounds([51, 5], [61.5, 33]);

const map = L.map('admin-map', {
  center: savedSettings.center,
  zoom: savedSettings.zoom,
  minZoom: 4,
  maxZoom: 12,
  maxBounds: BALTIC_BOUNDS,
  maxBoundsViscosity: 1.0,
  zoomControl: false
});

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

L.control.zoom({ position: 'topleft' }).addTo(map);

function updateInfo() {
  const c = map.getCenter();
  document.getElementById('info-center').textContent = `${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`;
  document.getElementById('info-zoom').textContent = map.getZoom();
}

map.on('moveend', updateInfo);
map.on('zoomend', updateInfo);
updateInfo();

document.getElementById('btn-save').addEventListener('click', () => {
  const settings = { center: map.getCenter(), zoom: map.getZoom() };
  localStorage.setItem(MAP_SETTINGS_KEY, JSON.stringify({
    center: [settings.center.lat, settings.center.lng],
    zoom: settings.zoom
  }));
  const btn = document.getElementById('btn-save');
  btn.textContent = 'Сохранено!';
  btn.classList.add('success');
  setTimeout(() => {
    btn.textContent = 'Сохранить настройки карты';
    btn.classList.remove('success');
  }, 2000);
});
