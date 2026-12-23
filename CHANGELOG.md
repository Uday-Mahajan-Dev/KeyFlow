# Changelog

All notable changes to **KeyFlow** will be documented in this file.

## [0.2.0] - 2026-12-23

### Added
- **Jupyter Notebook Category:** Added 10 native `.ipynb` notebook actions (`Add Code Cell Above/Below`, `Add Markdown Cell Above/Below`, `Add Text Cell Above/Below`, `Run All Cells`, `Run All Cells From Current`, `Clear All Cell Outputs`, `Delete Current Cell`) scoped to `notebookEditorFocused`.
- **Conflict & Context Integration:** Added `notebookEditorFocused` disjoint-focus handling and common native VS Code notebook default shortcuts to conflict detection, plus `Jupyter Notebook` category filtering and search in the Shortcut Manager UI.

## [0.1.0] - 2026-12-23

### Added
- **Cross-Platform Shortcut Normalization:** Canonical chord parsing (`ctrl+shift+alt+meta`), `ctrlcmd`/`cmdorctrl`/`mod` resolution, 2-chord sequences, and OS-aware display formatting.
- **Host Detection:** Automatic detection for Visual Studio Code and standalone Google Antigravity IDE, with `User/keybindings.json` path resolution.
- **4-Layer Conflict Detection:** Classifies shortcuts as `blocked`, `conflicting`, `contextual`, `available`, or `unverified`; protects critical OS/editor shortcuts (`Ctrl+C`, `Ctrl+V`, `Ctrl+S`, etc.) and Antigravity shortcuts when active; respects `-command` unbindings.
- **Safe JSONC Persistence:** Preserves comments and formatting via `jsonc-parser`, creates timestamped `.bak` backups before writes, verifies SHA-256 content hashes before writing, aborts on malformed JSONC or external modification, and scopes edits/resets to `keyflow.*` commands only.
- **Full Keyboard-Controlled Native Explorer (17 Commands):** Focus Explorer, return to active editor, next/previous item, expand/collapse folder, open/select item, reveal active file, select parent folder, create file/folder, rename, confirmed delete, active-editor file duplication, toggle terminal, toggle Explorer sidebar, and close active editor.
- **Lightweight Management Webview UI:** Search, category filters, 5-status conflict badges, modal-isolated keyboard recorder (`Esc` to cancel, 2-chord support), enable/disable toggles (`setContext`), scoped Reset KeyFlow Defaults, and portable JSON Profile Import/Export.
