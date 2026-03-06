/**
 * Проверка роли «администратор».
 * Если сайт открыт через Node-сервер (есть /api/auth/me) — используется сессия на сервере.
 * Иначе — только интерфейсное ограничение (sessionStorage/localStorage).
 */
 (function() {
  var ADMIN_FLAG_KEY = 'baltic_admin';
  var ADMIN_HASH_KEY = 'baltic_admin_hash';
  var DEFAULT_PASSWORD = '1z2z3z4zyukPp';

  window._isAdmin = false;
  window._useServer = false;

  window._authReady = (async function() {
    try {
      var controller = new AbortController();
      var timeoutId = setTimeout(function() { controller.abort(); }, 5000);
      var r = await fetch('/api/auth/me', { credentials: 'include', signal: controller.signal });
      clearTimeout(timeoutId);
      var data = await r.json();
      window._isAdmin = r.ok && data.role === 'admin';
      window._useServer = true;
    } catch (e) {
      window._useServer = false;
      try {
        window._isAdmin = sessionStorage.getItem(ADMIN_FLAG_KEY) === '1';
      } catch (e2) {}
    }
  })();

  window.getIsAdmin = function() {
    return window._isAdmin === true;
  };

  window.setAdmin = function(value) {
    window._isAdmin = !!value;
    try {
      if (value) sessionStorage.setItem(ADMIN_FLAG_KEY, '1');
      else sessionStorage.removeItem(ADMIN_FLAG_KEY);
    } catch (e) {}
  };

  async function hashPassword(str) {
    var enc = new TextEncoder();
    var data = enc.encode(str);
    var hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map(function(b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  window.checkPassword = function(inputPassword) {
    return hashPassword(inputPassword).then(function(inputHash) {
      var stored = localStorage.getItem(ADMIN_HASH_KEY);
      if (stored) return inputHash === stored;
      return hashPassword(DEFAULT_PASSWORD).then(function(defaultHash) {
        return inputHash === defaultHash;
      });
    });
  };

  window.saveAdminPassword = function(newPassword) {
    return hashPassword(newPassword).then(function(hash) {
      localStorage.setItem(ADMIN_HASH_KEY, hash);
    });
  };

  window.logoutAdmin = function() {
    if (window._useServer && window.balticApi) {
      window.balticApi.logout().then(function() { window.location.reload(); });
      return;
    }
    window._isAdmin = false;
    try { sessionStorage.removeItem(ADMIN_FLAG_KEY); } catch (e) {}
    window.location.reload();
  };

  function showLoginModal() {
    var modal = document.getElementById('auth-modal');
    if (modal) {
      modal.setAttribute('aria-hidden', 'false');
      modal.classList.add('modal-open');
      var inp = modal.querySelector('#auth-password');
      if (inp) { inp.value = ''; inp.focus(); }
    }
  }

  function hideLoginModal() {
    var modal = document.getElementById('auth-modal');
    if (modal) {
      modal.setAttribute('aria-hidden', 'true');
      modal.classList.remove('modal-open');
    }
  }

  function initAuthModal() {
    var modal = document.getElementById('auth-modal');
    if (!modal) return;
    var form = modal.querySelector('#auth-form');
    var inp = modal.querySelector('#auth-password');
    var err = modal.querySelector('#auth-error');
    if (form && inp) {
      form.addEventListener('submit', function(e) {
        e.preventDefault();
        if (err) err.textContent = '';
        var pwd = inp.value;
        if (window._useServer && window.balticApi) {
          window.balticApi.login(pwd).then(function(res) {
            if (res && res.ok) {
              window._isAdmin = true;
              hideLoginModal();
              window.location.reload();
            } else {
              if (err) err.textContent = res && res.error ? res.error : 'Неверный пароль';
              inp.select();
            }
          }).catch(function() {
            if (err) err.textContent = 'Ошибка сети';
          });
          return;
        }
        window.checkPassword(pwd).then(function(ok) {
          if (ok) {
            window.setAdmin(true);
            hideLoginModal();
            window.location.reload();
          } else {
            if (err) err.textContent = 'Неверный пароль';
            inp.select();
          }
        });
      });
    }
    modal.querySelectorAll('.auth-modal-backdrop, .btn-auth-cancel').forEach(function(el) {
      el.addEventListener('click', hideLoginModal);
    });
  }

  window.applyAuthUI = function() {
    var isAdmin = getIsAdmin();
    var settingsLink = document.querySelector('.nav-link-settings');
    var authContainer = document.getElementById('auth-nav-container');
    if (settingsLink) settingsLink.classList.toggle('is-visible', isAdmin);
    if (authContainer) {
      authContainer.innerHTML = isAdmin
        ? '<button type="button" class="nav-auth-btn nav-auth-logout">Выйти</button>'
        : '<button type="button" class="nav-auth-btn nav-auth-login">Войти</button>';
      var loginBtn = authContainer.querySelector('.nav-auth-login');
      var logoutBtn = authContainer.querySelector('.nav-auth-logout');
      if (loginBtn) loginBtn.addEventListener('click', showLoginModal);
      if (logoutBtn) logoutBtn.addEventListener('click', logoutAdmin);
    }
    if (typeof window.syncHeaderActiveNav === 'function') window.syncHeaderActiveNav();
    initAuthModal();
  };

  document.addEventListener('DOMContentLoaded', function() {
    window._authReady.then(function() {
      if (typeof applyAuthUI === 'function') applyAuthUI();
    });
  });
})();
