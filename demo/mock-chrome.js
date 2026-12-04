(() => {
  const scenarios = {
    'signed-in': ['octo-personal', 'octo-work', 'octo-labs-bot', 'a-very-long-github-username-1234'],
    'no-github-tab': null,
  };
  const logins = scenarios[new URL(document.currentScript.src).searchParams.get('scenario')];
  const store = { settings: { defaultAccount: 'octo-personal', organizations: { 'octo-labs': 'octo-work' } } };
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
      sendMessage: async () => {
        if (!logins) throw new Error('Could not establish connection. Receiving end does not exist.');
        return [...logins];
      },
    },
  };
})();
