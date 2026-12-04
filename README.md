# GitHub Account Switcher

Use one GitHub account for work repositories and another for other owners. This Chrome extension compares the account shown on the page with your saved rule. If they differ, it sends the same request as GitHub’s account switcher to switch to the matching account. That account must already be signed in. Otherwise, the extension shows a link to sign in as that account.

This is a preview release, version `0.1.0-pre`.

## Install and configure

1. Add your accounts to [GitHub’s account switcher](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/switching-between-accounts) in the same Chrome profile.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this repository’s `extension` folder. No build or install command is required.
4. Open a signed-in GitHub tab, then open **GitHub Account Switcher** from the extensions menu. The account fields suggest the accounts signed in to GitHub’s account switcher, or you can type any username. Choose a **Default account**, or leave it blank to switch only on pages matching your rules.
5. Click **Add rule**. Enter an organization and choose or type the username to use, without `@` or a URL. Click **Save rules**. Refresh GitHub tabs opened before installation to activate the extension on those pages.

For example, set the default to `octo-personal` and map `octo-labs` to `octo-work`:

| URL | Expected account |
| --- | --- |
| `https://github.com/Octo-Labs` | `octo-work` |
| `https://github.com/octo-labs/widgets/pull/7` | `octo-work` |
| `https://github.com/another-owner/widgets` | `octo-personal` |
| `https://github.com/settings/profile` | `octo-personal` |

Rules cover **all** repositories under an owner. Matching ignores case, query parameters, and fragments. GitHub uses the same owner routes for organizations and personal profiles. The extension does not call an API to distinguish them. The default applies on other `github.com` pages when GitHub reports an active account. Other hosts, including GitHub Enterprise Server, are outside its scope.

## What happens on a mismatch

In the visible tab, the extension shows a suggestion card. It asks `/_global-navigation/payloads.json`, the data behind GitHub’s user menu, which account GitHub uses now. A page that loaded before you switched in another tab still shows the old account. If GitHub already uses the rule’s account, the extension sends no switch and does not reload. The card asks you to refresh the page instead.

Otherwise, the extension reads your signed-in accounts from `/_side-panels/user.json`, the list behind GitHub’s **Switch account** menu. It picks the account whose username matches the rule exactly and whose session is active. A similar username or a display name does not qualify. The extension then posts that session to `/switch_account`, as the menu does. When GitHub accepts the switch, the page reloads as the new account. Switching changes GitHub’s browser session, not just one tab.

If the account is missing, its session has expired, or GitHub refuses the switch, the card shows **Sign in as @username**. The link opens GitHub’s add-account sign-in page with the username filled in, then returns you to the page. After an attempt, the extension waits 30 seconds before it tries the same account again in that tab. It does nothing when GitHub does not identify the current account.

## Permissions and storage

The extension runs on `https://github.com/*` and requests only `storage`. It has no background service and reads no cookies or tokens. On a mismatch, it sends up to three requests from the GitHub page: `GET /_global-navigation/payloads.json`, `GET /_side-panels/user.json`, and `POST /switch_account`. When you open the popup, it asks the active GitHub tab for your signed-in accounts, and that tab sends `GET /_side-panels/user.json`. Chrome attaches your GitHub session cookies to these requests, as it does for GitHub’s own menu. The extension sends no other network requests. Chrome stores your rules under `settings` in `chrome.storage.sync`. They can sync between Chrome profiles signed in to the same Google account when extension sync is enabled. Open pages pick up changes without reloading. The GitHub tab’s session storage holds the last attempted username and time to prevent repeated switches after a reload.

```json
{
  "defaultAccount": "octo-personal",
  "organizations": { "octo-labs": "octo-work" }
}
```

## Verification and limits

The browser suite loads the unpacked extension into a clean Chromium profile. GitHub URLs are intercepted with local page fixtures. No real account is used. The suite tests the popup, its signed-in account suggestions, Chrome storage updates, and owner routing on repository, pull request, and issue pages. It also tests the switch request and its session cookie, the reload without a retry, a page left over from a switch in another tab, and the sign-in link.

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

GitHub does not document an account-switching API. The requests copy a switch recorded in a browser HAR capture and GitHub’s publicly served [account switcher code](https://github.githubassets.com/assets/chunk-5870-9406e60298d823c0.js). The capture is not part of this repository. These endpoints are implementation details, not API guarantees. If GitHub changes `/_side-panels/user.json` or `/switch_account`, the extension shows the sign-in link instead of switching. If `/_global-navigation/payloads.json` fails, the extension trusts the account shown on the page. The extension has not yet switched between two live GitHub accounts.
