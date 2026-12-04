# GitHub Account Switcher

Use one GitHub account for work repositories and another for other owners. This Chrome extension compares the account shown on the page with your saved rule. If they differ, it tries to select the matching, already signed-in account through GitHub’s profile menu. If it cannot identify that account with confidence, it leaves the choice to you.

## Install and configure

1. Add your accounts to [GitHub’s account switcher](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/switching-between-accounts) in the same Chrome profile.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this repository’s `extension` folder. No build or install command is required.
4. Open **GitHub Account Switcher** from the extensions menu. Enter a **Default account**, or leave it blank to switch only on pages matching your rules.
5. Click **Add rule**. Enter an organization and the username to use, without `@` or a URL. Click **Save rules**. Refresh GitHub tabs opened before installation to activate the extension on those pages.

For example, set the default to `octo-personal` and map `octo-labs` to `octo-work`:

| URL | Expected account |
| --- | --- |
| `https://github.com/Octo-Labs` | `octo-work` |
| `https://github.com/octo-labs/widgets/pull/7` | `octo-work` |
| `https://github.com/another-owner/widgets` | `octo-personal` |
| `https://github.com/settings/profile` | `octo-personal` |

Rules cover **all** repositories under an owner. Matching ignores case, query parameters, and fragments. GitHub uses the same owner routes for organizations and personal profiles. The extension does not call an API to distinguish them. The default applies on other `github.com` pages when GitHub reports an active account. Other hosts, including GitHub Enterprise Server, are outside its scope.

## What happens on a mismatch

In the visible tab, the extension tries GitHub’s profile button, then **Account switcher**. It chooses an entry only if the menu belongs to the displayed account and exactly one active account action has the requested username as its label. A similar username, a display name, or an expired session does not qualify. GitHub performs the switch and reloads the page on success. Switching changes GitHub’s browser session, not just one tab.

If the menu differs, the account is missing, or GitHub requires sign-in, use the suggestion on the page. Open your profile picture, choose **Switch account**, and select the named account yourself. Use **See all accounts** if your sessions have expired. If you switched in another tab and this page still shows the old account, use **Refresh this page** in the suggestion. The extension does not repeatedly reload or sign you in. It does nothing when GitHub does not identify the current account.

## Permissions and storage

The extension runs on `https://github.com/*` and requests only `storage`. It makes no network requests, reads no cookies or tokens, and has no background service. It never sends a session-changing request itself. Chrome stores your rules under `settings` in `chrome.storage.sync`. They can sync between Chrome profiles signed in to the same Google account when extension sync is enabled. Open pages pick up changes without reloading. The GitHub tab’s session storage holds the last attempted username and time to prevent repeated clicks after a reload.

```json
{
  "defaultAccount": "octo-personal",
  "organizations": { "octo-labs": "octo-work" }
}
```

## Verification and limits

The browser suite loads the unpacked extension into a clean Chromium profile. GitHub URLs are intercepted with local page fixtures. No real account is used. The suite tests the popup, Chrome storage updates, owner routing, mismatch detection, and an active-account click followed by a reload.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m playwright install chromium
.venv/bin/python tests/test_extension.py -v
```

Lint the tests with Ruff and the extension with ESLint. ESLint needs Node.js.

```sh
.venv/bin/ruff check tests
npm ci
npx eslint extension
```

GitHub Actions runs these checks, the browser suite, and a Gitleaks secret scan on every pull request and every push to `main`. The scan also fails on any committed `.har` file, because a HAR capture holds session cookies. Dependabot opens weekly update pull requests for the GitHub Actions, npm, and pip dependencies.

GitHub does not document a browser account-selection API. The adapter follows its [documented menu flow](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/switching-between-accounts). Its selectors were checked against GitHub’s publicly served [profile toggle](https://github.githubassets.com/assets/chunk-lazy-react-partial-global-nav-bar-0d388de2ff66bdc8.js), [account action](https://github.githubassets.com/assets/chunk-5870-9406e60298d823c0.js), and the [Primer action item label](https://github.com/primer/react/blob/main/packages/react/src/ActionList/Item.tsx). These are implementation details, not API guarantees. Other layouts, languages, slow menus, or markup changes can require the manual fallback. A live switch between two signed-in GitHub accounts has not been tested.
