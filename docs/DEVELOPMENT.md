# Development & Packaging Guide

This guide covers building, testing, and packaging RezMon for development and GNOME Extensions (EGO) distribution.

---

## 1. Repository Layout

```
RezMon/
├── src/                               # Extension source files
│   ├── extension.js                   # Entry point: enable/disable and clock placement
│   ├── prefs.js                       # Preferences entry point
│   ├── metadata.json                  # Extension metadata, UUID & shell versions
│   ├── panel/                         # The top panel indicator
│   │   ├── indicator.js               # PanelMenu.Button: the metric row and the menu
│   │   ├── formatters.js              # Turning samples into panel text
│   │   ├── dashboard.js               # The system overview card in the dropdown menu
│   │   ├── launchers.js               # Discovery and launching of system monitors
│   │   ├── turbo.js                   # The turbo boost controls
│   │   ├── power.js                   # The power mode control
│   │   └── quickSettings.js           # The Quick Settings tile for the turbo boost
│   ├── metrics/                       # Telemetry providers
│   │   ├── cpu.js                     # /proc/stat, cpufreq, thermal zones
│   │   ├── cpuinfo.js                 # The CPU model name and core count
│   │   ├── gpu.js                     # Multi-GPU (NVIDIA, AMD, Intel, VRAM)
│   │   ├── ram.js                     # /proc/meminfo memory
│   │   ├── swap.js                    # /proc/meminfo swap
│   │   ├── disk.js                    # /proc/diskstats I/O & root storage
│   │   ├── net.js                     # Routing priority & interface traffic
│   │   ├── battery.js                 # Battery state from UPower
│   │   └── top.js                     # Process ranking from /proc
│   ├── prefs/                         # Preferences-only modules
│   │   ├── rows.js                    # The row builders used by prefs.js
│   │   └── symbols.js                 # The symbolic icons offered per metric
│   ├── utils/                         # Helper utilities
│   │   ├── file.js                    # Async file reading
│   │   ├── dirs.js                    # Directory listing
│   │   ├── format.js                  # Number and unit formatting
│   │   ├── dbus.js                    # Async calls on the system bus
│   │   └── compat.js                  # Shell version compatibility (shell only)
│   ├── schemas/                       # GSettings schema definition
│   │   └── org.gnome.shell.extensions.rezmon.gschema.xml
│   └── locale/                        # Compiled gettext binaries (.mo)
│       └── es/LC_MESSAGES/rezmon.mo
├── tests/                             # The test suite
│   ├── run.js                         # The runner
│   ├── harness.js                     # A small assertion helper
│   ├── test-format.js                 # Tests for the number formatting
│   ├── test-formatters.js             # Tests for the panel text
│   ├── test-turbo.js                  # Tests for the turbo boost controls
│   └── test-metrics.js                # Tests for the metric providers
├── po/                                # Translation catalogs
│   ├── rezmon.pot                     # Gettext template
│   └── es.po                          # Spanish translation
├── scripts/                           # Build & maintenance scripts
│   ├── compile-locales.py             # Zero-dependency gettext compiler
│   ├── make-pot.py                    # Extracts the translatable strings
│   ├── check-translations.py          # Compares the catalogue with the template
│   ├── check-imports.py               # Checks that imports resolve and are exported
│   ├── check-methods.py               # Checks that calls to methods are defined
│   └── install-test-copy.sh           # Installs the working tree under a test UUID
├── docs/                              # In-depth reference documentation
├── Makefile                           # Development automation
└── README.md                          # Repository overview
```

### Process isolation

GNOME runs the extension and the preferences window in two separate processes,
so a module may only import what both processes have in common:

- `src/utils/file.js`, `src/utils/dirs.js` and `src/utils/format.js` are
  shared by both processes. They import nothing but GIO and GLib.
- `src/utils/compat.js` reads the shell's own resources and is therefore only
  ever imported from `src/panel/`.
- Everything under `src/panel/` and `src/metrics/` runs in the shell process.
- Everything under `src/prefs/` runs in the preferences process.

---

## 2. Building & Testing

### Using `Makefile` (Recommended)

The provided `Makefile` automates all common development tasks:

| Target | Command | Description |
| :--- | :--- | :--- |
| **build** | `make build` | Prepares extension files under `build/`, compiles locales, and compiles GSettings schemas. |
| **install** | `make install` | Builds and installs to `~/.local/share/gnome-shell/extensions/rezmon@azz.lol`, then enables the extension. |
| **reload** | `make reload` | Alias for `make install` to refresh active files. |
| **uninstall** | `make uninstall` | Disables and removes the extension from the local extensions directory. |
| **zip** | `make zip` | Creates a production-ready package zip (`rezmon@azz.lol.zip`) compliant with EGO submission guidelines. |
| **pot** | `make pot` | Scans all JS files and updates the gettext template `po/rezmon.pot`. |
| **mo** | `make mo` | Compiles all `.po` files in `po/` to `.mo` binaries under `locale/`. |
| **test** | `make test` | Runs the test suite under `gjs`. |
| **lint** | `make lint` | Checks the JavaScript syntax, the GSettings schema, `metadata.json`, the imports and the method calls. |
| **check** | `make check` | Runs `lint` and then `test`. |
| **clean** | `make clean` | Cleans up the `build/` directory. |

### The Test Suite

The tests use GJS only, so they run anywhere the extension can be built:

```bash
make test
```

Three groups are covered:

- `utils/format.js` — the number and unit formatting.
- `panel/formatters.js` — the text that ends up in the panel.
- `panel/turbo.js` — the turbo boost controls, and the kernel attributes they
  use.
- `metrics/` — the providers, against the real `/proc` and `/sys` of the
  machine the tests run on.

### Direct Bash Build (Without `make`)

If `make` is unavailable on your system, execute the following shell commands to install RezMon locally:

```bash
UUID=$(grep -Po '"uuid":\s*"\K[^"]+' src/metadata.json)
BUILD="build/${UUID}"
EXTDIR="$HOME/.local/share/gnome-shell/extensions/${UUID}"

# 1. Prepare build directory
rm -rf build && mkdir -p "${BUILD}" && cp -r src/* "${BUILD}/"

# 2. Compile gettext translations and schemas
python3 scripts/compile-locales.py "${BUILD}/locale"
glib-compile-schemas "${BUILD}/schemas"

# 3. Install to local GNOME Shell directory
mkdir -p "${EXTDIR}" && cp -r "${BUILD}/." "${EXTDIR}/"

# 4. Enable extension
gnome-extensions enable "${UUID}"
```

---

## 3. GNOME Extensions (EGO) Packaging Rules

When submitting updates to [extensions.gnome.org (EGO)](https://extensions.gnome.org), packages must adhere strictly to review guidelines:

1. **No `gschemas.compiled` in the Release ZIP**:
   EGO reviews will fail if `gschemas.compiled` is bundled inside the archive. The schema must be distributed as the raw XML file in `schemas/org.gnome.shell.extensions.rezmon.gschema.xml`. The client machine compiles schemas automatically upon installation.
   *`make zip` automatically excludes `*gschemas.compiled*`.*

2. **Archive Root Structure**:
   The contents of `src/` must reside directly at the root of the ZIP file (i.e. `metadata.json`, `extension.js`, `prefs.js` at the top level), never nested inside an enclosing parent folder.

3. **No Synchronous Process Spawning**:
   Subprocesses must be spawned asynchronously via `Gio.Subprocess` with `communicate_utf8_async`. Calling `GLib.spawn_command_line_sync` or `GLib.spawn_sync` freezes the GNOME Shell Wayland compositor and will be rejected in review.

4. **Resource Management**:
   Always close `GFileEnumerator` handles via `enumerator.close(null)` in a `finally` block to prevent file descriptor leaks. The `src/utils/dirs.js` helper does this for every directory that is listed.

5. **The code must be your own**:
   EGO rejects extensions that show the signs of being generated by a language
   model: a lot of code that does nothing, inconsistent naming and style, API
   calls that do not exist, and comments that explain the code line by line.
   The rules allow AI to be used as a learning aid or as a code completion
   tool, but the author has to be able to justify and explain what is
   submitted.

   In practice this means the following, and RezMon follows all of them:

   - Every module has one job, and the files stay small enough to read.
   - The metric providers share one signature and one way of being called.
   - Nothing is wrapped in a `try`/`catch` that cannot throw, and there are no
     empty `catch` blocks.
   - No lifecycle flags such as `_destroyed`; a `Gio.Cancellable` that is
     cancelled in `destroy()` takes their place.
   - The panel and the menu are drawn with the shell's own widgets rather
     than with characters that imitate them.
   - The tests in `tests/` show that the behaviour is understood.

   See the [review guidelines](https://gjs.guide/extensions/review-guidelines/review-guidelines.html)
   and the [best practices](https://gjs.guide/extensions/review-guidelines/best-practices.html).

6. **Privileged writes**:
   The turbo boost controls in `src/panel/turbo.js` write to a kernel attribute
   that belongs to `root`. The write goes through `pkexec`, and the command
   that runs is fixed: an absolute path to the shell, and an attribute that
   comes from the list of knobs in that module, never from the user. No helper
   script is used, because an extension is installed in a directory that
   belongs to the user, and a privileged script in there could be changed by
   the user, which the guidelines do not allow.

---

## 4. Supporting Several Shell Versions

RezMon supports GNOME Shell 45 through 51. The differences between those
releases are handled in one place, `src/utils/compat.js`, rather than with
checks scattered through the code:

| Change | Shell | Handling |
| :--- | :--- | :--- |
| `St.BoxLayout:vertical` removed in favour of `:orientation` | 48 → 51 | `verticalBoxProps()` picks the property that the running shell understands. |
| `St.BoxLayout:spacing` is a style property, not a GObject property | all | The spacing is set with `style: 'spacing: 6px;'`. |

Everything else that RezMon uses has the same shape in all of the supported
releases, which was checked against the upstream sources of 45.0 and 51.0.

---

## 5. Code Verification Checklist

Before committing code or submitting release packages, run these quick sanity checks:

```bash
# 1. Run the test suite and the lint checks
make check

# 2. Validate JavaScript syntax
node -c src/extension.js src/prefs.js src/panel/*.js src/metrics/*.js src/prefs/*.js src/utils/*.js

# 3. Validate GSettings XML schema
glib-compile-schemas --strict src/schemas/ && rm -f src/schemas/gschemas.compiled

# 4. Validate metadata.json
python3 -m json.tool src/metadata.json > /dev/null

# 5. Check that the translation catalogue matches the template
python3 scripts/check-translations.py

# 6. Verify release zip contents (ensuring no gschemas.compiled)
make zip
unzip -l rezmon@azz.lol.zip | grep gschemas.compiled || echo "Clean: Ready for EGO"
```

---

## 6. Reloading After a Change

GNOME Shell imports an extension module **once per session**:

```js
extensionModule = await import(extensionJs.get_uri());
// Extensions can only be imported once, so add a property to avoid
// attempting to re-import an extension.
extension.isImported = true;
```

The module is cached by its URL for the lifetime of the shell process, so
disabling and enabling the extension again runs the code that was loaded at
the start of the session, not the code on disk. The `ReloadExtension` method
of `org.gnome.Shell.Extensions` exists in the interface but is deprecated and
does not work.

That leaves one way to pick up a change:

| Approach | What it does |
| :--- | :--- |
| **Log out and back in** | The only way to load new code. `loginctl terminate-session $(loginctl list-sessions --no-legend \| awk '$NF=="user"{print $1}')` ends the session; the next login loads the current files. |
| **Restart the shell** | `Alt+F2` then `r` restarts GNOME Shell on X11. |
| **A second extension** | `scripts/install-test-copy.sh` installs the working tree under a throwaway UUID, so it is a separate module with its own schema. It still needs a session restart to be picked up, but it keeps the settings of the installed extension untouched while a change is being tried out. |

The test copy uses its own schema, so it does not touch the settings of the
installed extension:

```bash
./scripts/install-test-copy.sh
gnome-extensions enable rezmontest@azz.lol
journalctl _COMM=gnome-shell -f
```
