(() => {
  const accounts = ['octo-personal', 'octo-work', 'octo-labs-bot', 'a-very-long-github-username-1234'];
  const scenarios = {
    'signed-in': { logins: accounts },
    'no-github-tab': { logins: null },
    'saved-rules': { logins: accounts, settings: { defaultAccount: 'octo-personal', organizations: { 'octo-labs': 'octo-work' } } },
  };
  const { logins, settings } = scenarios[new URL(document.currentScript.src).searchParams.get('scenario')];
  const store = settings ? { settings } : {};
  const listeners = [];

  window.chrome = {
    storage: {
      sync: {
        get: async key => key in store ? { [key]: structuredClone(store[key]) } : {},
        set: async items => {
          const changes = {};
          for (const [key, value] of Object.entries(items)) {
            changes[key] = { oldValue: store[key], newValue: structuredClone(value) };
            store[key] = structuredClone(value);
          }
          for (const listener of listeners) listener(changes, 'sync');
        },
      },
      onChanged: { addListener: listener => listeners.push(listener) },
    },
    tabs: {
      query: async () => [{ id: 1 }],
    },
    scripting: {
      executeScript: async ({ func }) => {
        if (!logins) throw new Error('Cannot access contents of the page.');
        return [{ result: func && [...logins] }];
      },
    },
    runtime: {
      getManifest: () => ({ version: '1.2.3', version_name: '1.2.3-pre' }),
    },
  };
})();
