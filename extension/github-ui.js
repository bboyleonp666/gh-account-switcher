const GitHubUI = (() => {
  function visible(root, selector) {
    return [...root.querySelectorAll(selector)].filter(el => el.checkVisibility({ visibilityProperty: true }) &&
      el.getClientRects().length && !el.closest('[inert], [hidden], [aria-disabled="true"], :disabled'));
  }
  function unique(items) { return items.length === 1 ? items[0] : null; }

  function profile(current, state = 'Open') {
    const buttons = visible(document, `header button[data-login][aria-label="${state} user navigation menu"]`);
    return unique(buttons.filter(button => button.dataset.login.toLowerCase() === current));
  }

  async function switchTo(current, target, stillWanted) {
    const lock = 'gh-account-switcher:last-attempt';
    let stage = 'profile', switcher;
    try {
      const previous = JSON.parse(sessionStorage.getItem(lock));
      if (previous?.target === target && previous.time > Date.now() - 30_000) return;
      // GitHub loads the two menus asynchronously. Stop rather than guess a selector.
      for (let tick = 0; tick < 30 && stillWanted(); tick++) {
        if (stage === 'profile') {
          const toggle = profile(current);
          if (toggle) { stage = 'switcher'; toggle.click(); }
        } else if (stage === 'switcher') {
          const candidates = visible(document, 'button[aria-label="Account switcher"][data-telemetry-action="global.user_menu.open_account_switcher"]');
          switcher = unique(candidates.filter(el => el.closest('[role="heading"]')?.getAttribute('aria-label')?.toLowerCase() === current));
          if (switcher && profile(current, 'Close')) { stage = 'target'; switcher.click(); }
        } else {
          if (!switcher.isConnected || !profile(current, 'Close')) return;
          const labelledBy = switcher.getAttribute('aria-labelledby') || switcher.id;
          const menu = unique(visible(document, '[role="menu"]').filter(el =>
            (el.id && el.id === switcher.getAttribute('aria-controls')) ||
            (labelledBy && el.getAttribute('aria-labelledby') === labelledBy)));
          if (menu) {
            const items = visible(menu, '[data-telemetry-action="global.user_menu.switch_account"]');
            const item = unique(items.filter(el => {
              const label = unique([...el.querySelectorAll('[data-component="ActionList.Item.Label"]')]);
              return label?.textContent.trim().toLowerCase() === target;
            }));
            if (item && stillWanted()) {
              sessionStorage.setItem(lock, JSON.stringify({ target, time: Date.now() }));
              item.click(); // GitHub owns authentication, failure handling, and the page reload.
              return;
            }
          }
        }
        await new Promise(resolve => setTimeout(resolve, 150));
      }
    } catch { /* If a page blocks storage or the controls disappear, leave the manual prompt. */ }
  }
  return { profile, switchTo };
})();
