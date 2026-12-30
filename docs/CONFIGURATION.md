# Preferences & Customization Guide

RezMon features an intuitive, modern configuration interface built with GTK4 and Libadwaita (`adw-gtk3` / `libadwaita`). Open preferences anytime by clicking **RezMon** on the panel and selecting **Open Settings**, or via the GNOME **Extensions** application.

---

## 1. Status Bar Display Modes

In the **Appearance** settings page, you can choose between four distinct display styles:

| Mode | Appearance Example | Description |
| :--- | :--- | :--- |
| **Text Only** *(Default)* | `CPU(45% | 3.20GHz) RAM(4.2G)` | Standard metric identification labels. |
| **Icons Only** | `(45% | 3.20GHz) (4.2G)` | The metric icons are drawn as real icons next to the values, without the text labels. |
| **Icons & Text** | `CPU(45% | 3.20GHz) RAM(4.2G)` | Both the icon and the text label are shown. |
| **Value Only (No Labels)** | `(45% | 3.20GHz) (4.2G)` | Hides all labels and icons, showing only the telemetry values inside brackets. |

The icons are **symbolic icons from the current icon theme**, not characters, so
they follow the light and dark theme and scale with the panel text size. The
icon of every metric can be changed under **Metric Icons**; the choices are
listed with a preview of the icon next to them, and any other icon name from
the theme can be typed in the custom field.

---

## 2. Metric Ordering & Component Visibility

### Component Toggles
Under the **General** page, you can independently enable or disable any of the 7 core components on the status bar:
- **Show CPU**
- **Show GPU**
- **Show RAM**
- **Show SWAP**
- **Show DISK**
- **Show NET**
- **Show Battery**

### Dynamic Metric Sequence
Under the **Metric Display Order** section on the General page, you can customize the order in which enabled metrics appear on your top panel.
- Use the **Up (`▲`)** and **Down (`▼`)** buttons to arrange metrics into any order (e.g. `RAM` $\to$ `CPU` $\to$ `NET`).
- Click **Reset** to restore the default sequence (`CPU` $\to$ `GPU` $\to$ `RAM` $\to$ `SWAP` $\to$ `DISK` $\to$ `NET` $\to$ `BATTERY`).

---

## 3. Panel & Clock Repositioning

Under the **Misc** page, RezMon provides deep layout options for integrating into custom desktop setups:

### Panel Position & Priority
- **Panel Position**: Place RezMon in the **Right (Default)**, **Center**, or **Left** box of the GNOME top bar.
- **Panel Order Index / Priority**: Set an integer index (0–30) to position RezMon relative to other panel extensions or system tray icons.

### Ubuntu Centered Clock Repositioning
Ubuntu and GNOME place the date and clock menu in the center panel box by default. If you prefer your system telemetry in the center, or want an uncluttered panel:

- **Reposition the System Clock**: **Off by default.** RezMon does not touch the clock unless this is switched on, because the clock belongs to GNOME rather than to the extension.
- **Clock Position**: Move the date/clock menu to **Left**, **Right**, or keep it **Center (Default)**.
- **Notifications Stay Centered**: Only the date/clock menu is repositioned. Incoming notification banners remain centered and are not dragged to the left or right with the clock.
- **Safe Restoration**: When RezMon is disabled, or the setting is switched off again, the date/clock menu is automatically returned to its original parent container and index.

---

## 4. Visual Styling & Appearance

Configure formatting details under the **Appearance** page:

- **Brackets**: Choose between parentheses `( )`, square brackets `[ ]`, or curly braces `{ }`.
- **Delimiter**: Select between vertical bar `|`, hyphen `-`, tilde `~`, slash `/`, backslash `\`, colon `:`, semicolon `;`, plus `+`, equals `=`, or a space.
- **Spacing**: Choose between `Small` (2 spaces), `Normal` (4 spaces), or `Wide` (8 spaces) padding between metric sections.
- **Temperature Unit**: Choose **Celsius (℃)** or **Fahrenheit (℉)**. Temperature values and alert thresholds automatically convert.

### Fitting Every Metric on the Panel

GNOME Shell limits each panel side (left and right) to roughly half the screen width. If you enable every metric, a long text-mode monitor string can be clipped at the end. Use the **Panel Fit** group on the Appearance page:

- **Compact Panel (Fit All Metrics)**: Abbreviates units (`GHz` → `G`, `GB` → `G`, `MB/s` → `M`), removes spaces around delimiters, tightens the gap between metrics, and defaults the panel text to **8 pt**.
- **Panel Text Size**: Override the automatic size. `0` means *auto* — the theme size normally, or 8 pt when Compact Panel is enabled.
- **More room**: Choosing **Icons Only** or **Value Only** frees additional width. If the clock is moved out of the center, placing RezMon in the **Center** panel box gives it the full half-screen width instead of sharing the right box with the system menu.

---

## 5. Alert Thresholds & Update Interval

### Color Coding
When hardware metrics exceed configured thresholds, values are colored to provide immediate visual feedback:
- **Normal**: Matches system theme foreground color.
- **Warning**: Highlighted in **Yellow** (`#f1c40f`).
- **Critical**: Highlighted in **Red** (`#ff5555`).

### Configurable Thresholds (Misc Page)
- **Usage Warning Threshold (%)**: Default `70%`.
- **Usage Critical Threshold (%)**: Default `90%`.
- **Temperature Warning Threshold**: Default `75℃` (`167℉`).
- **Temperature Critical Threshold**: Default `85℃` (`185℉`).

### Update Interval
Configure the status bar polling cadence between **1** and **5** seconds. *(Note: When the dropdown menu is opened, the system overview dashboard automatically switches to a live 1-second refresh cadence for responsive telemetry, then returns to your configured interval when closed).*

---

## 6. Popup System Overview & App Launchers

Clicking the indicator opens the live **System Status Overview** popup:

- **Visual Progress Bars**: A progress bar for CPU, RAM, SWAP, GPU, and root storage, drawn with the GNOME Shell bar component so that it follows the theme.
- **Top Resource Consumers**: Top 3 processes sorted by CPU and Memory usage.
- **System Monitor Launchers**: Automatically detects installed monitors and creates one-click launchers:
  - **GUI Monitors**: *GNOME System Monitor*, *Resources*, *Mission Center*.
  - **CLI Monitors**: *btop*, *htop*. Terminal monitors launch automatically in your installed terminal (*kitty*, *alacritty*, *ptyxis*, *wezterm*, *foot*, *gnome-terminal*, *xterm*).

---

## 7. Turbo Boost Controls

On a machine with an Intel processor that exposes the turbo boost, the dropdown
menu gets two controls of its own:

- **Turbo Boost**: A switch that turns the turbo boost on and off.
- **Maximum Performance**: A submenu that caps the performance the governor is
  allowed to ask for (100 %, 75 %, 50 % or 25 %).

Both controls are only added when the machine actually has the attributes for
them, so the menu looks the same everywhere else.

### Which attribute is used

| Driver | Attribute | Meaning |
| :--- | :--- | :--- |
| `intel_pstate` in active mode | `/sys/devices/system/cpu/intel_pstate/no_turbo` | `1` turns the turbo off |
| Generic `cpufreq` driver | `/sys/devices/system/cpu/cpufreq/boost` | `1` turns the turbo on |

The current state is read straight from the kernel, so the switch shows what
the machine is really doing, and not what was last asked for.

### The marker in the panel

While the CPU is on the panel, the chip carries a marker when the processor is
not running at full power:

| State | Marker | Icon |
| :--- | :--- | :--- |
| Turbo boost off | The boost is paused | `media-playback-pause-symbolic` |
| Performance capped below 100 % | The performance is limited | `dialog-warning-symbolic` |
| Turbo boost on, no cap | Nothing | — |

A processor that runs at full power is not marked at all, so the marker only
appears when something is actually restricted.

### Why a password is asked for

The attributes belong to `root`, so writing to them needs a privileged
process. RezMon uses `pkexec` for it, which means the desktop asks for the
password the first time. The credential is kept for a few minutes, so
switching the turbo on and off in a row only asks once.

The command that runs is fixed: `/usr/bin/pkexec /bin/sh -c 'echo <value> > <attribute>'`,
where the attribute comes from the list above and the value is either `0` or
`1`. No helper script is used, because an extension is installed in a
directory that belongs to the user, and a privileged script in there could be
changed by the user.

If the authentication is cancelled, or the write fails, the switch goes back to
the state the kernel reports and a notification says what happened.


---

## 8. Battery

The battery is read from UPower over the system bus. On a machine without a
battery the battery metric is left out, so nothing changes on a desktop.

- **Show Battery** (General page) adds the battery to the panel. It is off by
  default, because GNOME already shows the battery in its own quick settings.
- **Battery** page: choose between the percentage and the time remaining. The
  time is the time until empty while discharging and the time until full while
  charging.

In the panel the metric looks like `BAT(85% | 1h 30m)`, and the battery always
has a row in the dropdown dashboard with a progress bar, the percentage and the
time or the charging state.

The battery is read from
`/org/freedesktop/UPower/devices/DisplayDevice`, which is the battery as the
desktop sees it: the combined view when a machine has more than one battery,
and an empty one when it has none.

---

## 9. Power Mode

power-profiles-daemon exposes the power mode as the `ActiveProfile` property of
`org.freedesktop.UPower.PowerProfiles`. When the daemon is running, the dropdown
menu gets a **Power Mode** submenu with the profiles it offers, usually:

- **Power Saver**
- **Balanced**
- **Performance**

The active profile is marked with a tick, and choosing another one switches to
it straight away. Unlike the turbo boost controls, no password is needed: the
daemon runs as the user's session service and accepts the change over D-Bus.

The list of profiles comes from the daemon rather than from a fixed list, so a
machine with a different set of profiles gets its own set in the menu.

---

## 10. Quick Settings Tile

When the machine has a turbo boost to switch, RezMon also adds a **Turbo
Boost** tile to the Quick Settings menu, next to the system toggles. It does
the same thing as the switch in the extension menu: it shows whether the turbo
boost is on and switches it when clicked. It is the same `TurboControl`, so
the password prompt and the way failures are reported are the same.

The tile is refreshed every time the Quick Settings menu opens, so it always
shows what the kernel reports rather than what was last asked for. On a
machine without the attribute the tile is not added.
