// GitHub has no public account-switching API, so these requests copy what its user
// menu's Switch account item sends and can break whenever GitHub changes that menu.
globalThis.GitHubSession ??= (() => {
  const meta = name => document.head.querySelector(`meta[name="${name}"]`)?.content ?? '';
  function headers() {
    return {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-Fetch-Nonce': meta('fetch-nonce'),
      'X-GitHub-Client-Version': meta('release'),
    };
  }

  async function stashedAccounts() {
    return (await (await fetch('/_side-panels/user.json', { headers: headers() })).json()).stashedAccounts;
  }

  async function liveLogin() {
    const { user_menu } = await (await fetch('/_global-navigation/payloads.json', { headers: headers() })).json();
    return user_menu.owner.login.toLowerCase();
  }

  async function logins() {
    const stashed = await stashedAccounts().then(accounts => accounts.map(account => account.login)).catch(() => []);
    return [...new Set([meta('user-login'), ...stashed]
      .filter(login => typeof login === 'string' && login).map(login => login.toLowerCase()))];
  }

  function signInUrl(target) {
    const url = new URL('/login?add_account=1', location.href);
    url.searchParams.set('login', target);
    url.searchParams.set('return_to', location.href);
    return url.href;
  }

  async function switchTo(target, stillWanted) {
    const lock = 'gh-account-switcher:last-attempt';
    try {
      const previous = JSON.parse(sessionStorage.getItem(lock));
      if ((previous?.target === target || previous?.path === location.pathname) &&
          previous.time > Date.now() - 30_000) return 'failed';
      const [live, stashed] = await Promise.all([liveLogin().catch(() => null), stashedAccounts()]);
      if (live === target) return 'active';
      // GitHub omits userSessionId for an expired session.
      const account = stashed.find(account =>
        typeof account.userSessionId === 'number' && account.login.toLowerCase() === target);
      if (!account || !stillWanted()) return 'failed';
      sessionStorage.setItem(lock, JSON.stringify({ target, path: location.pathname, time: Date.now() }));
      const body = new FormData();
      body.append('user_session_id', String(account.userSessionId));
      body.append('from', 'nav_panel');
      const response = await fetch('/switch_account', {
        method: 'POST', body, headers: { ...headers(), 'GitHub-Verified-Fetch': 'true' }
      });
      if (!(await response.json()).success) return 'failed';
      location.reload();
      return 'switched';
    } catch {
      return 'failed';
    }
  }
  return { logins, signInUrl, switchTo };
})();
