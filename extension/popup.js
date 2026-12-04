(() => {
  const $ = selector => document.querySelector(selector);
  const fields = $('#fields'), rows = $('#rows'), save = $('#save');
  let dirty = false, revision = 0;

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
  function show(value, message) {
    try {
      const settings = AccountRules.read(value);
      $('#fallback').value = settings.defaultAccount;
      rows.replaceChildren();
      for (const [org, account] of Object.entries(settings.organizations)) add(org, account);
      status(message);
      fields.disabled = false;
      save.disabled = true;
      dirty = false;
    } catch (error) { fields.disabled = save.disabled = true; status(error.message, true); }
  }
  $('#add').onclick = () => { add().querySelector('input').focus(); edited(); };
  fields.oninput = edited;
  $('#editor').onsubmit = async event => {
    event.preventDefault();
    if (fields.disabled || !dirty) return;
    try {
      const settings = AccountRules.fromRows($('#fallback').value, [...rows.children].map(row =>
        [row.querySelector('.org').value, row.querySelector('.account').value]));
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
    .then(([tab]) => chrome.tabs.sendMessage(tab.id, 'accounts'))
    .catch(() => [])
    .then(logins => {
      $('#accounts').replaceChildren(...logins.map(login => new Option(login)));
      $('#accounts-hint').textContent = logins.length ? 'Choose a signed-in account or type a username.'
        : 'Open this on a signed-in GitHub tab to choose from your accounts.';
    });
  const initial = revision;
  chrome.storage.sync.get('settings').then(({ settings }) => {
    if (initial === revision) show(settings, 'Saved in Chrome storage');
  }).catch(() => status('Cannot read Chrome storage. Reopen to retry.', true));
})();
