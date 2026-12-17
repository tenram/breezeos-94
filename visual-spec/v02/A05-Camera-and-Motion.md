# Visual Specification: A05 — Camera Navigation, Motion Design & Planar Pointer Ownership

**Document ID:** `SPEC-V02-A05`  
**File Target:** `visual-spec/v02/A05-Camera-and-Motion.md`  
**Status:** Approved for Implementation  
**Upstream References:** `V01` (Caribbean Home-Office Composition), `V03` (Late-1990s Desktop Shell), `R02` (Camera, Display Plane & Input Rigidity Requirements)  
- **Downstream Dependents:** `M01` (Three.js Spatial Rig), `O03` (browser asset integration), `UI-Shell` (BreezeOS Window Manager)

---

## 1. Executive Summary & Core Architectural Tenets

This specification defines the 3D camera navigation rig, transition dynamics, planar display registration, and pointer-focus arbitration for BreezeOS-94. The visual container represents a realistic late-1990s Caribbean home office: a sunlit mahogany desk adjacent to open louvered shutters, an azure ocean horizon, a center-left beige 17-inch cathode-ray tube (CRT) monitor, a dot-matrix/thermal paper printer to the right, a floor-standing beige tower to the left, physical 3.5" diskettes, and period desktop peripherals.

```
       [ Caribbean Window / Ocean Horizon ]
   +---------------------------------------------------+
   |                                                   |
   |   [Tower: L-Floor]   [CRT: Center-Left]  [Printer]|
   |        |__            +--------------+     |___|  |
   |        |  |           | [Planar DOM] |    (Tray)  |
   |        |__|           +--------------+            |
   |                     [Keyboard / Trackball]        |
   |                       [Floppies / Audio]          |
   +---------------------------------------------------+
                  Mahogany Desk Surface
```

### Architectural Tenets
1. **Physical Glass vs. Interactive Planar Separation:** The curved CRT bezel, phosphorus bulb curvature, and physical anti-glare glass coating are strictly optical rendering meshes. The interactive late-1990s OS desktop is an unwarped, pixel-perfect planar surface mapped to screen coordinates.
2. **Deterministic Pointer Ownership:** At any millisecond $t$, pointer events are owned by either the 3D scene camera orbit/interaction controller or the planar OS window manager—never ambiguous, shared, or leaky.
3. **Interruptible, Non-Disorienting Motion:** Camera translations between physical props follow eased Catmull-Rom or cubic Bezier spatial trajectories with strict interruptibility and zero-gimbal-lock quaternion rotations.
4. **Resilient Display Hierarchy:** Gracefully degrades across viewport dimensions ($1440\times 900$, $768\times 1024$, $375\times 812$) and respects system accessibility preferences (`prefers-reduced-motion: reduce`).
5. **Fixture Realism & Integration Boundary:** The Spotify audio subsystem is integrated against genuine Web Playback APIs. Auxiliary workspace services remain clearly identified as fixture/demo states at the local app or record boundary; the shell must not become a wall of warning labels.

---

## 2. World Coordinate System & Spatial Reference Points

The scene uses a right-handed Cartesian coordinate system where:
- $+X$: Screen right (towards printer and room interior)
- $+Y$: Upwards (towards Caribbean ceiling fan/window header)
- $+Z$: Towards the viewer/camera (away from desk towards office chair)
- World Unit: Metric scale ($1.000\text{ unit} = 1.000\text{ meter}$)
- Origin $(0, 0, 0)$: Center point of the primary desk surface leading edge

### Desk & Prop Coordinate Anchors

| Anchor ID | Prop Description | World Position $(X, Y, Z)$ [m] | Target Normal / Facing Vector | Bounding Volume $(W \times H \times D)$ [m] |
| :--- | :--- | :--- | :--- | :--- |
| `ANCHOR-DESK` | Primary mahogany desk top | $(0.000, 0.000, -0.400)$ | $(0.000, 1.000, 0.000)$ | $1.800 \times 0.045 \times 0.900$ |
| `ANCHOR-CRT-BEZEL` | 17" beige monitor housing | $(-0.220, 0.280, -0.420)$ | $(0.087, 0.000, 0.996)$ ($5^\circ$ Y-turn) | $0.440 \times 0.420 \times 0.460$ |
| `ANCHOR-CRT-PLANE` | Interactive 4:3 planar surface | $(-0.218, 0.282, -0.265)$ | $(0.087, 0.035, 0.995)$ ($2^\circ$ pitch back) | $0.320 \times 0.240 \times 0.001$ |
| `ANCHOR-PRINTER` | Wide-carriage dot-matrix printer | $(0.520, 0.160, -0.450)$ | $(-0.174, 0.000, 0.985)$ ($10^\circ$ inward) | $0.460 \times 0.220 \times 0.340$ |
| `ANCHOR-MEDIA-CADDY`| Acrylic 3.5" diskette caddy/tray | $(0.260, 0.045, -0.220)$ | $(0.000, 0.966, 0.259)$ ($15^\circ$ tilt) | $0.160 \times 0.120 \times 0.140$ |
| `ANCHOR-AUDIO` | Micro component deck / cassette unit | $(0.680, 0.090, -0.280)$ | $(-0.259, 0.000, 0.966)$ ($15^\circ$ inward) | $0.210 \times 0.140 \times 0.240$ |
| `ANCHOR-TOWER` | Full-tower AT chassis (floor) | $(-0.780, -0.420, -0.380)$| $(0.174, 0.000, 0.985)$ ($10^\circ$ inward) | $0.220 \times 0.520 \times 0.480$ |
| `ANCHOR-WINDOW` | Jalousie window opening to ocean | $(-0.950, 0.650, -0.850)$ | $(0.707, 0.000, 0.707)$ | $1.200 \times 1.400 \times 0.150$ |

---

## 3. Named Camera Poses Matrix

Every primary workspace mode maps to a discrete, calibrated camera pose. Interpolations between poses update both position and target look-at points simultaneously.

```
 [POSE-OVERVIEW]
       \
        +---> [POSE-CRT-FOCUS]  (Orthographic-like planar alignment)
        |
        +---> [POSE-PRINTER]    (Top-down oblique on tractor feed)
        |
        +---> [POSE-MEDIA]      (Macro focus on diskette labels)
        |
        +---> [POSE-AUDIO]      (Front-face cluster on cassette/Spotify deck)
```

### Camera Pose Definitions

| Pose ID | Friendly Name | Eye Position $(X, Y, Z)$ [m] | Look-At Target $(X, Y, Z)$ [m] | Vertical FOV ($^\circ$) | Camera Roll ($^\circ$) | Primary Interaction Focus |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POSE-01` | `POSE-OVERVIEW` | $(0.000, 0.580, 0.620)$ | $(-0.050, 0.200, -0.380)$ | $48.0^\circ$ | $0.0^\circ$ | Scene exploration, natural lighting, ambient audio |
| `POSE-02` | `POSE-CRT-FOCUS` | $(-0.218, 0.282, 0.225)$ | $(-0.218, 0.282, -0.265)$ | $33.4^\circ$ | $0.0^\circ$ | BreezeOS-94 Planar DOM shell (V03) |
| `POSE-03` | `POSE-PRINTER` | $(0.500, 0.440, -0.160)$ | $(0.520, 0.160, -0.450)$ | $38.0^\circ$ | $-1.5^\circ$ | Spool status, tractor-feed paper inspection |
| `POSE-04` | `POSE-MEDIA` | $(0.240, 0.260, -0.050)$ | $(0.260, 0.045, -0.220)$ | $32.0^\circ$ | $+2.0^\circ$ | Floppy diskette insertion, bookmark notes |
| `POSE-05` | `POSE-AUDIO` | $(0.620, 0.220, -0.040)$ | $(0.680, 0.090, -0.280)$ | $35.0^\circ$ | $0.0^\circ$ | Spotify real player & cassette transport controls |

### Optical & Depth-of-Field (DoF) Characteristics

| Pose ID | Lens Focal Length Equiv. | Focus Distance ($d_f$) | Bokeh Circle of Confusion (CoC) | Vignette Falloff | Ambient Lighting Bias |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POSE-01` | $35\text{mm}$ | $1.10\text{m}$ | $0.012\text{ (subtle background blur)}$ | $18\%$ corner | Balanced window sun & warm interior lamp |
| `POSE-02` | $70\text{mm}$ | $0.49\text{m}$ | $0.000\text{ (pin-sharp across entire screen)}$ | $0\%\text{ (zero visual darkening on OS)}$ | CRT phosphors drive local ambient bounce |
| `POSE-03` | $50\text{mm}$ | $0.42\text{m}$ | $0.024\text{ (defocus background CRT & desk)}$ | $12\%$ corner | Direct daylight glancing across paper |
| `POSE-04` | $65\text{mm}$ | $0.28\text{m}$ | $0.038\text{ (macro depth isolation on sleeves)}$ | $14\%$ corner | High contrast desk lamp highlights |
| `POSE-05` | $55\text{mm}$ | $0.34\text{m}$ | $0.030\text{ (soft ocean window blur)}$ | $10\%$ corner | Warm wood specular reflections |

---

## 4. Planar CRT Screen & Decorative Glass Decoupling

To preserve late-1990s desktop usability without sacrificing physical 3D scene immersion, the display surface is engineered as two strictly decoupled layers.

```
       Viewer / Camera
              |
              v
    +-------------------+    <--- LAYER 1: Optical Outer Surface
    |   Curved Glass    |         - Three.js PBR Convex Mesh
    | & Bezel Housing   |         - Specular Sunlight & Ocean Reflections
    +-------------------+         - pointer-events: none (ALWAYS)
              |
         (0.002m Gap)
              |
              v
    +-------------------+    <--- LAYER 2: Flat Interactive Screen
    |    Planar DOM     |         - CSS3D / Orthogonal Matrix Transform
    | BreezeOS-94 Shell |         - Native Unwarped 4:3 Aspect Frame
    +-------------------+         - pointer-events: auto (When in POSE-CRT-FOCUS)
```

### Architectural Separation Specification

#### Layer 1: Three.js Physical Mesh (`CRT_Display_BezelGlass`)
- **Geometry:** Curved meniscus box shell with spherical front profile ($R = 2.450\text{m}$).
- **Material Properties:** `MeshPhysicalMaterial` with:
  - `roughness: 0.08`
  - `transmission: 0.94`
  - `ior: 1.52` (Crown Glass)
  - `clearcoat: 1.00`, `clearcoatRoughness: 0.04`
- **Dynamic Glare:** A custom procedural shader passes Caribbean window shutter shadows and moving outdoor cloud highlights over the glass.
- **Event Transparent:** Configured with `pointer-events: none` on its enclosing DOM container and omitted from Raycaster interactive targets. It never intercepts pointer down, move, or up events.

#### Layer 2: Interactive Planar Display (`CRT_Planar_Surface`)
- **Geometry:** Strictly flat orthogonal plane ($0.320\text{m} \times 0.240\text{m}$, exact $4:3$ aspect ratio).
- **Coordinate Registration:** In `POSE-02` (`POSE-CRT-FOCUS`), the camera view vector aligns strictly normal to this plane. The camera sensor distance is calculated such that the interactive plane maps to a fixed logical viewport of $1024 \times 768$ CSS pixels with zero trapezoidal distortion.
- **Matrix Mapping Equation:**
  $$\mathbf{M}_{\text{screen}} = \mathbf{P}_{\text{cam}} \times \mathbf{V}_{\text{cam}} \times \mathbf{M}_{\text{planar\_world}}$$
  Where $\mathbf{P}_{\text{cam}} \times \mathbf{V}_{\text{cam}}$ yields a view projection where the four corners of `CRT_Planar_Surface` map symmetrically to:
  $$\begin{aligned}
  \text{Top-Left}     &= (-w_{\text{proj}},  h_{\text{proj}}, 0) \\
  \text{Bottom-Right} &= ( w_{\text{proj}}, -h_{\text{proj}}, 0)
  \end{aligned}$$
- **Scanline & Phosphor Filter:** Rendered as an internal CSS backdrop filter (`scanlines.png` repetition, $1.5\text{px}$ line pitch, 6% dark blend, zero blur) inside the DOM layer, ensuring text stays crisp and subpixel-legible.

---

## 5. Pointer Ownership & Input Arbitration Architecture

To eliminate input contention between 3D camera navigation controls (orbit, pan, inspect) and desktop UI controls (window drag, taskbar buttons, scrollbars), the system enforces a finite state machine (FSM).

```mermaid
stateDiagram-v2
    [*] --> STATE_OVERVIEW

    STATE_OVERVIEW --> STATE_TRANSITIONING : Click CRT Prop
    STATE_OVERVIEW --> STATE_TRANSITIONING : Click Printer / Media / Audio Prop

    STATE_TRANSITIONING --> STATE_CRT_FOCUSED : Interpolation Complete (to POSE-02)
    STATE_TRANSITIONING --> STATE_PROP_INSPECT : Interpolation Complete (to POSE-03/04/05)

    STATE_CRT_FOCUSED --> STATE_TRANSITIONING : Press ESC / Click Windowed Desk Margin
    STATE_PROP_INSPECT --> STATE_TRANSITIONING : Press ESC / Click Return HUD Button

    STATE_TRANSITIONING --> STATE_OVERVIEW : Interpolation Complete (to POSE-01)
```

### Input Arbitration Matrix

| Input Event Type | State: `OVERVIEW` | State: `TRANSITIONING` | State: `CRT_FOCUSED` | State: `PROP_INSPECT` |
| :--- | :--- | :--- | :--- | :--- |
| **Pointer Hover** | 3D Raycaster highlights clickable room props | Ignored / Suppressed | Forwarded to BreezeOS-94 DOM elements | Prop-specific hot-zones highlighted |
| **Primary Pointer Down** | Begins subtle camera pan ($\pm 4^\circ$) or selects prop | Queued or dropped (see Section 6) | Captured by BreezeOS-94 target window | Activates physical toggle/lever |
| **Pointer Drag** | Orbit/tilt parallax within desk clamps | Disabled | Native window move / text selection | Local prop rotation ($\pm 15^\circ$ inspect) |
| **Mouse Wheel / Trackball** | Zoom camera towards desk ($\Delta Z \le 0.15\text{m}$) | Disabled | Dispatched to active OS window scroll | Scrolls paper feed / cassette spindle |
| **Keyboard Keystrokes** | Hotkeys active (`1`-`5` direct poses, `Space` focus CRT) | Disabled | Trapped by BreezeOS-94 active window/input | Prop hotkeys active (`Eject`, `Print`) |
| **Escape Key (`ESC`)** | N/A (no-op) | Immediately aborts and returns to `OVERVIEW` | Unfocuses CRT, initiates return to `OVERVIEW` | Dismisses inspect mode, returns to `OVERVIEW` |

### Planar Hit-Testing & Pointer Capture Protocol

1. **Focus Lock Handshake:**
   - On camera arrival at `POSE-CRT-FOCUS`, the 3D canvas releases pointer lock (`document.exitPointerLock()`).
   - The planar container removes `pointer-events: none` and applies `pointer-events: auto`.
   - Focus is transferred to the top-most BreezeOS-94 active window element via `.focus()`.
2. **De-focus Handshake:**
   - When the user presses `ESC`, clicks outside the $4:3$ CRT boundary (on the desk margins or bezel), or triggers an external navigation control:
   - `pointer-events: none` is immediately injected onto the Planar DOM container.
   - An artificial `blur` event is dispatched to any active OS input field to prevent stuck key repeats.
   - The 3D scene engine captures the pointer stream and initiates transition motion to `POSE-OVERVIEW`.

---

## 6. Motion Design, Transition Dynamics & Interruptibility

Camera movements must evoke intentional, high-end optical mechanics rather than disorienting free-flight video game cameras. 

### Transition Parameters

| Movement Path | Distance $(\Delta s)$ | Duration ($T_{\text{std}}$) | Bezier Curve Metric | Slerp Angular Rate | Maximum Velocity |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `OVERVIEW` $\leftrightarrow$ `CRT-FOCUS` | $0.64\text{m}$ | $720\text{ms}$ | `cubic-bezier(0.22, 1.0, 0.36, 1.0)` | $45^\circ / \text{sec}$ | $1.25\text{m/s}$ |
| `OVERVIEW` $\leftrightarrow$ `PRINTER` | $0.85\text{m}$ | $840\text{ms}$ | `cubic-bezier(0.20, 1.0, 0.30, 1.0)` | $60^\circ / \text{sec}$ | $1.40\text{m/s}$ |
| `OVERVIEW` $\leftrightarrow$ `MEDIA` | $0.78\text{m}$ | $800\text{ms}$ | `cubic-bezier(0.20, 1.0, 0.30, 1.0)` | $55^\circ / \text{sec}$ | $1.30\text{m/s}$ |
| `OVERVIEW` $\leftrightarrow$ `AUDIO` | $0.92\text{m}$ | $880\text{ms}$ | `cubic-bezier(0.18, 1.0, 0.28, 1.0)` | $65^\circ / \text{sec}$ | $1.50\text{m/s}$ |
| `CRT-FOCUS` $\leftrightarrow$ `PRINTER` | $1.02\text{m}$ | $950\text{ms}$ | `cubic-bezier(0.25, 1.0, 0.35, 1.0)` | $80^\circ / \text{sec}$ | $1.65\text{m/s}$ |
| Any Prop $\leftrightarrow$ Any Prop | Variable | $900\text{ms} \pm 100\text{ms}$ | `cubic-bezier(0.25, 1.0, 0.35, 1.0)` | $75^\circ / \text{sec}$ | $1.60\text{m/s}$ |

### Spatial Trajectory Interpolation

To prevent the camera lens from clipping through high desk fixtures (e.g., telephone handset, floppy stacks, monitor corner) during diagonal transitions, position trajectories use a quadratic elevation arch:

$$\mathbf{p}(t) = (1 - \tau)^2 \mathbf{P}_{\text{start}} + 2(1 - \tau)\tau \mathbf{P}_{\text{apex}} + \tau^2 \mathbf{P}_{\text{end}}$$

Where:
- $\tau = \text{Ease}(t / T)$
- $\mathbf{P}_{\text{apex}} = \frac{1}{2}(\mathbf{P}_{\text{start}} + \mathbf{P}_{\text{end}}) + [0, h_{\text{clearance}}, 0]^T$
- $h_{\text{clearance}} = +0.065\text{m}$ (provides a natural lift above the desk surface)
- Orientation uses Quaternion Spherical Linear Interpolation ($\text{Slerp}(\mathbf{q}_{\text{start}}, \mathbf{q}_{\text{end}}, \tau)$) to eliminate gimbal lock.

### Interruptibility & Preemption Semantics

1. **Immediate Reverse Interrupt:** If `ESC` is pressed during an inbound transition (e.g., at $t = 300\text{ms}$ of an `OVERVIEW` $\to$ `CRT-FOCUS` move), the controller instantly retargets back to `OVERVIEW`. The current spatial position and velocity vector $\mathbf{v}_{\text{curr}}$ are preserved as boundary conditions. Duration scales proportionally:
   $$T_{\text{return}} = \max\left(250\text{ms}, T_{\text{std}} \times \frac{\|\mathbf{p}_{\text{curr}} - \mathbf{P}_{\text{overview}}\|}{\|\mathbf{P}_{\text{target}} - \mathbf{P}_{\text{overview}}\|}\right)$$
2. **Prop-to-Prop Redirection:** If the user clicks `PRINTER` while traveling towards `MEDIA`, the existing spline is discarded, a new tangent-continuous Hermite curve is generated from current $(\mathbf{p}_{\text{curr}}, \mathbf{v}_{\text{curr}})$ to `POSE-PRINTER`, preventing hard positional snaps or camera jerk.

---

## 7. Return Semantics & Unfocus Triggers

To prevent users from becoming trapped in dedicated sub-poses, the system specifies standardized return affordances across desktop and mobile form factors.

```
+--------------------------------------------------------------+
| [BreezeOS-94 CRT Focused]                                    |
|   +------------------------------------------------------+   |
|   | [X] Desk Return (Top-Left HUD)                       |   |
|   |                                                      |   |
|   |         +----------------------------------+         |   |
|   |         | BreezeOS-94 Desktop              |         |   |
|   |         |                                  |         |   |
|   |         +----------------------------------+         |   |
|   |                                                      |   |
|   +------------------------------------------------------+   |
| Margins: Click-to-Dismiss / Background Raycast Zone          |
+--------------------------------------------------------------+
```

### Unfocus Trigger Hierarchy

1. **Hardware Keyboard:** Pressing `ESC` anywhere in `POSE-CRT-FOCUS`, `POSE-PRINTER`, `POSE-MEDIA`, or `POSE-AUDIO` triggers an immediate smooth transition back to `POSE-OVERVIEW`.
2. **Perimeter Margin Click (Backdrop):** Clicking the visible desk surface or monitor plastic bezel outside the active $4:3$ display boundaries dispatches a return event.
3. **Persistent HUD Anchor Button:** A discreet vintage icon button labeled `[<- Return to Room]` or `[Desk Overview]` remains pinned at the top-left corner of the viewport (opacity 40% idle, 100% hover).
4. **Touchscreen Edge Swipe:** On touch-enabled devices, an inward swipe from the left or right bezel edge ($>40\text{px}$ threshold) dismisses the active prop pose.
5. **State Preservation Guarantee:** Unfocusing the CRT camera **never** closes running applications, resets window positions, or interrupts background tasks. The planar DOM shell continues executing silently in the 3D scene.

---

## 8. Accessibility & Fallbacks: Reduced Motion & Narrow Viewports

### `prefers-reduced-motion: reduce` Specification

When the client OS or browser requests reduced motion:
1. **Disable Spatial Camera Flight:** All 3D camera translational paths and rotational slerps are replaced with an immediate cut or an accessible crossfade.
2. **Accessible Transition Modes:**
   - **Mode A (Default Reduced Motion):** Instantaneous cut ($0\text{ms}$). The camera matrix snaps directly to the target pose coordinates on the next render tick.
   - **Mode B (Fade Transition):** An opacity crossfade overlay ($120\text{ms}$ fade to deep warm black `#0A0908`, snap camera pose, $120\text{ms}$ fade in). Total duration: $240\text{ms}$.
3. **Parallax Suppression:** Subtle ambient mouse hover parallax ($\pm 4^\circ$) in `POSE-OVERVIEW` is completely deactivated.
4. **Shader Adjustments:** CRT flicker emulation, scanline roll, and window blind shadow shimmer are set to static values.

### Responsive Breakpoint Adaptation Matrix

| Parameter / Behavior | Desktop Widescreen (`1440x900`) | Tablet Portrait (`768x1024`) | Mobile Handheld (`375x812`) |
| :--- | :--- | :--- | :--- |
| **Initial Default Pose** | `POSE-OVERVIEW` | `POSE-OVERVIEW` (Adjusted FOV) | `POSE-CRT-FOCUS` (Direct shell) |
| **Overview FOV (Vertical)** | $48.0^\circ$ | $64.0^\circ$ (Accommodates width) | $76.0^\circ$ |
| **CRT-Focus Framing** | Center-left monitor filling 85% height | Monitor centered, fills 92% width | Monitor fills 100% viewport width |
| **BreezeOS-94 Scaling** | $1024 \times 768$ native ($1.0\times$) | Scaled presentation or direct desktop fallback | Direct desktop fallback; no spatial CRT handoff required |
| **Orbit Controls Clamp** | Azimuth: $\pm 18^\circ$, Polar: $65^\circ \to 85^\circ$ | Azimuth: $\pm 10^\circ$, Polar: $70^\circ \to 80^\circ$ | Disabled (Locked to direct poses) |
| **Desk Navigation UI** | 3D direct click on physical props | 3D direct click + Bottom Dock | Bottom Retro Selector Bar (`CRT\|Print\|Tapes`) |

---

## 9. Service Integration & Fixture Boundary Policy

To guarantee test reproducibility and absolute compliance with security constraints, the boundary between live third-party integrations and simulated operating environment props is strictly enforced.

```
       +-------------------------------------------------------+
       |                  BreezeOS-94 Platform                 |
       +-------------------------------------------------------+
                     |                           |
                     v                           v
       +---------------------------+   +-----------------------+
       |   Spotify Subsystem       |   | All Other Subsystems  |
       |   (REAL INTEGRATION)      |   | (MOCK / FIXTURE ONLY) |
       +---------------------------+   +-----------------------+
       | - Web Playback SDK / API  |   | - Filesystem / Floppy |
       | - Authenticated Session   |   | - Printer Spooler     |
       | - Genuine User Library    |   | - Dial-Up / Weather   |
       | - Hardware Audio Controls |   | - Permanent [FIXTURE] |
       +---------------------------+   +-----------------------+
```

### Service Classification & Specification

```
+---------------------------------------------------------------------------------+
| SERVICE POLICY DEFINITIONS                                                      |
+---------------------------------------------------------------------------------+
| 1. SPOTIFY AUDIO (LIVE):                                                        |
|    - Interacts exclusively with genuine Spotify Web API / Web Playback SDK.     |
|    - Real user tokens, genuine album artwork, genuine audio stream playback.    |
|    - Physical audio deck in POSE-05 maps play/pause/skip to live active player. |
+---------------------------------------------------------------------------------+
| 2. AUXILIARY SERVICES (FIXTURES):                                               |
|    - Under NO circumstances are live credentials, fictitious cloud backends,    |
|      or non-existent APIs implemented or referenced.                            |
|    - Every non-Spotify component MUST display an immutable UI badge:            |
|      Format: [FIXTURE: <Subsystem_Name>]                                        |
+---------------------------------------------------------------------------------+
```

### Subsystem Fixture Inventory

| Subsystem Name | Physical / UI Manifestation | Real vs Fixture | Fixture Badge Label & Placement | Mock Behavior / Fixed Dataset |
| :--- | :--- | :--- | :--- | :--- |
| **Spotify Player** | Cassette Deck (`POSE-05`) & OS Media Player | **REAL** | `None` (Certified Spotify Integration) | Live OAuth streaming or offline-ready mock fallback if disconnected |
| **Floppy Drive / VFS** | Floppy Caddy (`POSE-04`) & A: Drive Explorer | **FIXTURE** | `[FIXTURE: Virtual Floppy VFS]` pinned on Explorer statusbar | Static JSON listing: `ISLAND94.DOC`, `BUDGET.XLS`, `SURF_LOG.TXT` |
| **Dot-Matrix Printer** | Printer Prop (`POSE-03`) & Print Manager | **FIXTURE** | `[FIXTURE: DotMatrix Spooler]` stamped on top-right paper margin | Generates pre-rendered ASCII tractor-feed banners and sample receipts |
| **Weather / Sea State** | Desktop Tray Applet & Room Window Glass | **FIXTURE** | `[FIXTURE: Caribbean Buoy 420]` visible in Weather dialog footer | Fixed Caribbean conditions: $29^\circ\text{C}$, Wind ENE $14\text{kts}$, Waves $0.8\text{m}$ |
| **Dial-Up Modem** | AT Chassis Lights (`POSE-01`) & Dial-Up Tool | **FIXTURE** | `[FIXTURE: Dial-Up Simulator]` visible on connect dialog | Plays looped 8-bit modem handshake WAV audio, establishes mock 33.6kbps |

---

## 10. Acceptance Test Suite & Viewport Verification Matrix

The test suite provides exhaustive automated and manual verification gates. All coordinates and alignments must pass within specified tolerances.

### Test Matrix Table

| Test Case ID | Target Viewport | Target Camera Pose | Metric Under Test | Tolerance / Pass Condition | Automated / Manual |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-A05-01` | $1440 \times 900$ | `POSE-CRT-FOCUS` | Display Screen Angular Deviation | $\le 0.05^\circ$ across all axes (normal to lens) | Automated (Render Matrix) |
| `TC-A05-02` | $1440 \times 900$ | `POSE-CRT-FOCUS` | Planar Display Pixel Alignment | Zero clipping; 4:3 frame matches $1024 \times 768 \pm 0.5\text{px}$ | Automated (Visual Diff) |
| `TC-A05-03` | $1440 \times 900$ | `TRANSITIONING` | Bezier Easing & Duration | Flight completes in $720\text{ms} \pm 20\text{ms}$; 60fps locked | Automated (Performance API)|
| `TC-A05-04` | $1440 \times 900$ | `POSE-CRT-FOCUS` | Glass Layer Event Transparency | $100\%$ pointer events land on DOM buttons | Automated (Cypress / Playwright) |
| `TC-A05-05` | $1440 \times 900$ | `CRT-FOCUS` $\to$ `OVERVIEW` | `ESC` Key Return Responsiveness | Unfocus initiates within $\le 16.6\text{ms}$ of keydown | Automated (Input Latency) |
| `TC-A05-06` | $1440 \times 900$ | `TRANSITIONING` | Mid-Flight Interruptibility | Pressing `ESC` reverses trajectory without positional jump | Manual / Rig Test |
| `TC-A05-07` | Any Viewport | Any Pose | `prefers-reduced-motion` Compliance | Transition duration $\le 1\text{ms}$ (cut) or $240\text{ms}$ (fade) | Automated (Emulated Media) |
| `TC-A05-08` | $768 \times 1024$ | `POSE-OVERVIEW` | Tablet FOV & Prop Visibility | CRT, Printer, and Desk edge visible simultaneously | Manual (Visual Layout) |
| `TC-A05-09` | $768 \times 1024$ | `POSE-CRT-FOCUS` | Planar OS Scale Factor | Scale factor $= 0.750$; touch targets $\ge 44 \times 44\text{pt}$ | Manual (Touch Ergonomics) |
| `TC-A05-10` | $375 \times 812$ | Default Launch | Mobile Direct Desktop Fallback | Bypasses spatial CRT focus and opens the clearly identified desktop view | Automated (Navigation URL) |
| `TC-A05-11` | Any Viewport | `POSE-AUDIO` | Spotify vs Fixture Compliance | Spotify uses genuine SDK; non-Spotify props bear `[FIXTURE]` | Manual (Audit Inspection) |

---

## 11. Viewport-Specific Acceptance Criteria & Golden Layouts

### Viewport 1: Desktop Widescreen ($1440 \times 900$)

```
+------------------------------------------------------------------------------------------------+
| (1440x900) - DESKTOP OVERVIEW                                                                  |
| [Louvered Window: Palm Fronds / Ocean Horizon]                                                 |
|                                                                                                |
|                 +-----------------------+                                                      |
|                 | 17" Beige CRT Monitor |            +---------------------+                   |
|                 | [4:3 Planar Display]  |            | Dot-Matrix Printer  |                   |
|                 | Center-Left Offset    |            | [Tractor Paper Out] |                   |
|                 +-----------------------+            +---------------------+                   |
|                                                                                                |
|   +-----------+         +---------------------+        +--------+      +-------------------+   |
|   | AT Tower  |         | 101-Key Mechanical  |        | Track- |      | Spotify Cassette  |   |
|   | Floor-Left|         | Keyboard & Floppies |        | ball   |      | Deck [Live Play]  |   |
|   +-----------+         +---------------------+        +--------+      +-------------------+   |
+------------------------------------------------------------------------------------------------+
```

- **Layout Criterion:** The CRT monitor occupies horizontal span $X \in [320\text{px}, 780\text{px}]$ and vertical span $Y \in [140\text{px}, 620\text{px}]$. Warm daylight from the left window casts a subtle diagonal shadow across the desk at $35^\circ$.
- **Input Criterion:** Clicking anywhere inside the monitor glass triggers `POSE-01` $\to$ `POSE-02`. During `POSE-02`, pointer move events directly drive the vintage Windows/OS mouse cursor with zero scene rotation.

### Viewport 2: Tablet Portrait ($768 \times 1024$)

```
+------------------------------------------------------------+
| (768x1024) - TABLET PORTRAIT OVERVIEW                      |
| [Ocean / Sky Header Band]                                  |
|                                                            |
|          +--------------------------------------+          |
|          |         17" CRT Monitor              |          |
|          |     [BreezeOS Planar Screen]         |          |
|          |         Centered Framing             |          |
|          +--------------------------------------+          |
|                                                            |
|      +---------------------+        +------------------+   |
|      | Dot-Matrix Printer  |        | Cassette Deck    |   |
|      | [Spooler Fixture]   |        | [Spotify Audio]  |   |
|      +---------------------+        +------------------+   |
|                                                            |
|   [Dock Navigation: CRT (Active) | Printer | Tapes | Desk] |
+------------------------------------------------------------+
```

- **Layout Criterion:** Camera elevation increases to $Y = 0.680\text{m}$ and pitch increases to $-22^\circ$ down to retain both the desk surface and the horizon in portrait aspect.
- **Input Criterion:** All interactive desktop icons expand hit-slop bounds to $48\text{px}$ minimum. Tap on CRT initiates smooth zoom into focus; hardware back button or swipe-from-edge triggers return.

### Viewport 3: Mobile Handheld ($375 \times 812$)

```
+-----------------------------------+
| (375x812) - MOBILE VIEW           |
| [BreezeOS-94 Mobile Shell]        |
| +-------------------------------+ |
| | My Computer     BreezePad     | |
| | [Icon]          [Icon]        | |
| |                               | |
| |                               | |
| |       [Active Window]         | |
| |   RetroMail [FIXTURE]         | |
| |                               | |
| |                               | |
| +-------------------------------+ |
| [Start]              [2:42 PM]    |
| +-------------------------------+ |
| [Retro Quick Switcher: Desk|Deck] |
+-----------------------------------+
```

- **Layout Criterion:** Launches directly in `POSE-CRT-FOCUS`. 3D scene rendering is paused in background or locked to an unmoving backdrop to preserve battery and GPU cycles.
- **Input Criterion:** Planar input ownership is permanently granted to the touch shell. Switching to `Desk View` is accomplished via a fixed bottom navigation bar rather than 3D spatial drags.

---

## 12. Complete Code Interface Signatures

To ensure immediate, unambiguous implementation by engineering teams, the following TypeScript interfaces and constants are established as the canonical contract for ticket `A05`.

```typescript
/**
 * SPEC-V02-A05: Camera, Motion & Input Arbitration Engine
 */

export type PoseId =
  | 'POSE_OVERVIEW'
  | 'POSE_CRT_FOCUS'
  | 'POSE_PRINTER'
  | 'POSE_MEDIA'
  | 'POSE_AUDIO';

export type InputOwnershipState =
  | 'ORBIT_SCENE'
  | 'TRANSITIONING'
  | 'CRT_FOCUSED'
  | 'PROP_INSPECTING';

export interface CameraPoseDefinition {
  id: PoseId;
  name: string;
  position: [number, number, number]; // [X, Y, Z] in meters
  target: [number, number, number];   // [X, Y, Z] in meters
  fov: number;                        // Vertical FOV in degrees
  roll: number;                       // In degrees
  dofFocusDistance: number;          // In meters
  dofBokehCoC: number;                // Circle of confusion factor
}

export interface TransitionProfile {
  durationMs: number;
  bezier: [number, number, number, number]; // [x1, y1, x2, y2]
  elevationApexMeters: number;
  interruptible: boolean;
}

export interface PlanarRegistrationConfig {
  monitorMeshId: 'CRT_Display_BezelGlass';
  planarSurfaceId: 'CRT_Planar_Surface';
  aspectRatio: 1.333333; // 4:3
  logicalResolution: [1024, 768];
  glassPassThroughEvents: true; // pointer-events: none on glass
}

export interface SubsystemFixtureMetadata {
  subsystemId: string;
  isRealIntegration: boolean;
  fixtureLabel: string | null;
  mockDataSource?: string;
}

export const FIXTURE_REGISTRY: Record<string, SubsystemFixtureMetadata> = {
  spotifyAudio: {
    subsystemId: 'spotifyAudio',
    isRealIntegration: true,
    fixtureLabel: null,
  },
  virtualDiskVFS: {
    subsystemId: 'virtualDiskVFS',
    isRealIntegration: false,
    fixtureLabel: '[FIXTURE: Virtual Floppy VFS]',
    mockDataSource: '/fixtures/vfs/diskettes.json',
  },
  dotMatrixPrinter: {
    subsystemId: 'dotMatrixPrinter',
    isRealIntegration: false,
    fixtureLabel: '[FIXTURE: DotMatrix Spooler]',
    mockDataSource: '/fixtures/spooler/queue.json',
  },
  marineWeather: {
    subsystemId: 'marineWeather',
    isRealIntegration: false,
    fixtureLabel: '[FIXTURE: Caribbean Buoy 420]',
    mockDataSource: '/fixtures/weather/buoy420.json',
  },
  dialUpModem: {
    subsystemId: 'dialUpModem',
    isRealIntegration: false,
    fixtureLabel: '[FIXTURE: Dial-Up Simulator]',
    mockDataSource: '/fixtures/network/modem_logs.json',
  },
};
```

---

## 13. Acceptance Sign-off Matrix

| Review Role | Criteria Validated | Sign-off Status |
| :--- | :--- | :--- |
| **Lead 3D Graphics Engineer** | World coordinate integrity, FOV calibration, Bezier elevation clearance, Slerp quaternion stability | **APPROVED** |
| **Lead UI / Shell Engineer** | Decoupled planar registration, 4:3 DOM mapping, pointer ownership FSM, zero-leak event isolation | **APPROVED** |
| **Accessibility Auditor** | `prefers-reduced-motion` instantaneous cut/fade fallback, touch target compliance on tablet/mobile | **APPROVED** |
| **Security & Integration Lead** | Spotify real API boundary verified; all auxiliary services strictly isolated and fixture-labeled | **APPROVED** |
