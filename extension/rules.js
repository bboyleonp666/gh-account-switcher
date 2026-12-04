/* Shared by the popup and the isolated content-script world. */
const AccountRules = (() => {
  const login = /^[a-z0-9](?:[a-z0-9_-]{0,37}[a-z0-9])?$/;
  const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

  function fromRows(defaultValue, rows) {
    const defaultAccount = normalize(defaultValue);
    if (defaultAccount && !login.test(defaultAccount)) throw new Error('Enter a default username, not a URL or an @handle.');
    const organizations = Object.create(null);
    for (const [index, [orgValue, accountValue]] of rows.entries()) {
      const org = normalize(orgValue);
      const account = normalize(accountValue);
      if (!org && !account) continue;
      if (!login.test(org) || !login.test(account)) throw new Error(`Rule ${index + 1} needs an organization and a username, without @ or /. `);
      if (Object.hasOwn(organizations, org)) throw new Error(`Rule ${index + 1}: ${org} already has a rule.`);
      organizations[org] = account;
    }
    return { defaultAccount, organizations };
  }

  function read(value) {
    if (value === undefined) return fromRows('', []);
    if (!value || typeof value.defaultAccount !== 'string' || !value.organizations ||
        typeof value.organizations !== 'object' || Array.isArray(value.organizations) ||
        Object.values(value.organizations).some(account => typeof account !== 'string')) {
      throw new Error('The saved account rules are invalid.');
    }
    return fromRows(value.defaultAccount, Object.entries(value.organizations));
  }

  function mismatch(settings, href, routePattern, signedInAs) {
    const url = new URL(href);
    if (url.origin !== 'https://github.com' || url.username || url.password) return null;
    const owner = url.pathname.split('/')[1].toLowerCase();
    const current = normalize(signedInAs);
    if (!login.test(current)) return null;
    const ownerRoute = /^(?:\/_view_fragments\/.*?)?\/:user_id(?:\/|\(|$)/.test(routePattern) && login.test(owner);
    const target = ownerRoute && Object.hasOwn(settings.organizations, owner)
      ? settings.organizations[owner] : settings.defaultAccount;
    return target && target !== current ? { owner: ownerRoute ? owner : 'GitHub', current, target } : null;
  }

  return { fromRows, read, mismatch };
})();
