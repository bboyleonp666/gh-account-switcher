(() => {
  let settings;
  let revision = 0;
  let host, shownKey, dismissedKey;

  function load(value) {
    try { settings = AccountRules.read(value); }
    catch { settings = null; }
    render();
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings) {
      revision++;
      load(changes.settings.newValue);
    }
  });
  const initial = revision;
  chrome.storage.sync.get('settings').then(({ settings }) => {
    if (initial === revision) load(settings);
  }).catch(() => {});

  function mismatch() {
    const meta = name => document.head.querySelector(`meta[name="${name}"]`)?.content;
    return settings && AccountRules.mismatch(settings, location.href, meta('route-pattern'), meta('user-login'));
  }

  function clear() {
    host?.remove();
    host = shownKey = null;
  }

  function render() {
    const rule = !document.hidden && mismatch();
    if (!rule) { clear(); dismissedKey = null; return; }
    const { owner, current, target } = rule;
    const key = JSON.stringify([location.pathname, current, target]);
    if (key === dismissedKey || (host?.isConnected && key === shownKey)) return;
    clear();
    dismissedKey = null;
    shownKey = key;
    host = document.createElement('aside');
    host.setAttribute('aria-label', 'GitHub account suggestion');
    const card = host;
    let manual = false;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all:initial; position:fixed; bottom:16px; left:16px; z-index:1000; width:min(345px,calc(100vw - 32px)); color-scheme:light dark; }
      section { box-sizing:border-box; padding:16px 18px; border:1px solid light-dark(#b7c9c4,#4d645e); border-left:4px solid #279277; border-radius:12px; box-shadow:0 5px 24px #101d2026; background:light-dark(#fff,#1c2424); color:light-dark(#172624,#eef6f3); font:14px/1.45 system-ui,sans-serif; overflow-wrap:anywhere; }
      strong { display:block; font-size:15px; padding-right:23px; } p { margin:5px 0 10px; }
      button { cursor:pointer; font:600 13px/1.5 system-ui; color:inherit; } .action { border:1px solid light-dark(#9cabaa,#809590); border-radius:6px; background:transparent; padding:4px 10px; }
      .close { position:absolute; right:10px; top:8px; padding:2px 7px; border:0; background:none; font-size:18px; }
      button:focus-visible { outline:2px solid #329f89; outline-offset:2px; }
    `;
    const section = document.createElement('section');
    const title = document.createElement('strong');
    const close = document.createElement('button');
    const text = document.createElement('p');
    const action = document.createElement('button');
    section.append(title, close, text, action);
    shadow.append(style, section);
    title.textContent = `Use @${target} for ${owner}`;
    close.className = 'close';
    close.setAttribute('aria-label', 'Dismiss suggestion');
    close.textContent = '×';
    text.textContent = `This page shows @${current}. In your profile menu, choose Switch account, then @${target}.`;
    close.onclick = () => { dismissedKey = key; clear(); };
    action.className = 'action';
    action.textContent = 'Open profile menu';
    action.onclick = event => {
      if (!event.isTrusted) return;
      if (mismatch()?.target !== target) { render(); return; }
      if (action.dataset.refresh) { location.reload(); return; }
      manual = true;
      GitHubUI.profile(current)?.click();
      text.textContent = `Choose your profile picture, then Switch account and @${target}. If you switched in another tab, refresh this page.`;
      action.textContent = 'Refresh this page';
      action.dataset.refresh = 'true';
    };
    document.body.append(host);
    const path = location.pathname;
    void GitHubUI.switchTo(current, target, () => {
      const next = mismatch();
      return !manual && host === card && card.isConnected && !document.hidden && location.pathname === path &&
        next?.current === current && next.target === target;
    });
  }

  // Re-evaluate after a GitHub Turbo visit, a history restore, or a metadata change.
  document.addEventListener('visibilitychange', render);
  document.addEventListener('turbo:before-cache', clear);
  document.addEventListener('turbo:load', render);
  document.addEventListener('turbo:render', render);
  window.addEventListener('pageshow', render);
  window.addEventListener('popstate', render);
  new MutationObserver(render).observe(document.head, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['content']
  });
})();
