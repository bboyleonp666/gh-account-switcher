const GitHubSession = (() => {
  function headers() {
    const meta = name => document.head.querySelector(`meta[name="${name}"]`)?.content ?? '';
    return {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-Fetch-Nonce': meta('fetch-nonce'),
      'X-GitHub-Client-Version': meta('release'),
    };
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
      if (previous?.target === target && previous.time > Date.now() - 30_000) return false;
      const { stashedAccounts } = await (await fetch('/_side-panels/user.json', { headers: headers() })).json();
      // GitHub omits userSessionId for an expired session.
      const account = stashedAccounts.find(account =>
        typeof account.userSessionId === 'number' && account.login.toLowerCase() === target);
      if (!account || !stillWanted()) return false;
      sessionStorage.setItem(lock, JSON.stringify({ target, time: Date.now() }));
      const body = new FormData();
      body.append('user_session_id', String(account.userSessionId));
      body.append('from', 'nav_panel');
      const response = await fetch('/switch_account', {
        method: 'POST', body, headers: { ...headers(), 'GitHub-Verified-Fetch': 'true' }
      });
      if (!(await response.json()).success) return false;
      location.reload();
      return true;
    } catch {
      return false;
    }
  }
  return { signInUrl, switchTo };
})();
