(() => {
  const $ = selector => document.querySelector(selector);
  const manifest = chrome.runtime.getManifest();
  $('#version').textContent = `v${manifest.version_name ?? manifest.version}`;
  const fields = $('#fields'), rows = $('#rows'), save = $('#save'), menu = $('#accounts');
  let dirty = false, firstRun = false, revision = 0, logins = [];
  let menuState = { field: null, query: '', active: -1 };

  function status(message, error = false) {
    $('#status').textContent = message;
    $('#status').classList.toggle('error', error);
  }
  function edited() {
    dirty = true;
    save.disabled = false;
    status('Unsaved changes');
  }
  function add(org = '', account = '') {
    const row = $('#row').content.firstElementChild.cloneNode(true);
    row.querySelector('.org').value = org;
    row.querySelector('.account').value = account;
    row.querySelector('button').onclick = () => { row.remove(); edited(); $('#add').focus(); };
    rows.append(row);
    return row;
  }
  const matches = query => logins.filter(login => login.toLowerCase().includes(query.toLowerCase()));
  function setMenu(next) {
    menuState = next;
    const { field, active } = menuState;
    const options = field ? matches(menuState.query) : [];
    const open = options.length > 0;
    for (const input of fields.querySelectorAll('[role="combobox"]')) {
      input.setAttribute('aria-expanded', open && input === field);
      if (open && input === field && active >= 0) input.setAttribute('aria-activedescendant', `account-${active}`);
      else input.removeAttribute('aria-activedescendant');
    }
    const value = field?.value.trim().toLowerCase();
    menu.replaceChildren(...options.map((login, index) => {
      const option = document.createElement('div');
      option.id = `account-${index}`;
      option.role = 'option';
      option.dataset.login = login;
      option.classList.toggle('active', index === active);
      option.setAttribute('aria-selected', login.toLowerCase() === value);
      const at = document.createElement('span');
      at.ariaHidden = 'true';
      at.textContent = '@';
      option.append(at, login);
      return option;
    }));
    menu.togglePopover(open);
  }
  const closeMenu = () => setMenu({ field: null, query: '', active: -1 });
  function move(field, step) {
    const state = menuState.field === field ? menuState : { field, query: '', active: -1 };
    const count = matches(state.query).length;
    if (!count) return;
    setMenu({ ...state, active: state.active < 0 && step < 0 ? count - 1 : (state.active + step + count) % count });
    menu.querySelector('.active').scrollIntoView({ block: 'nearest' });
  }
  function pick(login) {
    const { field } = menuState;
    field.value = login;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    closeMenu();
  }
  function pickFirstAccount() {
    if (!firstRun || !logins.length || dirty || $('#fallback').value) return;
    $('#fallback').value = logins[0];
    edited();
  }
  function show(value, message) {
    closeMenu();
    firstRun = value === undefined;
    try {
      const settings = AccountRules.read(value);
      $('#fallback').value = settings.defaultAccount;
      rows.replaceChildren();
      for (const [org, account] of Object.entries(settings.organizations)) add(org, account);
      if (!rows.children.length) add();
      status(message);
      fields.disabled = false;
      save.disabled = true;
      dirty = false;
    } catch (error) { fields.disabled = save.disabled = true; status(error.message, true); }
  }
  $('#add').onclick = () => { add().querySelector('input').focus(); edited(); };
  fields.oninput = edited;
  const combobox = target => target.matches('[role="combobox"]') ? target : null;
  fields.addEventListener('focusin', ({ target }) => combobox(target) && setMenu({ field: target, query: '', active: -1 }));
  fields.addEventListener('focusout', ({ target }) => combobox(target) && closeMenu());
  fields.addEventListener('input', ({ target }) => combobox(target) && setMenu({ field: target, query: target.value.trim(), active: -1 }));
  fields.addEventListener('keydown', event => {
    const field = combobox(event.target);
    if (!field) return;
    const open = menu.matches(':popover-open');
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(field, event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && open && menuState.active >= 0) {
      event.preventDefault();
      pick(matches(menuState.query)[menuState.active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeMenu();
    }
  });
  menu.addEventListener('pointerdown', event => event.preventDefault());
  menu.addEventListener('pointermove', ({ target }) => {
    const index = [...menu.children].indexOf(target.closest('[role="option"]'));
    if (index >= 0 && index !== menuState.active) setMenu({ ...menuState, active: index });
  });
  menu.addEventListener('click', ({ target }) => {
    const option = target.closest('[role="option"]');
    if (option) pick(option.dataset.login);
  });
  $('#editor').onsubmit = async event => {
    event.preventDefault();
    if (fields.disabled || !dirty) return;
    try {
      const settings = AccountRules.fromRows($('#fallback').value, [...rows.children].map(row =>
        [row.querySelector('.org').value, row.querySelector('.account').value]));
      closeMenu();
      fields.disabled = save.disabled = true;
      await chrome.storage.sync.set({ settings });
      show(settings, 'Rules saved');
    } catch (error) { fields.disabled = save.disabled = false; status(error.message, true); }
  };
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes.settings) return;
    revision++;
    if (dirty) status('Saved rules changed. Save to replace them with your edits.');
    else show(changes.settings.newValue, 'Rules updated');
  });
  chrome.tabs.query({ active: true, currentWindow: true })
    .then(async ([tab]) => {
      const target = { tabId: tab.id };
      await chrome.scripting.executeScript({ target, files: ['github-session.js'] });
      const [{ result }] = await chrome.scripting.executeScript({ target, func: () => GitHubSession.logins() });
      return result;
    })
    .catch(() => [])
    .then(accounts => {
      logins = accounts;
      setMenu(menuState);
      pickFirstAccount();
      $('#accounts-hint').textContent = logins.length ? 'Choose one of your signed-in accounts, or type another.'
        : 'Open this on a signed-in GitHub tab to choose from your accounts.';
    });
  const initial = revision;
  chrome.storage.sync.get('settings').then(({ settings }) => {
    if (initial !== revision) return;
    show(settings, settings === undefined ? 'No rules saved yet' : 'Saved in Chrome storage');
    pickFirstAccount();
  }).catch(() => status('Cannot read Chrome storage. Reopen to retry.', true));
})();
