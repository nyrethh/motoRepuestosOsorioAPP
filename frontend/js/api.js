/* Cliente HTTP centralizado con JWT y manejo uniforme de 401/403 */
(function () {
  const TOKEN_KEY = 'erp_motos_token';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  async function request(path, { method = 'GET', body = undefined, skipAuth = false, silent403 = false } = {}) {
    const headers = {};
    const token = getToken();
    if (!skipAuth && token) {
      headers.Authorization = 'Bearer ' + token;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const url = path.startsWith('/api') ? path : '/api/' + path.replace(/^\/+/, '');
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    let json = null;
    try {
      json = await res.json();
    } catch {
      json = { ok: false, mensaje: 'Respuesta inválida del servidor.' };
    }

    if (res.status === 401 && !skipAuth) {
      clearToken();
      if (typeof globalThis.onAuthExpired === 'function') {
        globalThis.onAuthExpired(json?.mensaje || 'Tu sesión expiró. Inicia sesión nuevamente.');
      }
      const err = new Error(json?.mensaje || 'No autenticado.');
      err.status = 401;
      throw err;
    }

    if (res.status === 403) {
      const msg = json?.mensaje || 'No tiene permiso para esta acción';
      if (!silent403 && typeof globalThis.toast === 'function') {
        globalThis.toast(msg, true);
      }
      const err = new Error(msg);
      err.status = 403;
      throw err;
    }

    if (!res.ok || json?.ok === false) {
      const err = new Error(json?.mensaje || json?.error || 'Error al procesar la solicitud.');
      err.status = res.status;
      err.detalles = json?.detalles || null;
      throw err;
    }

    return json;
  }

  globalThis.ErpApi = {
    getToken,
    setToken,
    clearToken,
    get: (path, opts = {}) => request(path, { method: 'GET', ...opts }),
    post: (path, body, opts = {}) => request(path, { method: 'POST', body, ...opts }),
    put: (path, body) => request(path, { method: 'PUT', body }),
    del: (path) => request(path, { method: 'DELETE' })
  };
})();
