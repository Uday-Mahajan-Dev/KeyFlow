# KeyFlow

**KeyFlow** is a custom keyboard shortcut manager and keyboard-first native File Explorer controller for **Visual Studio Code** and **standalone Google Antigravity IDE**.

- **Repository:** [github.com/Uday-Mahajan-Dev/KeyFlow](https://github.com/Uday-Mahajan-Dev/KeyFlow)
- **Issues:** [github.com/Uday-Mahajan-Dev/KeyFlow/issues](https://github.com/Uday-Mahajan-Dev/KeyFlow/issues)

---

## Purpose

Many everyday IDE operations—navigating nested Explorer trees, creating files or folders inside a specific directory, or toggling views—often interrupt flow by requiring mouse clicks or menu navigation. KeyFlow lets you assign custom shortcuts to these workflows safely, prevent conflicts before writing to `keybindings.json`, and control the **actual native File Explorer** entirely from the keyboard.

---

## Main Features

![KeyFlow Shortcut Manager running in Visual Studio Code](assets/screenshots/keyflow-shortcut-manager.png)

*KeyFlow Shortcut Manager running in Visual Studio Code*

- **Custom Shortcut Manager (Webview UI):** Search actions, filter by category (`Explorer`, `Files`, `Workbench`, `Jupyter Notebook`), assign or edit shortcuts via an isolated keyboard recorder, toggle individual actions on/off, and reset KeyFlow-managed shortcuts without touching unrelated user bindings.
- **4-Layer Conflict Detection & Honest Statuses:** Evaluates shortcuts against KeyFlow assignments, protected OS/editor/Antigravity shortcuts, user `keybindings.json`, installed extension manifests, and a curated VS Code default snapshot.
- **Safe JSONC Persistence:** Preserves comments and formatting via `jsonc-parser`, creates timestamped `.bak` backups before edits, re-reads and verifies SHA-256 content hashes before writing, and aborts safely on malformed JSONC or external modifications.
- **Full Keyboard-Controlled Native Explorer:** Interacts directly with VS Code's native Explorer tree and selection state—never a simulated tree or decoration overlay.
- **Portable Profile Import/Export:** Export your KeyFlow shortcuts to JSON and import them on another machine with full schema validation and per-entry conflict checks.
- **Jupyter Notebook Keyboard Productivity:** Dedicated `Jupyter Notebook` category for `.ipynb` cell creation, execution, output clearing, and deletion—scoped strictly to `notebookEditorFocused`.

---

## Supported Environments

| Environment                           | Status                                            | Notes                                                                                                                                                                                                                                                 |
|:--------------------------------------|:--------------------------------------------------|:------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Visual Studio Code (`>=1.85.0`)**   | **Tested (Automated + Manual)**                   | Verified via unit tests (`42/42`) and `@vscode/test-electron` integration tests (`2/2`) on VS Code `1.151.1`. Interactive inline-input flows (`newFile`, `newFolder`, `renameFile`, `deleteFile`) require manual testing.                             |
| **Standalone Google Antigravity IDE** | **Statically Verified / Manual Testing Required** | Host detection, `User/keybindings.json` path resolution, and Antigravity-specific reserved shortcuts (`Ctrl+L`, `Ctrl+I`, `Ctrl+Shift+L`, `Ctrl+Shift+I`) are unit-tested. Live execution in standalone Antigravity IDE requires manual verification. |

> KeyFlow targets Visual Studio Code and standalone Google Antigravity IDE specifically; compatibility with other VS Code forks is not claimed.

---

## Installation (GitHub Releases VSIX)

Download `keyflow-0.1.0.vsix` from [GitHub Releases](https://github.com/Uday-Mahajan-Dev/KeyFlow/releases).

### Visual Studio Code
1. Download `keyflow-0.1.0.vsix` from [GitHub Releases](https://github.com/Uday-Mahajan-Dev/KeyFlow/releases).
2. Open Visual Studio Code.
3. Open the **Extensions** view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
4. Open the **Extensions** menu (`...` More Actions).
5. Choose **Install from VSIX...**.
6. Select the downloaded `keyflow-0.1.0.vsix` file.

*(Alternatively, via CLI: `code --install-extension keyflow-0.1.0.vsix`)*

### Standalone Google Antigravity IDE
1. Download `keyflow-0.1.0.vsix` from [GitHub Releases](https://github.com/Uday-Mahajan-Dev/KeyFlow/releases).
2. Open standalone Antigravity IDE.
3. Open its VS Code-compatible **Extensions** view and choose **Install from VSIX...** from the menu (`...`).
4. Select the downloaded `keyflow-0.1.0.vsix` file.
5. Verify **KeyFlow: Open Shortcut Manager** appears in the Command Palette and works as expected.

---

## Opening the Shortcut Manager

1. Open the Command Palette (`Ctrl+Shift+P` on Windows/Linux, `Cmd+Shift+P` on macOS).
2. Run **`KeyFlow: Open Shortcut Manager`** (`keyflow.openManager`).

---

## Assigning & Managing Shortcuts

1. Use the search bar or category tabs (`All`, `Explorer`, `Files`, `Workbench`, `Jupyter Notebook`) to locate an action.
2. Click **Assign** (or **Edit**) to open the modal keyboard recorder.
   - The recorder captures keystrokes **only** while the modal is open.
   - Press your desired modifier + key combination (or click **+ Add 2nd Chord** for a two-chord sequence).
   - Press **`Esc`** at any time to cancel without modifying existing assignments.
   - Modifier-only presses are ignored safely until a non-modifier key is pressed.
3. Review the live conflict badge and explanation, then click **Save Shortcut** (disabled automatically for `Blocked`, `Conflicting`, or `Unverified` shortcuts).
4. Use the **Enabled** checkbox to toggle an action via `setContext` without losing its shortcut, **Remove** to delete a single KeyFlow binding, or **Reset KeyFlow Defaults** to remove only KeyFlow-owned entries from `keybindings.json`.

---

## Conflict Detection

Because VS Code's Extension API does not expose the compiled runtime keybinding table and arbitrary `when` expressions cannot be evaluated statically, KeyFlow inspects four layers and classifies each shortcut honestly:

| Status          | Meaning                                                                                                                                                     | Assignable? |
|:----------------|:------------------------------------------------------------------------------------------------------------------------------------------------------------|:------------|
| **Blocked**     | Protected critical OS/editor shortcut (e.g., `Ctrl+C`, `Ctrl+V`, `Ctrl+S`, `Alt+F4`) or active Antigravity shortcut (`Ctrl+L`, `Ctrl+I`, etc.).             | No          |
| **Conflicting** | Clashes with another KeyFlow assignment, user `keybindings.json` entry, extension contribution, or built-in default snapshot in an overlapping scope.       | No          |
| **Contextual**  | Shares a chord with another binding that has a clearly disjoint `when` clause (e.g., `filesExplorerFocus` vs. `editorTextFocus`) or a chord-prefix overlap. | Yes         |
| **Available**   | No conflict found in inspectable sources (internal runtime table still cannot be queried via API).                                                          | Yes         |
| **Unverified**  | `keybindings.json` is malformed or unreadable; writes are aborted safely.                                                                                   | No          |

---

## Native Explorer Keyboard Navigation

KeyFlow wraps native workbench/Explorer commands behind an isolated adapter (`WorkbenchAdapter`):

| Action                         | Command ID                        | Suggested Shortcut |
|:-------------------------------|:----------------------------------|:-------------------|
| Focus Explorer                 | `keyflow.explorer.focus`          | `Alt+E`            |
| Return to Active Editor        | `keyflow.explorer.returnToEditor` | `Alt+Q`            |
| Next Explorer Item             | `keyflow.explorer.next`           | `Alt+J`            |
| Previous Explorer Item         | `keyflow.explorer.previous`       | `Alt+K`            |
| Expand Selected Folder         | `keyflow.explorer.expand`         | `Alt+L`            |
| Collapse Selected Folder       | `keyflow.explorer.collapse`       | `Alt+H`            |
| Open / Select Explorer Item    | `keyflow.explorer.select`         | —                  |
| Reveal Active File in Explorer | `keyflow.explorer.revealActive`   | `Alt+Shift+E`      |
| Select Parent Folder           | `keyflow.explorer.selectParent`   | `Alt+U`            |

---

## File, Folder & Workbench Operations

- **Create New File (`keyflow.file.newFile`)** & **Create New Folder (`keyflow.file.newFolder`):** Focuses the native Explorer on its preserved selection and invokes native creation:
  - **Folder selected** → creates inside that folder.
  - **File selected** → creates as a sibling in that file's parent folder.
  - **Nothing selected** → creates at the workspace root.
- **Rename (`keyflow.file.rename`):** Triggers native inline rename on the selected Explorer item.
- **Delete (`keyflow.file.delete`):** Triggers native delete on the selected Explorer item; if `explorer.confirmDelete` is `false`, KeyFlow prompts with a modal confirmation first.
- **Duplicate Active File (`keyflow.file.duplicateActive`):** Duplicates the active editor file (or `explorer/context` target URI) via `vscode.workspace.fs.copy` with overwrite confirmation.
- **Workbench:** `keyflow.workbench.openTerminal`, `keyflow.workbench.toggleExplorer`, `keyflow.workbench.closeActiveEditor`.

---

## Jupyter Notebook Operations

All notebook actions are scoped to `notebookEditorFocused` so they never interfere with normal source code editing, and operate directly on the active native notebook editor.

| Action | Command ID | Suggested Shortcut |
| :--- | :--- | :--- |
| Add Code Cell Above | `keyflow.notebook.addCodeAbove` | `Ctrl+Shift+Alt+K` |
| Add Code Cell Below | `keyflow.notebook.addCodeBelow` | `Ctrl+Shift+Alt+J` |
| Add Markdown Cell Above | `keyflow.notebook.addMarkdownAbove` | `Ctrl+Shift+Alt+M` |
| Add Markdown Cell Below | `keyflow.notebook.addMarkdownBelow` | `Ctrl+Shift+Alt+N` |
| Add Text Cell Above | `keyflow.notebook.addTextAbove` | — |
| Add Text Cell Below | `keyflow.notebook.addTextBelow` | — |
| Run All Cells | `keyflow.notebook.runAll` | `Ctrl+Shift+Alt+R` |
| Run All Cells From Current | `keyflow.notebook.runFromCurrent` | `Ctrl+Shift+Alt+E` |
| Clear All Cell Outputs | `keyflow.notebook.clearAllOutputs` | `Ctrl+Shift+Alt+O` |
| Delete Current Cell | `keyflow.notebook.deleteCell` | `Ctrl+Shift+Alt+Backspace` |

- **Text vs. Markdown Cells:** Standard `.ipynb` notebooks only define two cell kinds (`Code` and `Markup`). In VS Code and Antigravity, Text cells and Markdown cells map to the same native `Markup` cell type.
- **Execution Requirements:** Running cells (`Run All Cells`, `Run All Cells From Current`) requires a working notebook kernel (such as Python + the Jupyter extension) in VS Code or Antigravity IDE.

---

## Profile Import & Export

- **Export Profile:** Saves current KeyFlow assignments to a portable `schemaVersion: 1` JSON file.
- **Import Profile:** Validates JSON structure, `schemaVersion`, `actionId`s, duplicate entries, and shortcut syntax, then runs 4-layer conflict detection on every entry before writing safe entries to `keybindings.json`. Unrelated user keybindings are never overwritten.

---

## Testing & Verification

```powershell
# Strict TypeScript checks (extension + webview), production bundle, and 42 unit tests
npm test

# Production build
npm run build:prod

# VS Code Extension Host integration tests (@vscode/test-electron)
npm run test:integration
```

---

## Known Limitations

- **Runtime Keybinding Table:** VS Code's Extension API does not expose compiled built-in keybindings or full `when`-expression evaluation.
- **Arbitrary Explorer-Selected File Duplication:** Deferred until a reliable supported selection API exists; `duplicateActive` operates on the active editor file or `explorer/context` URI.
- **`explorer.autoReveal`:** When enabled (VS Code default), switching editor tabs updates the native Explorer selection to the newly focused file.
- **Select Parent (`keyflow.explorer.selectParent`):** Delegates to `list.collapse`; if an expanded folder is selected, the first invocation collapses it and the second moves selection to its parent.
- **Notebook Kernel Execution:** `Run All Cells` and `Run All Cells From Current` invoke VS Code's native notebook execution commands (`notebook.execute`, `notebook.cell.executeCellAndBelow`) and require an active kernel in VS Code or Antigravity IDE; automated integration tests verify cell insertion, output clearing, cell deletion, and command availability, while live kernel execution requires manual verification.

---

## Screenshots

- [x] KeyFlow Shortcut Manager (dark theme) showing search, category tabs, and conflict badges ([view](assets/screenshots/keyflow-shortcut-manager.png)).
---

## License

Licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for details.
