# GitHub Account Switcher

A Chrome extension that switches your GitHub account by organization.

Tell it which account you use for each organization. When a GitHub page shows the wrong account, the extension switches to the right one and reloads the page.

> [!NOTE]
> This is a preview release. It is not in the Chrome Web Store yet.

## Install

1. Download [gh-account-switcher.zip](https://github.com/bboyleonp666/gh-account-switcher/releases/latest/download/gh-account-switcher.zip) from the [latest release](https://github.com/bboyleonp666/gh-account-switcher/releases/latest), and unzip it.
2. Move the `gh-account-switcher` folder to a place where you will keep it, such as your Documents folder. Chrome runs the extension from this folder.
3. Open `chrome://extensions`.
4. Turn on **Developer mode**.
5. Click **Load unpacked**.
6. Select the `gh-account-switcher` folder.

## Update

Chrome does not update an extension that you loaded with **Load unpacked**. To install a newer release:

1. Download [gh-account-switcher.zip](https://github.com/bboyleonp666/gh-account-switcher/releases/latest/download/gh-account-switcher.zip), and unzip it.
2. Open the folder that you loaded in Chrome. Delete its files, and copy in the files from the new `gh-account-switcher` folder.
3. Open `chrome://extensions`, and click the circular **Reload** arrow on the **GitHub Account Switcher** card.

Chrome keeps your rules because the extension stays in the same folder. If you load a release from a different folder, Chrome treats it as a different extension, and your rules do not carry over.

## Set up

1. Sign in to each of your GitHub accounts in this Chrome profile with **Add account** in [GitHub's account switcher](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/switching-between-accounts).
2. Open a GitHub page.
3. Open **GitHub Account Switcher** from the Chrome extensions menu.
4. Enter a **Default account** for pages that match no rule. Leave it blank to switch only on pages that match a rule.
5. Click **Add rule**.
6. Enter an organization and the account to use there.
7. Click **Save rules**.

Open the extension on a GitHub tab, and the account fields suggest the accounts that you are signed in to. If a GitHub tab was open before you installed the extension, refresh it so the extension can switch accounts there.

A rule covers every repository under its owner, and the owner can be an organization or a user. For example, set the default account to `octo-personal` and add a rule that maps `octo-labs` to `octo-work`:

| Page | Account |
| --- | --- |
| `github.com/octo-labs/widgets/pull/7` | `octo-work` |
| `github.com/another-owner/widgets` | `octo-personal` |
| `github.com/settings/profile` | `octo-personal` |

## How it works

When a page shows a different account than your rules ask for, a card appears in the lower-left corner. The extension sends the same request as the **Switch account** item in GitHub's menu, then reloads the page. The switch applies to all of your GitHub tabs.

If the account is not signed in, or its session has expired, the card shows a **Sign in as @username** link. The link opens GitHub's sign-in page and returns you to the page after you sign in.

## Privacy

The extension runs only on `github.com`. It also uses `storage` for your rules and `scripting` to read your signed-in accounts from the GitHub tab when you open it. It reads no cookies or tokens. It sends requests only to GitHub, the same requests that GitHub's own account menu sends. Chrome keeps your rules in its extension storage.

## Limitations

- GitHub has no public API for switching accounts. If GitHub changes its account menu, the extension shows the sign-in link instead of switching.
- GitHub Enterprise Server is not supported.

## License

[MIT](LICENSE)
