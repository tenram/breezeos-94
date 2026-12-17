# BreezeOS-94 (Version 0.3)
## Desktop & Application Visual-Language Specification
**Architecture & Design System Manual — Simulated Caribbean Home-Office Desktop**

---

## 1. Design Philosophy & Caribbean Retro-Office Worldbuilding

BreezeOS-94 is an authorized simulated operating environment evoking a high-performance workstation located in a sunlit, fan-cooled Caribbean home office circa 1994–1998. The visual language blends the mechanical tactility, high-contrast bevels, and crisp bitmap density of late-1990s desktop operating systems (Windows 95/NT 4.0, NeXTSTEP, OS/2 Warp 4, BeOS) with warm architectural cues from coastal trade-wind life: sun-bleached ABS plastics, oiled teak wood, weathered sea-glass aqua, galvanized nautical hardware, and vibrant tropical accents.

```
+--------------------------------------------------------------------------+
|  [BreezeOS-94 Engine]                                                    |
|                                                                          |
|  +----------------------------+     +----------------------------------+ |
|  | Three.js Spatial Layer     |     | React DOM Window Management Layer| |
|  | - Teak Desk Surface        | <-> | - 2D Window Chrome & Bevel Physics| |
|  | - Humid Light & Sun Glare  |     | - Winamp-style Spotify Player    | |
|  | - CRT Shadow Projection    |     | - Simulated Microservice Windows | |
|  +----------------------------+     +----------------------------------+ |
+--------------------------------------------------------------------------+
```

### 1.1 Core Tenets
1. **Physicality & Relief**: Every interactive element obeys a single directional light source located at the top-left (135° diagonal). Surfaces are either pushed out (`outset`), recessed (`sunken/inset`), flat-planed, or grooved.
2. **Absolute Honesty in Simulation**: All non-Spotify backend views (Copyparty, Immich, Beszel, Agent Workspace, Workflows, VT Terminal) are strictly simulated fixtures. They carry permanent, non-negotiable visual indicators (`[FIXTURE / DEMO]`) so that simulated metrics are never mistaken for live telemetry.
3. **Bitmap-Density & Information Economy**: Typography and icons are optimized for sub-pixel sharpness, high information density, and strict grid adherence. Screen space is preserved through compact toolbars, segmented status bars, and 16-color dithering techniques.
4. **Resilient Retro-Chassis**: Window chrome, taskbars, and controls feature resilient, sun-resistant colorways (almond gray, warm sand, harbor teal, and deep mahogany) rather than cold, sterile slate grays.

---

## 2. Master Design Tokens & Palette System

The system operates on an 8-bit / 16-color hardware reference gamut augmented by specific environmental Caribbean finishes.

```
+-------------------+-------------------+-------------------+-------------------+
| Breeze Silver     | Warm Sand Shell   | Caribbean Teal    | Teak Shadow       |
| #D4D0C8           | #E8E2D2           | #008080           | #2D231E           |
+-------------------+-------------------+-------------------+-------------------+
| Sunken Well Dark  | Sunken Well Light | Tropical Amber    | Hibiscus Alert    |
| #808080           | #FFFFFF           | #D9822B           | #C0392B           |
+-------------------+-------------------+-------------------+-------------------+
```

### 2.1 Color Tokens

```css
:root {
  /* Chassis & Structural Shell */
  --breeze-shell-base:        #D4D0C8; /* Standard neutral chassis gray */
  --breeze-shell-warm:        #E8E2D2; /* Sun-bleached almond/sand paneling */
  --breeze-shell-light:       #FFFFFF; /* 100% Top/Left highlight */
  --breeze-shell-shadow-soft: #A09C94; /* Intermediate soft shadow */
  --breeze-shell-shadow-deep: #403C36; /* Deep bottom/right 3D shadow */
  --breeze-shell-black:       #000000; /* Pure structural stroke */

  /* Titlebars & Window Framing */
  --breeze-title-active-left:  #008080; /* Caribbean Harbor Deep Teal */
  --breeze-title-active-right: #1A9E96; /* Sea-spray Aqua gradient end */
  --breeze-title-active-text:  #FFFFFF; /* Active high-contrast white */
  --breeze-title-idle-left:    #808488; /* Tropical overcast gray */
  --breeze-title-idle-right:   #A0A4A8; /* Inactive titlebar fade */
  --breeze-title-idle-text:    #D4D0C8; /* Inactive low-contrast text */

  /* Viewport Interiors & Data Wells */
  --breeze-well-bg:            #FFFFFF; /* Standard document/well background */
  --breeze-well-dim:           #ECE9D8; /* Read-only or metadata background */
  --breeze-well-dark:          #121614; /* CRT/Terminal viewport background */
  --breeze-well-text:          #000000; /* Standard typography */
  --breeze-well-text-dim:      #606460; /* Low-priority metadata */

  /* Specialized Caribbean & Service Accents */
  --breeze-accent-teal:        #008080; /* Classic primary accent */
  --breeze-accent-seafoam:     #66CDAA; /* Interactive highlight / active node */
  --breeze-accent-hibiscus:    #C0392B; /* Critical errors / destructive cues */
  --breeze-accent-amber:       #D9822B; /* Warnings / Stale metrics / Warning tape */
  --breeze-accent-palm:        #2E7D32; /* Healthy telemetry / Online pins */
  --breeze-accent-phosphor:    #33FF33; /* VT-Terminal Green */
  --breeze-accent-amber-crt:   #FFB000; /* VT-Terminal Amber variant */

  /* Simulation & Guardrail Indicators */
  --breeze-fixture-bg:         #FFEAA7; /* Pale fixture caution yellow */
  --breeze-fixture-border:     #D6A31E; /* Weathered hazard border */
  --breeze-fixture-text:       #5C4300; /* High-contrast fixture tag text */
  --breeze-fixture-stripe:     rgba(214, 163, 30, 0.25);
}
```

### 2.2 Bevel, Border, and Chrome Physics

The desktop simulates physical plastic-and-sheet-metal injection molding using rigid multi-tiered borders. Standard border widths are strictly **1px** or **2px**. Curved corners (`border-radius`) are prohibited on standard desktop windows; all corners are orthogonal $90^\circ$ intersections.

```
Outset (Button / Window Edge):          Inset (Text Field / Canvas Well):
+-----------------------------------+   +-----------------------------------+
|#FFFFFF (Top/Left Specular)        |   |#403C36 (Top/Left Deep Well)       |
|  +-----------------------------+  |   |  +-----------------------------+  |
|  |Surface: #D4D0C8             |  |   |  |Surface: #FFFFFF or #121614  |  |
|  +-----------------------------+  |   |  +-----------------------------+  |
|        #403C36 (Bottom/Right)     |   |        #FFFFFF (Bottom/Right)     |
+-----------------------------------+   +-----------------------------------+
```

#### Chrome Mixin Tokens
* **Standard Window Chassis (Outset 2px)**:
  ```css
  box-shadow:
    inset 1px 1px 0px var(--breeze-shell-light),
    inset -1px -1px 0px var(--breeze-shell-shadow-deep),
    inset 2px 2px 0px var(--breeze-shell-warm),
    inset -2px -2px 0px var(--breeze-shell-shadow-soft);
  border: 1px solid var(--breeze-shell-black);
  ```
* **Pushed / Active Button / Sunken Well (Inset 2px)**:
  ```css
  box-shadow:
    inset 1px 1px 0px var(--breeze-shell-shadow-deep),
    inset -1px -1px 0px var(--breeze-shell-light),
    inset 2px 2px 0px var(--breeze-shell-black),
    inset -2px -2px 0px var(--breeze-shell-warm);
  background-color: var(--breeze-shell-base);
  ```
* **Etched Groove Divider (1px recessed line)**:
  ```css
  border-top: 1px solid var(--breeze-shell-shadow-soft);
  border-bottom: 1px solid var(--breeze-shell-light);
  ```
* **Embossed Ridge Divider (1px raised line)**:
  ```css
  border-top: 1px solid var(--breeze-shell-light);
  border-bottom: 1px solid var(--breeze-shell-shadow-soft);
  ```

### 2.3 Z-Index Layering Strata
```
[Stratum 7] 9000 - 9999 : Context Menus, Tooltips, System Dialogs & Crashes
[Stratum 6] 8000 - 8999 : Toast Notifications & Tray Balloons
[Stratum 5] 7000 - 7999 : Start Menu & Cascading Sub-flyouts
[Stratum 4] 6000 - 6999 : Taskbar, System Tray & Shelf Anchor
[Stratum 3] 1000 - 5999 : Window Manager Workspace (Modals, Focused, Unfocused)
[Stratum 2] 0100 - 0999 : Desktop Surface Icons, Marquee Selection Box
[Stratum 1] 0000 - 0099 : Three.js Ambient Viewport (Teak Desk, Window Glare)
```

---

## 3. Typography & Text Rendering

Typography prioritizes maximum legibility on non-retina raster resolutions, honoring standard bitmap line heights and rendering conventions.

### 3.1 Font Stacks & Applications

```
+-----------------------------------------------------------------------------+
| Font Role      | Font Stack Definition                    | Target Size     |
+-----------------------------------------------------------------------------+
| System UI      | 'MS Sans Serif', 'W95FA', 'Tahoma',      | 11px / 12px     |
|                | 'Geneva', sans-serif                     | (Regular/Bold)  |
+-----------------------------------------------------------------------------+
| Monospace / CLI| 'Fixedsys', 'VT320', 'Courier New',      | 12px / 14px     |
|                | monospace                                | (1.1 Line Height|
+-----------------------------------------------------------------------------+
| Audio LCD/LED  | 'Digital-7', 'DSEG7', 'Courier', mono    | 10px / 16px     |
+-----------------------------------------------------------------------------+
| Micro Labels   | 'Small Fonts', 'MS Sans Serif', sans-serif| 9px (Caps)     |
+-----------------------------------------------------------------------------+
```

### 3.2 Anti-Aliasing & Rendering Directives
```css
.breeze-ui-text {
  font-family: 'MS Sans Serif', 'W95FA', 'Tahoma', sans-serif;
  font-size: 11px;
  line-height: 1.2;
  font-weight: normal;
  -webkit-font-smoothing: none;
  -moz-osx-font-smoothing: unset;
  text-rendering: pixelated;
  letter-spacing: 0px;
}

.breeze-mono-text {
  font-family: 'Fixedsys', 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.15;
  -webkit-font-smoothing: none;
}
```

---

## 4. Pixel-Era Iconography & Surface Textures

### 4.1 Icon Grid Standards
All desktop and system icons follow strict geometric bounding boxes:
* **Large Desktop Icons**: $32 \times 32\text{ px}$. Outlines are $1\text{ px}$ black (`#000000`) or deep mahogany (`#2D231E`). Highlights on top/left are drawn in white or pale cream.
* **Toolbar / Menu Icons**: $16 \times 16\text{ px}$. Simplified iconography; detail is restrained to maximize recognition on low-pixel surfaces.
* **Status Bar Segment Icons**: $12 \times 12\text{ px}$ or $8 \times 8\text{ px}$ square telemetry pips.

```
       32x32 Desktop Icon Pixel Map Sample (Folder)
       +--------------------------------+
 00-03 |        ######                  |  # = Deep Umber / Black Outline (#000000)
 04-07 |       #......#                 |  . = Manilla Folder Tab (#FFEAA7)
 08-11 | ############################## |  * = Sun-Bleached Face (#E8C86A)
 12-23 | #.***************************# |  = = Interior Document White (#FFFFFF)
 24-27 | #.***************************# |
 28-31 | ############################## |
       +--------------------------------+
```

### 4.2 Dither Patterns & Gradients
True 24-bit linear gradients are avoided in favor of banded stepped gradients or 2-color stipple dithering:
* **Selection Dither**: Standard $2 \times 2$ checkerboard pattern using transparent and `#000080` (or `#008080`) pixels for multi-selection lasso regions.
* **Titlebar Accent Fade**: Stepped gradient consisting of 32 discreet vertical color bars stepping from `#008080` to `#1A9E96`.

---

## 5. Window Manager & Desktop Shell Architecture

```
+-----------------------------------------------------------------------+
| Active Window Titlebar                          [_][o][X]             |
+-----------------------------------------------------------------------+
| File  Edit  View  Help                                                |
+-----------------------------------------------------------------------+
| [O] Open  [#] Save  [?] Inspect             | Path: C:\BREEZE\DATA    |
+---------------------------------------------+-------------------------+
|                                                                       |
|                          CLIENT VIEWPORT                              |
|                          (Sunken Inset)                               |
|                                                                       |
+-----------------------------------------------------------------------+
| Ready                          | Items: 14       | [DEMO FIXTURE]     |
+-----------------------------------------------------------------------+
```

### 5.1 Window Anatomical Hierarchy
Every desktop window is constructed from seven distinct anatomical strata:

1. **Chassis Rim**: $3\text{ px}$ outer border with dual-stage outset bevel.
2. **Titlebar Bar**:
   * Height: $18\text{ px}$ fixed.
   * Palette: Gradient `#008080` to `#1A9E96` for active; solid `#808488` for inactive.
   * Icon: $16 \times 16\text{ px}$ applet icon anchored at $(2\text{px}, 1\text{px})$.
   * Label: Bold $11\text{ px}$ MS Sans Serif, white text with $1\text{ px}$ drop-shadow offset for active windows.
   * Window Controls Cluster: Minimize `[_]`, Maximize `[口]`, and Close `[X]` buttons. Each button is $14 \times 14\text{ px}$ with raised 3D outset border and center-aligned $7 \times 7\text{ px}$ black glyph.
3. **Menu Strip**:
   * Height: $20\text{ px}$.
   * Items: Text links with hotkey underlines (e.g., `_F_ile`, `_E_dit`, `_V_iew`, `_H_elp`).
   * Behavior: Hover displays raised outset box; active click triggers sunken bevel and drops the cascading menu.
4. **Toolbar Band**:
   * Height: $26\text{ px}$. Houses $22 \times 22\text{ px}$ tactile command buttons separated by vertical 2px etched groove dividers.
5. **Sunken Client Canvas**:
   * Inset 2px perimeter border. Contains the application interface with independent horizontal and vertical scrollbars.
6. **Segmented Status Bar**:
   * Height: $20\text{ px}$. Divided into distinct sunken cells:
     * Segment 1 (Flexible width): Operational status string (e.g., `"Ready"`).
     * Segment 2 ($120\text{ px}$): Metric or item count (e.g., `"14 Objects"`).
     * Segment 3 ($140\text{ px}$): Mandatory Simulation Badge (e.g., `"[FIXTURE: BESZEL]"`).
7. **Window Resize Grip**:
   * Located at bottom-right corner. Features three $45^\circ$ diagonal raised stipple lines.

### 5.2 Desktop Surface & Taskbar ("The Shelf")
* **Shelf Geometry**: Anchored to the bottom of the screen, $28\text{ px}$ fixed height, full width. Outset top border ($1\text{ px}$ white highlight).
* **Start Button**:
  * Dimensions: $56\text{ px}$ wide $\times 22\text{ px}$ high.
  * Typography: Bold $11\text{ px}$ with a tropical palm/sun icon ($16 \times 16\text{ px}$).
  * State: Outset raised by default; inverted sunken inset with dither background when Start Menu is open.
* **Running Application Tabs**:
  * Dimension: Auto-distributing width ($140\text{ px}$ maximum, $60\text{ px}$ minimum).
  * Active Window Tab: Sunken bevel (`inset 2px`), dithered almond background, bold text.
  * Inactive Window Tab: Outset bevel (`outset 2px`), default gray background, regular text.
* **System Tray / Notification Area**:
  * Sunken 2px well on the far right.
  * Houses small $16 \times 16\text{ px}$ icons: Spotify status pip, network link LED, audio speaker icon, and a 24-hour digital clock ($11\text{ px}$ MS Sans Serif).

---

## 6. Core UI Controls & Interactive Primitives

```
Button (Default):        Button (Pressed):       Checkbox:
+----------------+       +----------------+      +---+
| Submit         |       | Submit         |      | X | Auto-mount
+----------------+       +----------------+      +---+
Outset Bevel             Inset Bevel             Inset 2px Square

Radio Button:            Select Dropdown:        Scrollbar Track:
 (o) Tropical Mode       +---------------+v+     +---+
 ( ) Standard Beige      | San Juan Port |v|     | ^ | Button Up
                         +---------------+v+     |===| Thumb Grip
                                                 |   | Track Well
                                                 | v | Button Down
                                                 +---+
```

### 6.1 Buttons
* **Standard Button**: Height $22\text{ px}$, minimum width $75\text{ px}$. Outer border is $1\text{ px}$ black. Inside border is $1\text{ px}$ white (top/left) and $1\text{ px}$ dark gray (bottom/right). Text is centered.
* **Default Accent Button**: Encircled by an extra $1\text{ px}$ solid black bounding outline to signify default Enter-key action.
* **Pressed / Active State**: The button's contents (text and icon) shift $+1\text{ px}$ right and $+1\text{ px}$ down. Top/left borders become dark shadow; bottom/right becomes white.

### 6.2 Data Input Fields
* **Single-line & Multiline Inputs**: Sunken 2px border. Background is pure white (`#FFFFFF`) for writable fields, light almond gray (`#ECE9D8`) for read-only fields. Text is black with a 1px blinking vertical black bar caret.
* **Selection Highlight**: Background `#008080`, text `#FFFFFF`.

### 6.3 Toggles, Radios, and Dropdowns
* **Checkbox**: $13 \times 13\text{ px}$ square, sunken 2px well. A checked state renders a crisp, high-contrast, non-anti-aliased black checkmark.
* **Radio Button**: $12 \times 12\text{ px}$ circular bitmap representation with 4-shade edge shading. Selected state contains a centered $4 \times 4\text{ px}$ solid black dot.
* **Select Box**: $21\text{ px}$ high input well with an attached $16 \times 19\text{ px}$ raised square button bearing a downward-pointing black solid triangle.

### 6.4 Scrollbars
* **Track Width**: Fixed $16\text{ px}$.
* **Track Well**: $2 \times 2$ pixel alternating dither of `#FFFFFF` and `#D4D0C8`.
* **Elevator Thumb**: Outset 2px raised button featuring a center grip textured with three horizontal raised ribs.
* **Stepper Arrows**: $16 \times 16\text{ px}$ raised buttons at terminal ends containing directional triangle glyphs.

---

## 7. Application-Specific Visual Specifications

```
+-----------------------------------------------------------------------+
|  [BREEZEOS-94 APPLICATION SUITE: SIMULATED CARIBBEAN ENVIRONMENT]     |
|                                                                       |
|  [Winamp-Spotify]  [Copyparty Demo]  [Immich Demo]  [Beszel Demo]    |
|  *LIVE CAPABLE*    *SIMULATED*       *SIMULATED*    *SIMULATED*       |
+-----------------------------------------------------------------------+
```

### 7.1 Winamp-Style Spotify Player (Live-Capable Module)
The Spotify player adopts late-1990s audio player skeuomorphism (Winamp 2.x era), contrasting sharply with standard OS window chrome.

```
+-------------------------------------------------------------+
| B R E E Z E - A M P  :::  S P O T I F Y   E D I T I O N     |
+-------------------------------------------------------------+
| +-------------------------+ +-----------------------------+ |
| | 02:41 [KBPS: 320] [kHz] | | [EQ SPECTRUM VISUALIZER]   | |
| | Buena Vista Social Club | | . : : : | | | : : . .       | |
| +-------------------------+ +-----------------------------+ |
|  [|<]  [ > ]  [||]  [stop]  [>|]   [O] EJECT   VOL: [====|] |
+-------------------------------------------------------------+
| Playlist: 01. Chan Chan                          (04:16)    |
|           02. De Camino a la Vereda              (05:03)    |
+-------------------------------------------------------------+
```

* **Chassis Skin**: Dark titanium/charcoal textured metal plate (`#202428`) with micro-stipple and stamped industrial screws in each corner.
* **Digital LED Marquee**: Sunken well with green-on-black digital character segment displays. Supports horizontal 1-line auto-scrolling track title, bit-rate indicator, and elapsed time counter.
* **Frequency Visualizer**: 16-column spectrum analyzer rendered in green, orange, and red bars ($1\text{ px}$ gap between discrete blocks).
* **Control Buttons**: Custom micro-tactile rounded rectangles ($18 \times 18\text{ px}$) with stamped media symbols (Play, Pause, Stop, Seek, Eject).
* **Live Service Badge**: Carries a discreet green illuminated LED labeled `"SPOTIFY API: CONNECTED"` when an active session exists.

---

### 7.2 Copyparty Simulated File Manager

```
+-----------------------------------------------------------------------+
| File Manager - [Copyparty Simulated Store]              [_][o][X]     |
+-----------------------------------------------------------------------+
| Location: /shared/tropical_docs/                       [Upload File]  |
+-------------------+---------------------------------------------------+
| Folders           | Name                 Size      Type       Status  |
| +- [Root]         +---------------------------------------------------+
|    +- audio       | [D] briefs/          --        Dir        Synced  |
|    +- logs        | [*] charter_94.pdf   1.2 MB    PDF Doc    Fixture |
|    +- public      | [*] weather_oct.log  44 KB     Text Doc   Fixture |
+-------------------+---------------------------------------------------+
| 3 Objects Found                 | [DEMO FIXTURE -- LOCAL SIMULATION]  |
+-----------------------------------------------------------------------+
```

* **Pane Split**: $30\%$ left-side tree navigation well; $70\%$ right-side tabular file inspector.
* **File Icons**: $16 \times 16\text{ px}$ bitmap representations for folder, text, audio, and executable binaries.
* **Fixture Guardrail**: Rightmost column of the list must explicitly declare `Status: Fixture`. The bottom status bar features a permanent yellow-striped warning badge: `[DEMO FIXTURE -- LOCAL SIMULATION]`.

---

### 7.3 Immich Simulated Photo Albums

```
+-----------------------------------------------------------------------+
| Immich Photo Archives (Simulated Gallery)               [_][o][X]     |
+-----------------------------------------------------------------------+
| [Albums] [Timeline] [Places]             View Mode: [*] Thumb [ ] List|
+-----------------------------------------------------------------------+
| +-------------+  +-------------+  +-------------+  +----------------+ |
| | [PHOTO]     |  | [PHOTO]     |  | [PHOTO]     |  | EXIF INSPECTOR | |
| |             |  |             |  |             |  | Cam: Mavica-94 | |
| | SanJuan.raw |  | Harbor.raw  |  | PalmDeck.raw|  | ISO: 100       | |
| +-------------+  +-------------+  +-------------+  | Res: 640x480   | |
|                                                    +----------------+ |
+-----------------------------------------------------------------------+
| 3 Photos Indexed (Offline Mock) | [DEMO FIXTURE -- IMMICH API STUB]   |
+-----------------------------------------------------------------------+
```

* **Thumbnail Presentation**: Square photo previews framed inside a 1px sunken well surrounded by a $4\text{ px}$ polaroid-style white border.
* **EXIF Metadata Card**: Inset side-drawer displaying camera specifications, focal length, and file timestamps in `Fixedsys` font.
* **Watermark**: Every rendered photo asset displays an overlaid $9\text{ px}$ semi-transparent bitmap watermark in the lower-right corner: `MOCK REEL`.

---

### 7.4 Beszel Simulated Telemetry Monitor

```
+-----------------------------------------------------------------------+
| Beszel System Monitor - [Simulated Node: san-juan-srv]   [_][o][X]     |
+-----------------------------------------------------------------------+
| Core CPU: [||||||||||..........] 42%    Memory: 128 MB / 512 MB       |
+-----------------------------------------------------------------------+
| CRT Telemetry Graph (CPU Utilization Over 60s)                        |
| 100% |                                                                |
|  50% |       /\__/\                                                   |
|   0% +______/      \_______/\/\_______ [LIVE SCAN: 1.2 Hz SIMULATED]  |
+-----------------------------------------------------------------------+
| Disk I/O: 14 KB/s   | Net Link: ACTIVE   | [DEMO FIXTURE: SYNTHETIC]  |
+-----------------------------------------------------------------------+
```

* **Instrument Gauges**: 10-segment LED bar graphs transitioning from green to yellow, with the final 2 blocks in red.
* **CRT Oscilloscope Graph**: Dark recessed CRT viewport (`#121614`) with phosphor green polyline traces (`#33FF33`). A subtle grid of $10 \times 10\text{ px}$ dim-green dotted lines serves as the coordinate background.
* **Synthetic Stamp**: The graph viewport is branded with an upper-right monospace tag: `[SYNTHETIC TRACE - NON-HOST DATA]`.

---

### 7.5 Terminal Emulator (VT-94 Command Console)

```
+-----------------------------------------------------------------------+
| VT-94 Virtual Console (TTY 1)                           [_][o][X]     |
+-----------------------------------------------------------------------+
| BreezeOS-94 POSIX Subsystem [Version 0.3.4-Caribbean]                |
| (C) 1994-1998 Breeze Computer Systems Inc.                            |
| Connected Port: /dev/tty01 (Simulated Shell Session)                  |
|                                                                       |
| C:\BREEZE> run_diagnostics.exe --mode=full                            |
| [*] Probing SCSI Bus 0... Found SEAGATE ST-225N                       |
| [*] Checking environmental telemetry... Nominal (28C, 82% Humidity)  |
| [*] Service status: SPOTIFY=READY, BESZEL=FIXTURE, IMMICH=MOCK       |
|                                                                       |
| C:\BREEZE> _                                                          |
+-----------------------------------------------------------------------+
| Terminal: VT-100 Compatible | 80x25 Col | [SIMULATED LOCAL TTY]       |
+-----------------------------------------------------------------------+
```

* **Color Profiles**: Two selectable user palettes:
  * Phosphor Green: `#33FF33` text on `#121614` background.
  * Amber CRT: `#FFB000` text on `#161208` background.
* **Caret Geometry**: Full block $8 \times 14\text{ px}$ blinking at $1\text{ Hz}$ ($500\text{ ms}$ on, $500\text{ ms}$ off). Non-smoothed bitmap raster fonts only.

---

### 7.6 Agent Workspace & Orchestrator

```
+-----------------------------------------------------------------------+
| Agent Workspace Orchestrator                            [_][o][X]     |
+-----------------------------------------------------------------------+
| Agent: [Agent-01 (Researcher) v]  Status: [IDLE]    [New Directive]   |
+-----------------------------------------------------------------------+
| Execution Blackboard (Plan & Step Log)                                |
| +-------------------------------------------------------------------+ |
| | [STEP 1] Retrieve sea-surface temperature archives      [DONE]    | |
| | [STEP 2] Synthesize weekly fishing report table         [WORKING] | |
| | [STEP 3] Dispatch summary dispatch via mock SMTP        [PENDING] | |
| +-------------------------------------------------------------------+ |
| Model Reasoner Viewport:                                              |
| > Analyzing fixture telemetry from memory banks...                    |
| > Simulated token velocity: 32 tokens/sec                             |
+-----------------------------------------------------------------------+
| Sandbox: Restricted Isolation   | [DEMO FIXTURE -- AGENT RUNTIME MOCK]|
+-----------------------------------------------------------------------+
```

* **Agent Role Header**: Displays an iconized identification pill (`Agent-01`), an interactive agent selector dropdown, and a live state indicator bulb (Green = Idle, Amber = Reasoning, Blue = Dispatching).
* **Execution Blackboard**: Sunken ledger view displaying current sub-goals with status stamps (`[DONE]`, `[WORKING]`, `[PENDING]`).
* **Telemetry Counter**: Fixedsys counter tracking elapsed execution time and simulated token velocity.

---

### 7.7 Workflow Automation Canvas

```
+-----------------------------------------------------------------------+
| Workflow Studio - [AutoHarbor Pipeline]                 [_][o][X]     |
+-----------------------------------------------------------------------+
| [Add Trigger]  [Add Action]  [Validate Graph]  [Run Step-by-Step]     |
+-----------------------------------------------------------------------+
|                                                                       |
|   +---------------+         +---------------+                         |
|   | CRON Trigger  |-------->| Beszel Ingest |                         |
|   | Every 15 min  |  (1px)  | (Fixture Poll)|                         |
|   +---------------+         +-------+-------+                         |
|                                     |                                 |
|                                     v                                 |
|                             +---------------+                         |
|                             | Mock Storage  |                         |
|                             | Write CSV Log |                         |
|                             +---------------+                         |
|                                                                       |
+-----------------------------------------------------------------------+
| 3 Graph Nodes | Orthogonal 90deg Router | [DEMO CANVAS -- SIMULATED]  |
+-----------------------------------------------------------------------+
```

* **Node Rendering**: Mini-outset chassis cards ($140\text{ px}$ width) with dark teal header strips and miniature close/configure buttons.
* **Connection Routing**: 1px crisp orthogonal black/dark-teal lines that route exclusively at $90^\circ$ angles. Curved Bezier paths are prohibited.
* **Pin Indicators**: Square $6 \times 6\text{ px}$ inset connection docks. Green for input pins, Amber for output pins.

---

### 7.8 Notification Center & Toast System

```
Balloon Notification (Taskbar Tray)     System Toast Dialog
+--------------------------------+      +-------------------------------+
| (i) Spotify Connected          |      | [!] Coral Alert               |
+--------------------------------+      +-------------------------------+
| Playback session detected on   |      | Beszel node telemetry has     |
| device 'San Juan Sound Deck'.  |      | exceeded threshold: CPU > 85% |
|                                |      |                               |
|                     [Dismiss]  |      | [  OK  ]          [ Details ] |
+------------------------------\ +      +-------------------------------+
                                \+ (Tray Anchor)
```

* **Taskbar Tray Balloons**: Yellow memo-box (`#FFFFE1`) with a 1px solid black border and a triangular anchor pointing down to the initiating system tray icon.
* **Toast Windows**: Floating, non-modal outset windows anchored to the top-right of the desktop ($16\text{ px}$ margin from screen edges). Automatically dismissed after 6 seconds unless flagged as critical.

---

## 8. Simulation Guardrails & Visible Fixture Language

To prevent simulated data from being mistaken for live production infrastructure, every non-Spotify view must implement the following mandatory guardrails:

```
+-----------------------------------------------------------------------+
|   /// HAZARD WARNING: [DEMO FIXTURE -- SYNTHETIC METRICS ONLY] ///   |
+-----------------------------------------------------------------------+
```

### 8.1 The Non-Negotiable Guardrail Rules
1. **The Live-Capable Exemption**: Only the **Spotify Web Player** application is permitted to interact with live external network APIs.
2. **Visual Hazard Pill**: All simulated applications (Copyparty, Immich, Beszel, Terminals, Agents, Workflows) must permanently display the following badge in their titlebar or status bar:
   ```html
   <span class="breeze-fixture-pill">[DEMO FIXTURE]</span>
   ```
3. **Fixture Striping**: Headers in configuration dialogs for mock tools must utilize the $45^\circ$ diagonal hazard stripe motif:
   ```css
   background: repeating-linear-gradient(
     45deg,
     var(--breeze-fixture-bg),
     var(--breeze-fixture-bg) 10px,
     var(--breeze-fixture-stripe) 10px,
     var(--breeze-fixture-stripe) 20px
   );
   ```

### 8.2 Semantic Status Labels

```
+------------------+-----------------------+----------------------------+
| State Code       | Semantic Meaning      | Visual Representation      |
+------------------+-----------------------+----------------------------+
| [LIVE]           | Verified External API | Solid Green Pip (#2E7D32)  |
| [FIXTURE]        | Local Static Mock     | Amber Hazard Pip (#D9822B) |
| [STALE]          | Outdated Local Cache  | Dithered Gray Pip (#808080)|
| [DEGRADED]       | Fault Simulation      | Red Blinking Pip (#C0392B) |
+------------------+-----------------------+----------------------------+
```

---

## 9. State Matrix: Focus, Loading, Error, Stale & Disabled

### 9.1 Focus Indication
Focus states adhere to retro accessibility standards:
* **Form Inputs & Buttons**: A $1\text{ px}$ dotted black focus rectangle placed $2\text{ px}$ inside the boundary of the control.
  ```css
  outline: 1px dotted #000000;
  outline-offset: -2px;
  ```
* **Window Focus**: Inactive windows drop the teal gradient titlebar, replace it with solid `#808488`, and dim all status bar icons by $50\%$ opacity.

### 9.2 Loading & Indeterminate States
* **Hourglass Pointer**: Mouse cursor transforms into a classic $16 \times 16\text{ px}$ black-and-white pixel hourglass with animated sand falling in 4 frames.
* **Progress Bar**: Sunken well containing an animated train of discrete $8 \times 14\text{ px}$ blue blocks (`#000080` or `#008080`) advancing from left to right with a $2\text{ px}$ gap between blocks. Smooth CSS percentage fills are forbidden.

```
Progress Bar Indicator (Step 4 of 10):
+---------------------------------------------------------------+
| [][][][]                                                      |
+---------------------------------------------------------------+
Sunken Well (2px) with Discrete Stepping Blocks
```

### 9.3 Disabled States
* **Text Controls**: Rendered using the classic "chiseled" effect. The glyph is drawn in white (`#FFFFFF`) shifted $+1\text{ px}$ down and $+1\text{ px}$ right, and then overlaid in muted gray (`#808080`) at $(0, 0)$.
  ```css
  .breeze-disabled-text {
    color: var(--breeze-shell-shadow-soft);
    text-shadow: 1px 1px 0px var(--breeze-shell-light);
  }
  ```
* **Icon Controls**: Converted to 2-tone gray bitmaps using high-contrast threshold dithering.

### 9.4 Error & Stale Data States
* **Critical Error Box**: Outset modal dialog centered on the desktop accompanied by a $32 \times 32\text{ px}$ red circle containing a white cross glyph. Options are limited to `[ Abort ]`, `[ Retry ]`, `[ Ignore ]`.
* **Stale Telemetry Indication**: Graphs or monitors with stale data fade the entire canvas well to $50\%$ dither opacity and overlay a centered banner: `DATA STALE - TELEMETRY FROZEN`.

---

## 10. Responsive & Narrow-Screen Layout Adaptations

While BreezeOS-94 is conceived as a desktop OS, responsive adaptations ensure full operational fidelity on portable and narrow-aspect touch screens.

```
Desktop Mode (>1024px):                  Narrow/Mobile Mode (<768px):
+-----------------------------------+    +-----------------------------------+
| Window A       Window B           |    | [Top Shelf: BreezeOS]     [Menu]  |
|                                   |    +-----------------------------------+
|                                   |    |                                   |
|                                   |    | Single Active Window Area         |
|                                   |    | (Maximized, Titlebar Simplified)  |
|                                   |    |                                   |
+-----------------------------------+    +-----------------------------------+
| [Start] [Task 1] [Task 2] [Tray]  |    | [App 1] [App 2] [App 3] [System]  |
+-----------------------------------+    +-----------------------------------+
```

### 10.1 Breakpoint Directives
* **Desktop Broad ($\ge 1024\text{ px}$)**: Full multi-window overlapping canvas with drag-and-drop, resize grips, free-floating taskbars, and Three.js environmental background.
* **Tablet Compact ($768\text{ px} - 1023\text{ px}$)**: Windows snap to a $2 \times 2$ grid or side-by-side split. Titlebar height increases to $22\text{ px}$ to accommodate touch interaction.
* **Mobile / Narrow ($< 768\text{ px}$)**:
  * **Window Maximization**: All windows are forced into full-screen, single-tasking viewport mode. Window borders and resize handles are hidden.
  * **Titlebar Compaction**: Height remains $22\text{ px}$; minimize and maximize buttons are hidden, leaving only the application title and a large $18 \times 18\text{ px}$ Close `[X]` button.
  * **Bottom App Ribbon**: The Desktop Taskbar converts into a touch-scrollable horizontal shelf featuring oversized $28\text{ px}$ application buttons.
  * **Touch Hit Target Extension**: Invisible pseudo-elements expand touch targets to at least $36 \times 36\text{ px}$ around all 16px interactive controls.

---

## 11. Motion, Sound & Accessibility

### 11.1 Motion Physics & Timing
BreezeOS-94 rejects fluid, modern easing functions (ease-in-out, spring, bounce). Operating systems of the 1990s executed changes immediately or via step-frame updates.
* **Window Dragging**: Windows move as a $1\text{ px}$ dashed black-and-white bounding wireframe. The actual window contents redraw only upon mouse-up.
* **Menu Opening**: $0\text{ ms}$ delay. Menus pop into existence immediately upon activation.
* **Dialog Transitions**: No scale-up or fade-in animations. Modals appear instantaneously.

### 11.2 Reduced Motion Mode (`prefers-reduced-motion`)
When the client system requests reduced motion:
* Hourglass pointer animation is disabled and replaced with a static loading cursor.
* Marquee progress bars cease motion, displaying a static percentage text readout instead.
* Wireframe dragging is eliminated; windows teleport instantly to their target coordinates.

### 11.3 Synthetic Sound Language (Visual Equivalence)
Because audio may be muted, all audio cues must carry visual feedback equivalents:
* **Critical Stop**: Accompanied by a single-frame inversion (flash) of the entire window titlebar.
* **Asterisk / Info**: An animated pulse of the tray notification pip.
* **Menu Click**: Immediate physical depression of the bevel.

---

## 12. Concrete Component Implementation Guidance

### 12.1 Master CSS Custom Property Sheet
```css
/* BreezeOS-94 Foundation Stylesheet */
.breeze-window {
  position: absolute;
  background-color: var(--breeze-shell-base);
  box-shadow:
    inset 1px 1px 0px var(--breeze-shell-light),
    inset -1px -1px 0px var(--breeze-shell-shadow-deep),
    inset 2px 2px 0px var(--breeze-shell-warm),
    inset -2px -2px 0px var(--breeze-shell-shadow-soft);
  border: 1px solid var(--breeze-shell-black);
  padding: 3px;
  display: flex;
  flex-direction: column;
  user-select: none;
}

.breeze-titlebar {
  height: 18px;
  background: linear-gradient(90deg, var(--breeze-title-active-left), var(--breeze-title-active-right));
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px 0 3px;
}

.breeze-titlebar.inactive {
  background: var(--breeze-title-idle-left);
}

.breeze-titlebar-text {
  color: var(--breeze-title-active-text);
  font-family: 'MS Sans Serif', 'Tahoma', sans-serif;
  font-size: 11px;
  font-weight: bold;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.breeze-well {
  background-color: var(--breeze-well-bg);
  box-shadow:
    inset 1px 1px 0px var(--breeze-shell-shadow-deep),
    inset -1px -1px 0px var(--breeze-shell-light),
    inset 2px 2px 0px var(--breeze-shell-black),
    inset -2px -2px 0px var(--breeze-shell-warm);
  border: none;
  overflow: auto;
}

.breeze-fixture-tag {
  background-color: var(--breeze-fixture-bg);
  border: 1px solid var(--breeze-fixture-border);
  color: var(--breeze-fixture-text);
  font-family: 'Small Fonts', 'MS Sans Serif', sans-serif;
  font-size: 9px;
  font-weight: bold;
  padding: 0 4px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  display: inline-block;
}
```

### 12.2 React Window Frame Component Specification
```tsx
import React, { ReactNode } from 'react';

interface BreezeWindowProps {
  title: string;
  isActive: boolean;
  isFixture?: boolean;
  fixtureLabel?: string;
  width?: number | string;
  height?: number | string;
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  children: ReactNode;
  statusBarContent?: ReactNode;
}

export const BreezeWindow: React.FC<BreezeWindowProps> = ({
  title,
  isActive,
  isFixture = false,
  fixtureLabel = 'DEMO FIXTURE',
  width = 480,
  height = 320,
  onClose,
  onMinimize,
  onMaximize,
  children,
  statusBarContent,
}) => {
  return (
    <div className="breeze-window" style={{ width, height }}>
      {/* Titlebar */}
      <div className={`breeze-titlebar ${!isActive ? 'inactive' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span className="breeze-titlebar-text">{title}</span>
          {isFixture && (
            <span className="breeze-fixture-tag">{fixtureLabel}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '2px' }}>
          <button className="breeze-btn-control" onClick={onMinimize} aria-label="Minimize">_</button>
          <button className="breeze-btn-control" onClick={onMaximize} aria-label="Maximize">口</button>
          <button className="breeze-btn-control" onClick={onClose} aria-label="Close">X</button>
        </div>
      </div>

      {/* Main Client Area */}
      <div className="breeze-well" style={{ flex: 1, margin: '2px 0' }}>
        {children}
      </div>

      {/* Segmented Status Bar */}
      <div style={{ display: 'flex', height: '20px', gap: '2px' }}>
        <div className="breeze-status-segment" style={{ flex: 1 }}>
          {statusBarContent || 'Ready'}
        </div>
        {isFixture && (
          <div className="breeze-status-segment" style={{ width: '130px', color: '#8A6D3B' }}>
            [MOCK FIXTURE]
          </div>
        )}
      </div>
    </div>
  );
};
```

### 12.3 Three.js Desktop Spatial Integration Bridge
The Three.js viewport operates directly behind the HTML DOM window layer, providing a 3D Caribbean home-office environment without interfering with 2D window interaction.

```
Three.js Render Loop & Layer Composition:
+-------------------------------------------------------------+
| LAYER 2 (DOM): Top Layer (Pointer Events: Auto)             |
| React Windows, Taskbar, Menus, Bevel Controls               |
+-------------------------------------------------------------+
| LAYER 1 (Three.js WebGL): Base Layer (Pointer Events: None) |
| - Teak Desk Surface Mesh (PBR Roughness: 0.8)               |
| - Directional Sun Light (Color: #FFF8E7, Intensity: 1.2)    |
| - Rotating Ceiling Fan Shadow Map (Speed: 0.05 rad/frame)   |
| - Parallax Window Pane with Distant Sea View                |
+-------------------------------------------------------------+
```

* **Pointer Event Pass-Through**: The WebGL `<canvas>` maintains `pointer-events: none` during general operation. Dragging icons or marquee selection on the desktop background toggles `pointer-events: auto` on a transparent backdrop surface.
* **Lighting Synchronicity**: The 3D directional sunlight vector matches the 2D bevel light source: 135° diagonal from the top-left, casting subtle soft shadows behind window frames onto the teak desk wood grain.

---

## 13. Screen-by-Screen Acceptance Checklist

Use this compact checklist to verify each screen against the V03 visual-language specification prior to deployment.

```
+---------------------------------------------------------------------------------+
| SCREEN / MODULE        | MANDATORY VERIFICATION CRITERIA                        |
+---------------------------------------------------------------------------------+
| [ ] Desktop Shell      | - 28px bottom taskbar with 3D outset Start button.     |
|     & Taskbar          | - System tray features clock, speaker, and link LEDs.  |
|                        | - Active taskbar button appears sunken and dithered.   |
|                        | - Window focus properly switches active/idle chrome.   |
+---------------------------------------------------------------------------------+
| [ ] Winamp-Style       | - Dark titanium/charcoal skin with stamped screw heads.|
|     Spotify Player     | - 16-band spectrum visualizer and green LCD readout.   |
|                        | - Playback controls feature micro-tactile styling.     |
|                        | - Live service LED glows green ONLY when API is live.  |
+---------------------------------------------------------------------------------+
| [ ] Copyparty File     | - Two-pane view with folder tree and file list.        |
|     Manager (Simulated)| - Sunken client well with 16x16 pixelated icons.       |
|                        | - Status column visibly flags all items as 'Fixture'.  |
|                        | - Status bar carries '[DEMO FIXTURE -- SIMULATED]' tag.|
+---------------------------------------------------------------------------------+
| [ ] Immich Photos      | - Polaroid-style thumbnail frames with white border.   |
|     (Simulated Gallery)| - Fixedsys font used in EXIF metadata sidebar.         |
|                        | - Thumbnails display 9px 'MOCK REEL' corner watermark. |
|                        | - Header or status bar displays demo fixture badge.    |
+---------------------------------------------------------------------------------+
| [ ] Beszel Telemetry   | - Dark CRT viewport with green phosphor line graphs.   |
|     (Simulated Monitor)| - Discrete 10-segment LED bar gauges for CPU/Memory.   |
|                        | - Viewport stamped with '[SYNTHETIC TRACE - MOCK]'.    |
|                        | - No live system metrics presented as genuine.         |
+---------------------------------------------------------------------------------+
| [ ] VT-94 Terminal     | - 80x25 character grid with Fixedsys or VT320 font.    |
|     Console            | - Phosphor green or amber CRT color scheme.            |
|                        | - 1Hz blinking full-block caret.                       |
|                        | - Footer displays '[SIMULATED LOCAL TTY]' indicator.   |
+---------------------------------------------------------------------------------+
| [ ] Agent Workspace    | - Blackboard list shows structured steps and status.   |
|     Orchestrator       | - Live state bulb indicates agent operational status.  |
|                        | - Token counter updates with simulated velocity.       |
|                        | - Permanent '[DEMO FIXTURE -- AGENT RUNTIME]' label.   |
+---------------------------------------------------------------------------------+
| [ ] Workflow Studio    | - Rectangular node cards with teal titlebar strips.    |
|     Canvas             | - 1px orthogonal connections routing only at 90-deg.   |
|                        | - Square color-coded pin sockets (Green=In, Amber=Out).|
|                        | - Canvas footer displays '[DEMO CANVAS -- SIMULATED]'. |
+---------------------------------------------------------------------------------+
| [ ] Notifications      | - Yellow taskbar tray balloons with directional anchor.|
|     & Alert Modals     | - Floating top-right toasts dismiss after 6 seconds.   |
|                        | - Error modals feature 32x32 red icon & 3-button set.  |
+---------------------------------------------------------------------------------+
| [ ] Narrow Screen /    | - Windows auto-maximize to single-tasking viewport.    |
|     Responsive Mode    | - Taskbar transforms into touch-scrollable app ribbon. |
|                        | - Touch hit targets expand to 36x36px minimum.         |
|                        | - All fixture badges remain visible without clipping.  |
+---------------------------------------------------------------------------------+
```

---

## 14. Document Metadata & Distribution Notice

* **Document Identifier**: `SPEC-BREEZEOS-V03-VISUAL`
* **Release Target**: Simulated Prototype Build V03
* **Security & Compliance Classification**: Authorized Synthetic Prototype Environment. All microservice interfaces (excluding verified Spotify endpoints) are strictly non-operational fixtures. Live service emulation is prohibited.
* **Authoring Entity**: Breeze Computer Systems Architecture Group — San Juan Design Lab.
