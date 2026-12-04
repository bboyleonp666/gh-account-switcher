# Popup design preview

This page shows the real extension popup with mock accounts and storage. Use it to review design changes without loading the extension.

From the repository root, run:

```sh
python3 -m http.server
```

Then open `http://localhost:8000/demo/`.

- **Scenario** shows a first run with or without signed-in accounts, or a popup with saved rules.
- The panel in the lower-right corner changes the popup's colors and text sizes. **Light** and **Dark** choose which half of each color you edit.
- **Copy CSS** copies the token block. Paste it over the first `:root` block in `extension/popup.css`.
- The browser keeps your changes until you click **Reset**.
