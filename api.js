/**
 * Клиент API для работы с сервером «Балтийский регион».
 * Используется, когда сайт открыт через наш Node-сервер (реальная авторизация).
 */
(function() {
  const BASE = '';
  const NETWORK_ERROR = { error: 'Нет связи с сервером. Проверьте подключение к интернету.' };

  function fetchOpts(method, body) {
    const opts = { method: method, credentials: 'include', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return opts;
  }

  function handleResponse(r) {
    return r.json().then(function(d) {
      if (!r.ok && d && d.error) return d;
      return r.ok ? d : (d || { error: 'Ошибка сервера' });
    }).catch(function() {
      return { error: 'Не удалось прочитать ответ сервера.' };
    });
  }

  window.balticApi = {
    authMe: function() {
      return fetch(BASE + '/api/auth/me', fetchOpts('GET'))
        .then(function(r) { return r.json().then(function(d) { return r.ok ? d : null; }); })
        .catch(function() { return null; });
    },
    login: function(password) {
      return fetch(BASE + '/api/auth/login', fetchOpts('POST', { password: password }))
        .then(handleResponse)
        .catch(function() { return NETWORK_ERROR; });
    },
    logout: function() {
      return fetch(BASE + '/api/auth/logout', fetchOpts('POST'))
        .then(function(r) { return r.json(); })
        .catch(function() { return { ok: false, error: 'Нет связи с сервером' }; });
    },
    getEvents: function() {
      return fetch(BASE + '/api/events', fetchOpts('GET'))
        .then(handleResponse)
        .then(function(data) { return Array.isArray(data) ? data : []; })
        .catch(function() { return []; });
    },
    createEvent: function(event) {
      return fetch(BASE + '/api/events', fetchOpts('POST', event))
        .then(handleResponse)
        .catch(function() { return NETWORK_ERROR; });
    },
    deleteEvent: function(id) {
      return fetch(BASE + '/api/events/' + encodeURIComponent(id), fetchOpts('DELETE'))
        .then(function(r) { return r.ok ? { ok: true } : r.json().then(function(d) { return d || { error: 'Ошибка удаления' }; }); })
        .catch(function() { return { error: 'Нет связи с сервером' }; });
    },
    importEvents: function(events) {
      return fetch(BASE + '/api/events/import', fetchOpts('POST', { events: events }))
        .then(handleResponse)
        .catch(function() { return NETWORK_ERROR; });
    },
    getSettings: function() {
      return fetch(BASE + '/api/settings', fetchOpts('GET'))
        .then(function(r) { return r.ok ? r.json() : null; })
        .catch(function() { return null; });
    },
    saveSettings: function(settings) {
      return fetch(BASE + '/api/settings', fetchOpts('PUT', settings))
        .then(handleResponse)
        .catch(function() { return NETWORK_ERROR; });
    }
  };
})();
