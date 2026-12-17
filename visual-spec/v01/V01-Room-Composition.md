# V01 Room-Composition Specification: Caribbean Home-Office Prototype

**System Classification:** Simulated Interactive Environment Prototype  
**Target Environment:** Nostalgic Late-1990s Caribbean Home Office  
**Asset Inventory:** 3D Desk, CRT Monitor, PC Tower, Bubblejet/Dot-Matrix Printer, Ergonomic Trackball, Window Frame, Hardcover/Paperback Books, 3.5" Floppy Disks & Audio Cassettes, Teak/Mahogany Wood Texture, High-Dynamic-Range Beach Exterior Plate, Reference Renders (`room_v2`–`room_v6`).  
**Coordinate Standard:** Right-Hand Cartesian System ($+X$ = Camera Right, $+Y$ = Up / Floor at $0.00\,\text{m}$, $+Z$ = Toward Camera / Room Interior). All linear dimensions are in meters ($\text{m}$), and angles are in degrees ($^\circ$).

---

## 1. Master-Plan Emotional & Visual Objectives

The scene establishes a high-appeal, sun-drenched coastal workspace blending productivity and escapism:
- **Atmospheric Palette:** Tropical sunlight ($5600\text{K}–6000\text{K}$), lime-washed cream stucco walls (`#F3EFE0`), rich Caribbean honey teak/cedar desk surfaces (`#734524`), and retro computer equipment in 1998 OEM beige/putty ABS plastics (`#C8BEA7` with subtle UV-yellowed patina).
- **Exterior View:** Exposed through a painted timber casement window: blindingly white coral sand, vibrant turquoise shallows (`#12B8AB`), a cobalt-navy horizon line (`#1A4373`), and framing coconut palm fronds swayed by onshore trades.
- **Lived-in Retro Authenticity:** Believable late-90s hardware clutter—coiled cables, diskette stacks, cassette cases, a thumb-controlled trackball, printed continuous stationery or tractor-feed drafts, and ambient ocean breeze represented via subtle curtain/flora movement.

---

## 2. Comparative Studies (A, B, C)

```
        STUDY A: WINDOW-SIDE DESK                STUDY B: DESK FACING SEA                STUDY C: CORNER OFFICE
       (Lateral Light / Profile)               (Direct Sea Vista / Backlit)          (Diagonal Golden Ratio / 45°)
 ┌──────────────────────┬─────────────┐  ┌─────────────────────────────────────┐  ┌───────────────────────┬─────────────┐
 │                      │ ~~~~~~~~~~~ │  │ \ \ \ \  TURQUOISE SEA  / / / / / / │  │ \ \ \ \  WINDOW \ \ \ │  PLASTER    │
 │   PLASTER WALL       │ ~ BEACH ~~~ │  │ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ │  │ \ \  PALMS & OCEAN \ \│  WALL &     │
 │                      │ ~~~~~~~~~~~ │  │ ┌─────────────────────────────────┐ │  │ ~~~~~~~~~~~~~~~~~~~~~ │  SHELVING   │
 │                      │ [PALM]      │  │ │          WINDOW FRAME           │ │  │ [PALM]                │  [BOOKS]    │
 ├──────────────────────┴─────────────┤  ├─┴─────────────────────────────────┴─┤  ├───────────────────┬───┴─────────────┤
 │                                    │  │                                     │  │     [CRT DISPLAY] │ [PRINTER]       │
 │   ┌────────┐                       │  │         ┌─────────────┐             │  │       (Center-L)  │ (Mid-Right)     │
 │   │  CRT   │     [PRINTER]         │  │         │ CRT MONITOR │             │  │                   │                 │
 │   └────────┘                       │  │         └─────────────┘             │  │ [TOWER] ┌───────┐ └──┬──────────────┤
 │  [TRACKBALL]      [BOOKS/FLOPPY]   │  │   [TRACKBALL]     [TOWER / PROPS]   │  │ (Floor) │TRACKB.│    │ [CASSETTES]  │
 └────────────────────────────────────┘  └─────────────────────────────────────┘  └─────────┴───────┴────┴──────────────┘
```

---

### Study A: Window-Side Desk (Perpendicular Wall Orientation)

#### Configuration & Spatial Placement
- **Desk Position:** Flush against the right-hand wall ($X = 0.20$, $Y = 0.74$, $Z = -0.80$).
- **Window Placement:** Long casement aperture on the lateral wall ($X = -1.45$, $Y = 1.35$, $Z = -0.90$).
- **CRT Placement:** Angled $20^\circ$ toward the user ($X = 0.05$, $Y = 0.74$, $Z = -0.85$).
- **Tower & Peripherals:** Tower mounted under-desk right; printer on an auxiliary credenza behind the desk.
- **Camera:** $X = -0.30$, $Y = 1.15$, $Z = 0.95$, Pitch: $-8^\circ$, Yaw: $+14^\circ$, FOV: $52^\circ$.
- **Eye Height:** $1.15\,\text{m}$ (ergonomic seated position).

#### Composition & Visual Balance
- **Exterior Share:** $\sim 24\%$ of frame along the left edge.
- **Lighting Dynamics:** Strong side raking key light from left to right. Accentuated specular streaks along the desk’s wood grain; dramatic shadow casting behind the CRT housing and tower casing.
- **Hotspot Visibility:**
  - *CRT Screen:* High clarity, no direct exterior reflection across the curved glass.
  - *Trackball:* Fully open in foreground ($Z = -0.40$).
  - *Printer:* Occluded partially by monitor bulk if looking from the left camera angle.
  - *Floppy/Cassettes:* Clustered on the right edge with high side-contrast.

#### Strengths
1. Excellent textural definition on wood and plastic bezels via high-contrast raking light.
2. Low specular glare on the CRT screen face.
3. Separation of primary interactive zones (CRT center, window periphery).

#### Risks & Mitigations
- *Risk:* Exterior beach vista feels like an afterthought relegated to a narrow side corridor.
- *Mitigation:* Broaden window aperture frame and introduce open wooden louvers casting slatted shadows across the desk.

---

### Study B: Desk Facing Sea (Frontal Coastal Horizon)

#### Configuration & Spatial Placement
- **Desk Position:** Centered directly in front of an expansive panorama window ($X = 0.00$, $Y = 0.74$, $Z = -1.10$).
- **Window Placement:** Broad multi-pane frame centered at ($X = 0.00$, $Y = 1.40$, $Z = -1.80$).
- **CRT Placement:** Dead center on desk ($X = 0.00$, $Y = 0.74$, $Z = -1.05$).
- **Tower & Peripherals:** Tower standing vertically on the floor ($X = 0.65$, $Y = 0.25$, $Z = -0.95$); printer on desk-left ($X = -0.55$, $Y = 0.74$, $Z = -1.00$).
- **Camera:** $X = 0.00$, $Y = 1.18$, $Z = 0.85$, Pitch: $-4^\circ$, Yaw: $0^\circ$, FOV: $65^\circ$.
- **Eye Height:** $1.18\,\text{m}$ (upright desk chair height).

#### Composition & Visual Balance
- **Exterior Share:** $\sim 48\%$ of frame (fills upper half of frame behind hardware).
- **Lighting Dynamics:** Direct, intense backlight from the tropical midday sky. Rims top edges of CRT and desk; requires aggressive interior ambient/bounce fill to prevent foreground assets from dropping into deep silhouette.
- **Hotspot Visibility:**
  - *CRT Screen:* High potential for silhouette; requires artificial boosting of the phosphor bloom to maintain readability against the blinding beach sand.
  - *Trackball & Keyboard:* Centered in immediate foreground; easily reachable.
  - *Printer & Tower:* Symmetrical flanking arrangement.

#### Strengths
1. Maximum emotional impact of the Caribbean setting—instant holiday escapism.
2. Symmetrical, clean visual hierarchy.

#### Risks & Mitigations
- *Risk:* Heavy backlighting destroys plastic aging detail on beige chassis; extreme visual competition between bright exterior and CRT content.
- *Mitigation:* Drop window sill height to desk level ($Y = 0.75\,\text{m}$) and add an exterior porch overhang/awning to throw soft shadow on the window top.

---

### Study C: Corner Office (Dynamic $45^\circ$ Diagonal Vista)

#### Configuration & Spatial Placement
- **Desk Position:** Angled diagonally across the north-west corner ($X = 0.05$, $Y = 0.74$, $Z = -0.85$, Rotation: $Y = -18^\circ$).
- **Window Placement:** Dominates the upper-left quadrant ($X = -0.95$, $Y = 1.30$, $Z = -1.40$, Width: $1.60\,\text{m}$).
- **CRT Placement:** Anchored slightly left of center, turned directly toward camera center ($X = -0.08$, $Y = 0.74$, $Z = -0.78$, Rotation: $Y = +12^\circ$).
- **Tower & Peripherals:** Tower positioned floor-left under window illumination; printer resting at right return angle ($X = 0.62$, $Y = 0.74$, $Z = -0.92$); books and props stacked on right wall-mounted shelves.
- **Camera:** $X = 0.25$, $Y = 1.16$, $Z = 0.75$, Pitch: $-7.5^\circ$, Yaw: $-12.0^\circ$, FOV: $56^\circ$.
- **Eye Height:** $1.16\,\text{m}$ (relaxed, leaning-in chair posture).

#### Composition & Visual Balance
- **Exterior Share:** $\sim 34\%$ of frame (occupying the upper-left third, framed by white-painted timber mullions and palm fronds).
- **Lighting Dynamics:** Diagonal $3/4$ key illumination from window. Sun patches hit desk center and floor; gentle diffuse bounce from cream plaster walls on the right illuminates dark crevices of beige plastic hardware. Controlled, crisp glass specular glints along the CRT curvature without washing out phosphor pixels.
- **Hotspot Visibility:**
  - *CRT Screen:* Hero-tier visibility in center-focal quadrant.
  - *Trackball:* Foreground right ($X = 0.18$, $Y = 0.75$, $Z = -0.48$), perfectly un-occluded.
  - *Printer:* Clearly identifiable mid-ground right; paper sheet acts as an additional high-value click target.
  - *Floppies & Cassettes:* Scattered naturalistically in mid-ground ($Z = -0.55$ to $-0.70$).
  - *Exterior Horizon:* Direct sightline past the left edge of the CRT.

#### Strengths
1. Ideal Golden Ratio composition: exterior vista balances heavy desk/printer mass on the right.
2. Natural separation between foreground tactile props and background coastal vista.
3. Maximizes three-dimensional volumetric depth through diagonal orthogonal lines.

#### Risks & Mitigations
- *Risk:* Right-hand wall can appear vacant if shelves are sparsely populated.
- *Mitigation:* Populate right-hand zone with layered props: stacked technical binders, floppy caddies, coiled headphone lead, and framed vintage maritime chart.

---

## 3. Recommended Study Selection: **Study C (Corner Office)**

### Rationale
1. **Interactive Hierarchy:** Study C keeps the CRT screen dead-center in the primary attention field while preserving a clean diagonal vector into the Caribbean horizon.
2. **Lighting Balance:** Eliminates the backlighting washout problem of Study B and the flat side-shadows of Study A. Raking $45^\circ$ light accentuates the tangible mold lines of late-90s hardware and the tactile grain of the teak desk.
3. **Hotspot Ergonomics:** Spatially separates every interaction point along an intuitive left-to-right depth diagonal: `[Beach Vista] -> [Tower] -> [CRT] -> [Trackball] -> [Floppies] -> [Printer] -> [Books]`.

---

## 4. Exact Camera, Geometry & Placement Targets (Study C)

```
========================================================================================
TOP-DOWN (X-Z) COORDINATE MAPPING (Floor Plane: Y=0.00)
========================================================================================
                                 [EXTERIOR / OCEAN HORIZON]
                                (Z = -3.50m to -100.0m)
-X <---------------------------------------------------------------------------------> +X
                    [Window Frame & Sill]
                   X = -0.95m, Z = -1.40m
                 ┌───────────────────────────┐
                 │ \ \ \ \ \ \ \ \ \ \ \ \ \ │
                 └───────────────────────────┘
                                                       [Cream Stucco Wall]
                                                       (X = +1.20m, Z = -2.00m to +1.00m)
                     [CRT Monitor]
                   X = -0.08, Z = -0.78
                         ┌───────┐                      [Printer Credenza]
                         │  CRT  │                    X = +0.62, Z = -0.92
                         └───┬───┘                       ┌─────────┐
    [PC Tower]               │                           │ PRINTER │
  X = -0.55, Z = -0.85       │                           └─────────┘
      ┌───────┐              │
      │ TOWER │         [Trackball]                  [Books & Disks]
      └───────┘       X = +0.18, Z = -0.48         X = +0.45, Z = -0.65
                            (O)                          [===][###]
                   ─────────────────────────────────────────────
                             [TEAK DESK FRONT EDGE]

                                  [CAMERA]
                            X = +0.25m, Z = +0.75m
                            Height (Y) = 1.16m
========================================================================================
```

### Transform Specification Table

| Asset Name | Position ($X, Y, Z$) in $\text{m}$ | Rotation ($X, Y, Z$) in $\text{deg}$ | Scale ($X, Y, Z$) | Key Surface / Material Link |
| :--- | :--- | :--- | :--- | :--- |
| **Main Camera** | $(+0.25, 1.16, +0.75)$ | $(-7.5, -12.0, 0.0)$ | $(1.0, 1.0, 1.0)$ | $\text{FOV} = 56.0^\circ$, Clip: $0.1\,\text{m} - 250\,\text{m}$ |
| **Teak Desk Body** | $(+0.05, 0.00, -0.85)$ | $(0.0, -18.0, 0.0)$ | $(1.60, 0.74, 0.85)$ | Aged teak wood texture, satin varnish |
| **CRT Monitor (17")** | $(-0.08, 0.74, -0.78)$ | $(2.5, +14.0, 0.0)$ | $(0.42, 0.40, 0.44)$ | OEM Beige ABS (`#C9BFAB`), Tinted Glass |
| **Tower PC Case** | $(-0.55, 0.00, -0.85)$ | $(0.0, +22.0, 0.0)$ | $(0.21, 0.46, 0.45)$ | Beige sheet metal, dual $5.25"$ + $3.5"$ drive |
| **Printer (Bubblejet)**| $(+0.62, 0.74, -0.92)$ | $(0.0, -28.0, 0.0)$ | $(0.42, 0.22, 0.36)$ | Two-tone putty grey (`#B8B09F`), paper feed |
| **Ergonomic Trackball**| $(+0.18, 0.74, -0.48)$ | $(0.0, -8.0, 0.0)$ | $(0.12, 0.06, 0.16)$ | Off-white body, marbleized red ball |
| **3.5" Floppy Stack** | $(+0.38, 0.74, -0.58)$ | $(0.0, +15.0, 0.0)$ | $(0.09, 0.04, 0.09)$ | Black/Blue/Beige shell plastics with adhesive labels |
| **Cassette Prop Pair** | $(+0.42, 0.74, -0.72)$ | $(0.0, -42.0, 0.0)$ | $(0.10, 0.03, 0.07)$ | Clear acrylic jewel case, magnetic tape reels |
| **Book Cluster (3x)** | $(+0.72, 0.74, -0.65)$ | $(0.0, -90.0, 0.0)$ | $(0.18, 0.12, 0.24)$ | Worn cloth bindings, sun-bleached spines |
| **Casement Window** | $(-0.95, 0.85, -1.40)$ | $(0.0, +12.0, 0.0)$ | $(1.60, 1.45, 0.12)$ | Satin white timber frame, latch hardware |
| **Exterior Quad Plate**| $(-1.40, 0.60, -8.50)$ | $(0.0, +10.0, 0.0)$ | $(16.0, 9.0, 1.0)$ | Beach exterior texture: sea, sand, palm assets |

---

## 5. Hotspot Positions & Interaction Matrix

Every interactive element is configured with a 3D bounding envelope, screen-space target anchor, and click/hover behavior.

```
========================================================================================
VIEWPORT HOTSPOT HUD MAP (Normalized Device Coordinates: -1.0 to +1.0)
========================================================================================
[-1.0, +1.0]                                                                [+1.0, +1.0]
 ┌───────────────────────────────────────┬─────────────────────────────────────────────┐
 │  [HS-07: EXTERIOR VISTA]              │                                             │
 │  Anchor: [-0.62, +0.48]               │                                             │
 │  (Audio: Ocean swell / Day/Night)     │        [HS-06: BOOKSHELF]                   │
 │                                       │        Anchor: [+0.65, +0.32]               │
 │                  [HS-01: CRT DISPLAY] │        (System Manuals / Docs)              │
 │                  Anchor: [-0.10, +0.12]                                             │
 │                  (Primary Terminal)   │            [HS-04: PRINTER]                 │
 │                                       │            Anchor: [+0.58, -0.05]           │
 │                                       │            (Print Queue / Logs)             │
 │                                       │                                             │
 │  [HS-02: PC TOWER]                    │      [HS-05: CASSETTES/FLOPPIES]            │
 │  Anchor: [-0.58, -0.42]               │      Anchor: [+0.38, -0.28]                 │
 │  (Power Toggle / Disk Insert)         │      (Media Loader / Audio Track)           │
 │                                       │                                             │
 │                     [HS-03: TRACKBALL]│                                             │
 │                     Anchor: [+0.16, -0.52]                                          │
 │                     (Input Settings / Calib)                                        │
 └───────────────────────────────────────┴─────────────────────────────────────────────┘
[-1.0, -1.0]                                                                [+1.0, -1.0]
```

### Hotspot Calibration Table

| Hotspot ID | Interactive Entity | World Center ($X, Y, Z$) | Bounding Box ($W, H, D$) | Screen NDC ($X, Y$) | Interaction Type | Hover / Click Feedback |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **HS-01** | **CRT Screen Surface** | $(-0.08, 0.95, -0.74)$ | $0.34 \times 0.28 \times 0.05\,\text{m}$ | $(-0.10, +0.12)$ | Primary Focus / Fullscreen | Camera push-in to 1:1 desktop view; degauss buzz SFX |
| **HS-02** | **Tower Power & FDD** | $(-0.55, 0.32, -0.80)$ | $0.21 \times 0.35 \times 0.30\,\text{m}$ | $(-0.58, -0.42)$ | System Control / Media | Power switch click; floppy drive latch seek noise |
| **HS-03** | **Trackball Hardware** | $(+0.18, 0.77, -0.48)$ | $0.14 \times 0.08 \times 0.18\,\text{m}$ | $(+0.16, -0.52)$ | Setting Selector | Ball spins on hover; opens mouse sensitivity dialog |
| **HS-04** | **Bubblejet Printer** | $(+0.62, 0.85, -0.90)$ | $0.44 \times 0.24 \times 0.38\,\text{m}$ | $(+0.58, -0.05)$ | Document Spooler | Line-feed mechanical clatter; dispenses text report |
| **HS-05** | **Media Caddy (Disks)**| $(+0.40, 0.76, -0.62)$ | $0.22 \times 0.10 \times 0.20\,\text{m}$ | $(+0.38, -0.28)$ | App Switcher | Shuffles disk stack; mounts software image |
| **HS-06** | **Reference Books** | $(+0.72, 0.82, -0.65)$ | $0.24 \times 0.16 \times 0.28\,\text{m}$ | $(+0.65, +0.32)$ | Help / Documentation | Spine pulls forward; opens hypertext manual |
| **HS-07** | **Window Landscape** | $(-0.95, 1.35, -1.40)$ | $1.40 \times 1.10 \times 0.20\,\text{m}$ | $(-0.62, +0.48)$ | Ambient State / Audio | Toggles ambient trade-wind and wave audio intensity |

---

## 6. Lighting, Atmosphere & Texture Specification

### 1. Key Light (Direct Sun)
- **Source Type:** Directional Light (`SunLight`).
- **Vector / Direction:** From $[-0.75, -0.55, -0.35]$ (high exterior left, streaming through window).
- **Color Temperature:** $5400\,\text{K}$ (clear tropical midday sunlight, pale golden tint `#FFF5E4`).
- **Intensity:** $85,000\,\text{Lux}$ (direct solar equivalent, calibrated for tone-mapping).
- **Shadows:** Hard penumbra with slight contact softening (`PCFSoftShadowMap`, bias: $-0.00015$).

### 2. Sky & Ocean Bounce (Fill Light)
- **Source Type:** Directional / Ambient Hemisphere.
- **Sky Color:** Deep tropical zenith blue (`#4A90E2`).
- **Ground / Beach Bounce:** Warm lime-sand cream (`#EFE8D3`) bouncing upward at $+Y$.
- **Intensity:** $12,000\,\text{Lux}$ equivalent fill to preserve beige plastic chassis details.

### 3. CRT Terminal Self-Illumination
- **Source Type:** Rectangular Area Light (facing $+Z$, dimension $0.32 \times 0.24\,\text{m}$).
- **Color Temperature:** $6800\,\text{K}$ (vintage phosphor cool white-green `#E2FFF4`).
- **Luminance:** $180\,\text{cd/m}^2$.
- **Surface Bloom:** Subtle Gaussian lens bloom along the glass curvature; faint raster scanlines ($0.5\,\text{mm}$ pitch).

---

## 7. Visual Acceptance Checklist

Use this checklist to validate scene builds against prototype requirements before approving camera cutscenes or render integration.

### A. Composition & Perspective Alignment
- [ ] **Horizon Line Consistency:** The ocean horizon rests precisely at $Y_{\text{screen}} = +0.38 \pm 0.02$, comfortably cutting across the window frame without intersecting the top of the CRT monitor.
- [ ] **Golden Ratio Division:** The window edge and CRT center adhere to the $1/3 : 2/3$ vertical thirds rule within $\pm 3\%$.
- [ ] **Occlusion Integrity:** The CRT monitor does not clip or occlude more than $5\%$ of the active printer paper zone or trackball silhouette.
- [ ] **Parallax Readiness:** Camera orbit range ($\pm 6^\circ$ yaw, $\pm 3^\circ$ pitch) reveals true 3D separation between monitor bezel, trackball body, desk surface, and distant palm tree layers.

### B. Material & Color Calibration
- [ ] **ABS Plastic Degradation:** Monitor and tower housings display correct 1990s flame-retardant brominated ABS discoloration (warmer, yellowed front faceplate vs. paler metal side panels).
- [ ] **Teak Desk Surface:** High-resolution normal map exposes subtle wood grain pores, tool marks, and matte varnish sheen (roughness: $0.38–0.52$; specular: $0.04$).
- [ ] **Exterior Ocean Palette:** Distinct visual separation between near-shore turquoise shallows (`#12B8AB`), intermediate reef shadows (`#0E6875`), and deep ocean cobalt (`#1A4373`).
- [ ] **Glass Reflection Profile:** CRT front face displays an anti-glare curvature with soft specular sheen from the window, without obscuring green/white terminal text characters.

### C. Lighting & Exposure Budget
- [ ] **Dynamic Range Compression:** ACES or Filmic tone-mapping applied; exterior beach sand is blindingly bright without clipping into flat, unrecoverable pure white (`#FFFFFF`).
- [ ] **Shadow Readability:** Under-desk tower cavity and right-side wall shelf recesses retain minimum ambient detail ($> 8\%$ luminance floor).
- [ ] **No Reverse Shadow Artifacts:** Light leaks along the window mullion seams and table-wall joints are entirely sealed (shadow bias verified).

### D. Interaction & Usability Checks
- [ ] **Hotspot Precision:** All 7 clickable collider bounds enclose their corresponding physical props with no overlapping hit-volumes.
- [ ] **CRT Legibility:** Terminal typography (monospaced fixed-width raster font) remains legible at default camera FOV ($56^\circ$) without requiring zoom.
- [ ] **Trackball Accessibility:** The trackball sits unencumbered in the lower-right interactive foreground quadrant, free of wire clipping or floating prop defects.
