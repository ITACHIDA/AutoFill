# AutoFill – Job Bid Autofill (Chrome/Edge extension)

This extension reads job application pages, finds common form fields (inputs, textareas, dropdowns, comboboxes), and fills them with your saved profile using a hotkey or a small in-page modal.

## Features
- Detects visible form fields on any page and maps them to your data using names, labels, placeholders, and aria labels.
- Two hotkeys out of the box:
  - `Alt+A` – toggle the autofill modal.
  - `Alt+Shift+F` – fill the page with the selected profile.
- Editable presets (add/remove fields, change values) stored locally via `chrome.storage`.
- Works on standard inputs, textareas, selects, and content-editable textboxes.
- Lightweight MV3 setup (no build step).
- Optional AI assist: unanswered open-ended text questions can be drafted via OpenAI (you supply your API key).
- Multiple profiles: switch between saved profiles (e.g., “James Potter”, “David John”), add/delete/rename profiles from the modal.
- Export detected fields: click **Export page fields JSON** to download the current page’s form field metadata (names, ids, placeholders, labels, etc.).

## Install locally (unpacked)
1. In Chrome/Edge visit `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder (`D:\WORK\AutoFill`).
4. Navigate to a job application page (e.g., Working Nomads example) and try the hotkeys.

## Usage
- Press `Alt+A` to open the modal. Choose a preset, edit values, and click **Fill now** or press `Alt+Shift+F`.
- Add custom fields with the **Add field** button. Use keys that resemble the form labels (e.g., `email`, `fullName`, `linkedin`, `city`, `coverLetter`).
- Manage profiles: use **+ Profile** to add, type a new name, and **Delete** to remove the current profile (at least one must remain).
- Export page fields JSON: scans visible form elements and downloads `page-fields.json` with tag/type/name/id/aria/placeholder/labels for mapping.
- Click **Save** to persist your changes; **Reset to defaults** restores the starter presets.
- The floating **Autofill** pill in the bottom-right toggles the modal if you prefer clicking.
- AI assist: enable the toggle, paste your OpenAI API key (kept locally), and pick a model (default `gpt-3.5-turbo-0125`). If a textarea looks like a question and no preset value exists, the question plus your preset data is sent to the model to draft a short reply.

## How it matches fields
- For each visible field (`input`, `textarea`, `select`, `role="textbox"`, `role="combobox"`, and `contenteditable`), the script collects: `name`, `id`, `aria-label`, `placeholder`, `data-testid`, `data-qa`, `title`, and associated `<label>` text.
- It normalizes those labels and compares them to your preset keys (also normalized). Exact/containment matches rank highest; a small score threshold prevents accidental fills.
- Selects are matched by option value/text where possible. Non-text inputs like checkboxes/radios/files are skipped.

## Customization tips
- Create a preset that mirrors the wording on the application (e.g., `resumeUrl`, `portfolio`, `city`, `state`, `postalCode`, `currentRole`, `coverLetter`).
- If a field doesn’t fill, add a new key that matches that field’s label/placeholder closely.
- You can change the fill hotkey in the modal; the command palette hotkey remains `Alt+Shift+F` unless you edit `manifest.json`.
- AI assist only runs when enabled and an API key is provided; data sent includes the question text and your current preset fields, not the whole page.
- Starter profiles: “James Potter” and “David John” include full contact data plus short blurbs; “Minimal Contact Only” is a lighter template.

## File map
- `manifest.json` – MV3 config and hotkeys.
- `background.js` – listens for command hotkeys and forwards messages to the active tab.
- `content.js` – scans fields, renders the modal, manages presets, and performs autofill.
- `styles.css` – minimal highlight styling for filled fields.
- `icons/` – simple extension icons.

## Example starter data
The default preset includes fields relevant to the Working Nomads “Senior Support Engineer” flow (`fullName`, `email`, `phone`, `linkedin`, `github`, `website`, `city`, `state`, `country`, `postalCode`, `company`, `currentRole`, `coverLetter`, `about`, etc.). Edit or extend it to match your own profile.
