# RezMon (Resource Monitor)

A minimalist, high-performance system resource monitor for the GNOME Shell top panel. RezMon provides real-time tracking of CPU, Multi-GPU, RAM, SWAP, Disk I/O, Root Storage, and Network statistics with threshold alerts, an interactive live dropdown dashboard, and deep visual styling.

![Resource Monitor Screenshot](./screenshots/Full%20View.png)

## Highlights & Features

- **CPU Monitoring**: Usage percentage, average core frequency (GHz), and core temperature (℃ / ℉).
- **Multi-GPU & VRAM**: 
  - Supports **NVIDIA**, **AMD Radeon**, and **Intel Graphics** (Auto, Dedicated, or Integrated selection).
  - Usage %, clock speed, temperature, and dedicated/shared VRAM (Used, Free, %).
  - Laptop power-saving: Preserves discrete GPU D3cold sleep on battery and shows `(Sleep)` with all other GPU metrics hidden while suspended.
- **RAM & SWAP**: Memory usage, free memory, and dedicated swap tracking with color-coded alerts. Used % and free % can be enabled independently.
- **Disk I/O & Storage**: Real-time read/write throughput rates and root (`/`) storage utilization.
- **Network Bandwidth**: Live download (↓) and upload (↑) bandwidth, automatic default route or specific interface selection (Wi-Fi, Ethernet, VPN), and fractional precision.
- **Battery**: Charge percentage and the time left while discharging or to full while charging, from UPower over D-Bus, as an optional panel metric and in the dashboard.
- **Power Mode**: Switch between the power profiles that power-profiles-daemon offers (Power Saver, Balanced, Performance) from the dropdown menu.
- **Live System Overview Dashboard**: Real-time popup overview with themed progress bars for all hardware, top 3 CPU and Memory processes, and quick-launch system monitors (*GNOME System Monitor, Resources, btop, htop*). The process list is read straight from `/proc`, so the CPU usage shows the current load of a process rather than its average since it started.
- **Turbo Boost Controls**: On Intel hardware that exposes it, the dropdown menu gets a switch that turns the turbo boost on and off, and a submenu that caps the maximum performance. The CPU chip in the panel is marked while the processor is not running at full power. The same turbo switch is also available as a **Quick Settings** tile next to the system toggles.
- **Customizable Layout & Styling**:
  - Display modes: **Text Only** (`CPU`, `RAM`), **Icons Only**, **Icons & Text**, or **Value Only** (brackets only).
  - Dynamic drag/move metric ordering.
  - Panel box positioning (Left, Center, Right) and optional centered Ubuntu date/clock repositioning (notifications stay centered).
  - **Panel Fit** controls (compact units + adjustable text size) for showing every metric within GNOME's half-panel width limit.
  - Custom brackets, delimiters, spacing, update intervals (1–5s), and yellow/red warning thresholds.
  - **Metric icons**: each metric is marked with a symbolic icon from the current theme, and every icon can be changed.

## Compatibility

- **GNOME Shell**: `45`, `46`, `47`, `48`, `49`, `50`, and `51`
- **Display Server**: Wayland & X11
- **Platform**: Linux (x86_64, aarch64)

## Installation

### Method 1: GNOME Extensions Website (Recommended)
Install with one click from the official [GNOME Extensions - RezMon](https://extensions.gnome.org/extension/6952/rezmon/) page.

### Method 2: From Source
```bash
git clone https://github.com/ezyway/RezMon.git
cd RezMon
make install
```
*(If `make` is unavailable, see the zero-dependency bash install in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).)*

## Detailed Documentation

For in-depth guides, telemetry architecture, and customization details, see the `docs/` folder:

| Guide | Description |
| :--- | :--- |
| 📖 [**Hardware & GPU Guide**](docs/HARDWARE_GPU.md) | Multi-GPU handling, NVIDIA D3cold sleep, AMD/Intel sysfs, thermal sensors, and network routing. |
| 🎨 [**Configuration & Styling**](docs/CONFIGURATION.md) | Display styles (Text, Icons, Compact), metric ordering, panel & clock repositioning, and alert colors. |
| 🛠️ [**Development & Packaging**](docs/DEVELOPMENT.md) | Makefile targets, the test suite, bash build steps without make, EGO packaging rules, and code verification. |
| 🌐 [**Translations (i18n)**](docs/TRANSLATIONS.md) | Contributing new language translations via Gettext PO files and compiling locales. |

## Development

```bash
make check     # lint the sources and run the test suite
make install   # build and install into the local GNOME Shell
```

## Credits & License

- Based on the [System Monitor Tray Indicator](https://github.com/michaelknap/gnome-system-monitor-indicator) by Michael Knap.
- Licensed under the [MIT License](LICENSE).
