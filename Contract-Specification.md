# BreezeOS '94 Shared Runtime Contract Specification (R02)

Status: DRAFT, ready for the fresh AGY Medium read-only review.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Reviewer (pending): fresh AGY Medium session inside the protected read-only profile.
Authority: BreezeOS-94-Master-Plan.md section 5.
Service facts: Service-Inventory.md (R01) and R00-Execution-Environment.md.

This document does not authorize application development or infrastructure changes.
Production components must not run until the tickets that define them pass their own gates.

## 0. Terms

Define each term once. Use the same term everywhere in this document.

| Term | Meaning |
| --- | --- |
| Application | A BreezeOS presentation of a service, represented by one registry entry. |
| Service | An upstream system, for example Beszel or Immich. |
| Adapter | The OpenCode-owned connector that talks to a service. |
| Operation | A named function, for example load alerts or list albums. |
| Capability | A verified operation that an application may expose. |
| View model | The typed data that a presentation component consumes. |
| Envelope | The normalized service response that wraps domain data. |
| Hotspot | A 3D anchor that launches an application. |
| Fixture | Labeled demo data for development or testing. |
| Session | A service session owned by a provider above the room and desktop views. |
| Stale | Data older than its declared freshness limit. |

The word "must" marks a binding rule.
The word "should" marks a strong recommendation.

## 1. Program invariants

These rules bind all tickets and both author lanes.

1. Keep one application registry.
2. Keep one authoritative service inventory. See Service-Inventory.md.
3. Keep one session model.
4. Keep one notification contract.
5. A window is a visibility surface, not the owner of a service session.
6. Unknown is not zero.
   Unavailable is not healthy.
7. Do not invent service data, credentials, model results, or implementation evidence.
8. Keep credentials out of frontend code, task packets, and reports.
9. Use HTTPS hostnames for browser-facing links.
10. Use verified server-local addresses for gateway connections.
11. Distinguish host loopback from container loopback.
12. Preserve native service applications as fallbacks.
13. Runtime code must not read planning records.

## 2. Integration classification

Classify every supported function before you claim it.
Do not use the word "integration" without identifying its actual capability.

```ts
type IntegrationClass =
  | 'native-launch'       // open the native URL in a new browser context
  | 'read-only-summary'   // adapter shows verified data, no mutation
  | 'embedded-native'     // native UI inside a sandboxed frame
  | 'verified-action';    // mutation verified end to end

type IntegrationSource =
  | 'verified'            // backed by a real service check
  | 'fixture'             // labeled demo data, development or testing only
  | 'unresolved';         // R01 or the service ticket did not resolve it
```

Rules:

1. Assign one class to each supported function.
2. List only verified capabilities in the registry and envelope.
3. An unresolved function must not claim data, a connection, or an action.
4. A fixture must carry a visible label and must stay out of production.
5. Keep the native application available when a rich integration is limited.

## 3. Application registry

One registry holds props, hotspots, menu items, shortcuts, and notification launches.
An entry defines the application identity and its limits.
The runtime must derive window behavior, launch routing, and failure behavior from this registry.

```ts
type AppRegistryEntry = {
  id: string;                    // stable identifier, for example 'beszel'
  name: string;                  // display name
  icon: string;                  // icon reference
  hotspotId: string | null;      // references a Hotspot id that opens this application
  window: WindowPolicy;
  capabilities: string[];        // verified capability ids only
  integrationClass: IntegrationClass;
  integrationSource: IntegrationSource;
  nativeUrl: string | null;      // HTTPS fallback URL for browsers
  auth: AuthRequirement;
  onFailure: FailureBehavior;
};

type WindowPolicy = {
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
};

type AuthRequirement =
  | { kind: 'none' }
  | { kind: 'browser-login'; url: string }        // user-initiated login
  | { kind: 'gateway-credential' }                // secret stays server-side
  | { kind: 'native-login' };                     // user logs in at the native URL

type FailureBehavior =
  | 'honest-state'      // show the failure state from the envelope
  | 'native-fallback';  // offer the native URL when the integration fails
```

Rules:

1. The registry is the single launch path for props, shortcuts, menu, taskbar, and notifications.
2. A capability id must correspond to a verified operation.
3. The service inventory is the source of truth for addresses and status.
4. Service-specific capability lists stay unresolved until the matching S-ticket passes.
5. An application with no verified capability must not claim readiness.

## 4. Sessions and window state boundaries

Separate state into three layers.

| Layer | Owner | Examples | Persistence |
| --- | --- | --- | --- |
| Session state | Provider above App | Spotify device, playlist selection, terminal job, auth state | Provider lifetime and documented reload rules |
| Window state | Desktop shell | Visible, minimized, bounds, stacking order | Safe layout preferences only |
| Preference state | Desktop shell | Default window positions, sound mute | Saved preferences |

```ts
type WindowsState = {
  instances: WindowInstance[];
  activeId: string | null;
};

type WindowInstance = {
  instanceId: string;            // unique per open window
  appId: string;
  mode: 'normal' | 'maximized' | 'minimized';
  bounds: Rect | null;           // rendered bounds, null only when maximized
  restoreBounds: Rect | null;    // pre-maximize bounds, retained for the session
  z: number;                     // stacking order
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type PersistentPrefs = {
  version: number;
  windowPrefs: WindowPrefsRecord;   // safe layout preferences per application
  shell: {
    audio: { muted: boolean };
    reducedMotion: 'default' | 'reduce';
  };
};

type WindowPrefsRecord = Record<string, WindowPrefs>;

type WindowPrefs = {
  mode: 'normal' | 'minimized';      // persisted mode, never 'maximized'
  bounds: Rect | null;               // last safe position and size, clamped to the viewport
  restoreBounds: Rect | null;        // pre-maximize bounds when present
};
```

Rules:

1. A window never owns a session.
2. Closing a music player keeps music playing. The close action only hides controls.
3. Closing a terminal disconnects the view but must not terminate an active job.
4. An ordinary view returns to its full session state when it reopens.
5. Windows constrain to the usable viewport bounds.
6. Persist only safe layout preferences.
7. Never persist credentials, tokens, vault contents, or media content with geometry.
8. Restoration after reload follows a documented behavior. F02O proves preservation of a selected item and a mock session.
9. Navigation between room and desktop never resets an application session.
10. A maximized window keeps its restoreBounds. Returning to normal mode restores those bounds.
11. A maximized window never restores maximized. On reload or reopen it returns to normal mode.
12. Closing a window discards its window state. The application session keeps running. Reopening restores normal mode.

## 5. Service response envelope

Every service integration returns one normalized envelope.

```ts
type ServiceEnvelope<T> = {
  serviceId: string;
  status: ServiceStatus;
  observedAt: string;            // ISO 8601 UTC
  staleAfter: string | null;     // ISO 8601 UTC
  capabilities: string[];        // verified operations for this response
  data: T | null;                // domain-specific information
  error: SanitizedError | null;
};

type ServiceStatus =
  | 'ready'
  | 'unauthorized'
  | 'offline'
  | 'unsupported'
  | 'error'
  | 'unknown';                   // no observation yet, never treated as healthy

type SanitizedError = {
  code: string;                  // stable machine-readable code
  message: string;               // sanitized, user-facing explanation
  recovery: string | null;       // the recovery action, for example 'retry'
};
```

Status semantics:

| Status | Meaning | UI rule |
| --- | --- | --- |
| ready | The check returned verified data within freshness. | Present data as current. |
| unauthorized | Authentication or permission denied. | Show the recovery action, for example native login. |
| offline | The upstream service is unreachable. | Unavailable is not healthy. Show stale if cache exists. |
| unsupported | The operation or session does not support the request. | Disable the operation with an explanation. |
| error | A sanitized failure occurred. | Show the error and recovery action. |
| unknown | No observation exists yet. | Unknown is not zero. Show an explicit checking state. |

Freshness rules:

1. The UI must mark data as stale when the current time reaches staleAfter.
2. A stale marker is separate from the status value.
3. Offline with cached values still shows offline and stale.
4. Unknown must never render default zero values as healthy.
5. A limit on status values does not change the effective service semantics.

Error rules:

1. An adapter normalizes status, timestamps, and errors.
2. An error message must not leak credentials, tokens, host paths, or personal data.
3. The gateway normalizes upstream errors before the browser receives them.
4. Preserve documented recovery actions in the error field.

## 6. Notification events

```ts
type NotificationEvent = {
  id: string;                    // stable per source
  source: string;                // service or application id
  occurredAt: string;            // ISO 8601 UTC
  receivedAt: string;            // ISO 8601 UTC
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  destination: string | null;    // opens this application when selected
  entity: string | null;         // namespaced entity reference, for example 'immich:album/123'
  actions: NotificationAction[];
};

type NotificationAction = {
  id: string;
  label: string;
  actionId: string;                  // must reference an ActionDescriptor.actionId
  parameters: Record<string, unknown>;  // validated against the descriptor parameter contract
};
```

Rules:

1. Deduplicate by the pair (source, id).
2. A duplicate keeps the latest receipt.
3. Acknowledging a BreezeOS notification does not resolve the upstream incident.
4. A destination must resolve through the application registry.
5. An action must reference an ActionDescriptor.actionId whose capability is verified. An action without one must not appear.
6. Event grouping must not conceal new failures.
7. A destination opens the application. When the entity resolves, the application navigates to that entity.
8. An entity id carries its source as a namespace prefix, for example 'immich:album/123' or 'n8n:workflow/45'.
9. An action's parameters must satisfy the parameter contract of the referenced ActionDescriptor. The adapter checks parameters against that contract before dispatch.

## 7. Action lifecycle

Represent every action state explicitly.

```ts
type ActionDescriptor = {
  actionId: string;                // stable identifier, for example 'n8n:run-workflow'
  capabilityId: string;            // verified capability that grants the action
  target: string;                  // service id or native URL for the action
  permission: 'none' | 'authenticated' | 'owner-only';
  parameters: Record<string, unknown>;   // fixed parameter contract
  timeoutMs: number;               // maximum wait for a confirmed receipt or result
  completion: 'confirm-before-report';    // report only confirmed results
  ambiguousPolicy: 'no-auto-retry';       // the user decides after an ambiguous result
};

type ActionInvocation = {
  invocationId: string;            // one observed attempt
  actionId: string;                // references the ActionDescriptor
  idempotencyKey: string;          // receipt key; a repeat does not duplicate the mutation
  parameters: Record<string, unknown>;
  issuedAt: string;                // ISO 8601 UTC
  state: ActionState;
};

type ActionState =
  | { phase: 'requested' }
  | { phase: 'running' }
  | { phase: 'completed'; result: unknown }
  | { phase: 'failed'; error: SanitizedError }
  | { phase: 'ambiguous' };       // ambiguous network result
```

Rules:

1. An action declares target, permission, parameters, receipt, running state, completion, failure, and ambiguous-result behavior.
2. Do not automatically retry a mutation after an ambiguous network failure.
3. An ambiguous result gives the user an explicit choice to re-check or retry.
4. The UI must never represent an unconfirmed operation as successful.
5. Use a native application where recreating an action adds risk without improving the experience.
6. Do not remove third-party framing protections as a blanket embedding solution.
7. A repeated action reuses its idempotency key. The service applies the mutation once.

## 8. View models

An adapter produces one typed view model per application.
A presentation component consumes only the documented view model interface.

```ts
type ApplicationViewModel<Source, View> = {
  appId: string;
  envelope: ServiceEnvelope<Source>;   // raw verified data from the adapter
  data: View | null;                   // transformed presentation data
  transformation: 'derived-from-envelope';  // the view model never carries a second source
};
```

Rules:

1. The view model embeds the envelope.
2. The adapter derives the transformed view data from the envelope data.
3. Presentation renders status honestly from the envelope.
4. AGY must not invent APIs, service data, credentials, or action semantics.
5. A fixture must be visibly labeled and confined to development and testing.
6. Unverified data never reaches production behind a verified claim.
7. Metadata and history values must match the selected service source.

## 9. Asset provenance and anchors

```ts
type AssetManifest = {
  assets: AssetEntry[];
};

type AssetEntry = {
  id: string;
  kind: 'model' | 'texture' | 'hdri' | 'exterior-media';
  locator: string;                // manifest-relative file path to the asset
  provenance: string;             // documented source
  rights: string;                 // documented license and use rights
  dimensions: Vec2Array | Vec3Array | null;
  orientation: Vec3Array | null;  // base rotation
  materials: (BakedMaterial | LiveMaterial)[];   // per-material binding
  dependencies: string[];
  exportSettings: Record<string, string>;
  anchors: Anchor[];
  variants: string[];             // quality variant ids
};

type Anchor = {
  id: string;
  hotspotId: string | null;      // direct binding to a Hotspot id, null for static placement
  localPosition: Vec3Array;
  localRotation: Vec3Array | null;
};

type Hotspot = {
  id: string;                    // stable id, referenced by AppRegistryEntry.hotspotId
  localPosition: Vec3Array;
  localRotation: Vec3Array | null;
};

type Vec2Array = [number, number];
type Vec3Array = [number, number, number];
```

Rules:

1. Record provenance, rights, dimensions, orientation, materials, dependencies, export settings, anchors, and variants.
2. Bind anchors to hotspot ids after the scene loads.
3. The registry entry, the hotspot, and the anchor share one hotspot id. No secondary mapping layer exists.
4. Do not change geometry while its anchors undergo acceptance.
5. Do not assume a model package contains every referenced texture.
6. Do not ship unoptimized originals.
7. An HDRI does not replace a convincing beach-window composition.

## 10. Camera poses

```ts
type CameraBank = {
  poses: CameraPose[];
};

type CameraPose = {
  id: string;                       // overview, crt, printer, media, audio-device
  position: Vec3Array;
  target: Vec3Array;
  intrinsics: CameraIntrinsics;     // deterministic lens values, required for every pose
  transition: {
    durationMs: number;
    easing: string;
  };
  reducedMotion: string | null;     // alternative pose id, null when this pose is its own reduced-motion form
  screenAlignment: ScreenAlignment | null;  // used only for the CRT focus
};

type CameraIntrinsics = {
  fovDegrees: number;
  aspect: number;
  near: number;
  far: number;
};

type ScreenAlignment = {
  surfaceId: string;                 // binds to the ScreenSurfaceContract surface id
  targetLocal: Vec3Array;            // focus point in surface local axes, zero = plane center
  upright: boolean;                  // plane appears upright, camera roll stays zero
};
```

Rules:

1. A05 specifies the named poses before F02O and before final CRT modeling.
2. O04 implements named camera states from this contract.
3. Transitions must be interruptible.
4. Prevent duplicate activation.
5. Support keyboard and touch alternatives.
6. Provide return navigation and a reduced-motion alternative for every pose. A pose names another pose, or declares itself the reduced-motion form with a null reference.
7. ScreenAlignment shares one framing definition with the surface contract. It does not define a second padding set.

## 11. Baked-lighting representation and bindings

This contract is frozen before F01A.
Changing the representation requires a revised R02 and a repeated F01 proof.

### 11.1 Representation

1. Default representation: combined daylight color atlases for static surfaces.
2. Export through the glTF extension KHR_materials_unlit.
3. An atlas contains material color and baked illumination.
4. Browser lights must not illuminate static baked materials again.
5. Store atlas color as sRGB.
6. GLTFLoader must restore the corresponding unlit materials and sRGB texture interpretation.

```ts
type BakedMaterial = {
  materialName: string;
  binding: 'unlit-baked';
  atlas: string;                    // manifest-relative file
  atlasSize: { widthPx: number; heightPx: number };  // image pixel dimensions
  textureSet: string;               // for example 'TEXCOORD_1'
  channels: { color: 'sRGB' };
  illumination: 'static-baked';
};

type LiveMaterial = {
  materialName: string;
  binding: 'lit-live';
  textureSet: string | null;
  illumination: 'scene-lights';     // live materials use real lights
};
```

### 11.2 UV, atlas, and material rules

1. Preserve authoring UVs in the Blender source.
2. Export atlas UVs in the texture-coordinate set referenced by each baked material.
3. Record in the manifest: the texture-coordinate set, atlas files, material bindings, image dimensions, and export settings.
4. Loader config must map the recorded texture sets and sRGB interpretation.
5. Browser lights, if present, affect only live materials.
6. Static surfaces must not receive new illumination at runtime.

### 11.3 Moving props and screens

1. Moving props and screens use separate geometry.
2. They use documented live materials.
3. Do not merge them into the static bake.

### 11.4 Ownership and limits

1. AGY owns the source, bake, atlas UVs, and export.
2. OpenCode owns loader configuration and runtime bindings.
3. OpenCode must not change composition or material design.
4. A static bake cannot provide arbitrary real-time relighting.
5. Weather or lamp variants require explicit variant assets or a revised contract.
6. F01O must prove this representation in the browser before production baking or hero-asset approval.
7. Rebaking production assets requires accepted F01O evidence using the current bake contract.

## 12. CRT screen surface and pointer ownership

Define the interactive surface independently from the decorative CRT glass.

```ts
type ScreenSurfaceContract = {
  surfaceId: string;                // for example 'crt-main'
  plane: {
    width: number;                  // world units
    height: number;
  };
  axes: {
    origin: Vec3Array;
    xAxis: Vec3Array;
    yAxis: Vec3Array;
    normal: Vec3Array;
  };
  focusFraming: {
    horizontalPadding: number;      // world units of inset inside the plane
    verticalPadding: number;        // world units of inset inside the plane
  };
  clipping: { enabled: true; rule: 'fit-exact' | 'contain' };
  transitions: {
    toDesktop: 'user-activation-on-plane';    // deliberate action on the plane
    toRoom: 'escape' | 'backdrop-click';      // explicit leave actions
  };
  projective: false;                // no pointer warping
  convexGlass: 'appearance-only';   // decorative, outside the interactive plane
};

type ScreenPointerState = {
  owner: 'desktop' | 'room';        // mutable runtime value, exactly one owner
};
```

Rules:

1. The default interactive surface is planar.
2. A shallow convex glass appearance must not warp pointer coordinates.
3. Text and controls must remain readable and reachable without decorative glass obscuring them.
4. Pointer ownership transfers to the desktop only after a deliberate user activation on the plane. A hover or an autoplay never transfers ownership.
5. Escape and a click on the backdrop outside the interactive plane return ownership to the room and trigger the recorded camera return transition.
6. While the desktop owns the pointer, room controls receive no desktop input, and plane pointer movement never moves the room camera.
7. A transfer to the room preserves the selected item and the active session. The desktop resumes from real application state on the next focus.
8. ScreenPointerState is runtime state. ScreenSurfaceContract is a static definition and never stores the current owner.
9. The focusFraming padding uses world units. It measures the inset inside the interactive plane.
10. The axes form a normalized orthogonal frame. Each axis has unit length and the axes meet at right angles.
11. The focused CRT surface is an authentic boot/desktop handoff: the original boot message is preserved for the already-selected hotspot app (the pending commit target) or the plain desktop entry, with no launcher menu.
12. The surface offers exactly one clear ENTER DESKTOP action plus RETURN TO ROOM. Keyboard focus and return navigation must work: Enter commits the pending hotspot app, Escape returns to the room. No type-to-boot prompt.
13. Test at 1440 by 900, 768 by 1024, and 375 by 812 viewports.
14. The narrow-screen and reduced-motion fallback is a clearly identified direct desktop view.
15. The user must approve a reference-desktop fallback before F02O passes.
16. Do not add a DOM-to-texture engine or pointer-warping subsystem to rescue a failed proof without revising this contract.

## 13. Fixed-camera comparison settings and color-patch tolerances

AGY and OpenCode agree on these settings before F01 runs.
The tolerance record must identify sample regions and account for edge antialiasing separately.

### 13.1 Comparison settings

| Setting | Value or rule |
| --- | --- |
| Camera | The approved fixed camera pose, recorded by position and target |
| Lens intrinsics | The CameraIntrinsics recorded with the pose, identical for both renders |
| Viewport | 1920 by 1080 pixels |
| Device-pixel ratio | 1 |
| Asset version | Identical for both renders |
| Export set | Identical for both renders |
| Color path | sRGB output, no post-processing |
| Loader path | KHR_materials_unlit with sRGB texture interpretation |
| Scene state | Fixed daylight bake, no time or weather variation |

Every comparison uses the same camera, journey, and asset version.

### 13.2 Sample regions

| Region | Purpose |
| --- | --- |
| Interior patch | Mean channel comparison on the patch, excluding a 4-pixel border |
| Edge band | Object-boundary pixels near the patch, measured separately |
| Shadow contact | Contact-shadow region |
| Highlight | Bright-surface region |
| Neutral gray | Two named neutral patches |

Record the pixel bounds of each region in the fixed-camera frame.

### 13.3 Metrics and tolerances

1. Interior metric: mean absolute per-channel difference in 8-bit sRGB.
   The pass rule is max(|delta R|, |delta G|, |delta B|) at or below the threshold.
   Interior color patches, Highlight, and Neutral gray use this metric.
2. Edge metric: the edge band passes when max over channels of the mean absolute per-channel delta is at or below 40 out of 255.
   Edge antialiasing uses this separate threshold.
3. The shadow-contact region uses the interior metric over its contact-shadow patch.
4. Record each run's averages and per-channel maxima.

Binding initial values:

| Metric | Initial threshold |
| --- | --- |
| Interior color patches | 12 out of 255 per channel |
| Highlight | 12 out of 255 per channel |
| Neutral gray | 12 out of 255 per channel |
| Edge band | 40 out of 255 per channel |
| Shadow contact region | 25 out of 255 per channel |

These thresholds are binding. A post-reference calibration does not make them optional.
Calibration protocol: after the first fixed-camera reference render, measure the sample regions against that reference. Record measured deltas and the re-recorded thresholds in the comparison record. Tighten a threshold when the reference bake supports it. A threshold always carries a number.
A clean structural record is not proof of completeness.

## 14. Service capability matrix

Source of the facts below: Service-Inventory.md.
Service-Inventory.md resolves endpoint reachability where it records it.
An S-ticket is complete only when its adapter returns verified evidence.
No S-ticket above is complete at this revision, so no service holds a runtime registry entry.
The IntegrationClass column therefore shows 'not assigned' for every pending service.
A projected class is a target, not a verified claim. It grants no capability.

| Service | Inventory status | Resolved now | Resolved by | Projected class | IntegrationClass | Registry |
| --- | --- | --- | --- | --- | --- | --- |
| Beszel | Endpoint VERIFIED, 200 OK | Host-network reachability | S01 adapter | read-only-summary | not assigned | Excluded until S01 |
| Compass | Endpoint VERIFIED, 200 OK | Host-network reachability | S02 adapter | read-only-summary | not assigned | Excluded until S02 |
| Copyparty | Endpoint VERIFIED, 401 auth challenge | Reachability, authentication prompt | S03 adapter | read-only-summary | not assigned | Excluded until S03 |
| Immich | Endpoint VERIFIED, 200 OK | Host-network reachability | S04 adapter | read-only-summary | not assigned | Excluded until S04 |
| Vaultwarden | Endpoint VERIFIED, 200 OK | Reachability, native identity | S05 verified native launch | native-launch | not assigned | Excluded until S05 |
| OpenCode terminal | CLI shim VERIFIED, version 1.18.35 | CLI availability | S06 secure attachment | verified-action | not assigned | Excluded until S06 |
| AGY terminal | CLI shim VERIFIED, version 1.4.0 | CLI availability | S07 secure attachment | verified-action | not assigned | Excluded until S07 |
| n8n | healthz VERIFIED, 200 OK | Health endpoint | S08 workflow adapter | verified-action | not assigned | Excluded until S08 |
| Multica | Endpoint VERIFIED, 200 OK | Host-network reachability | S09 adapter | read-only-summary | not assigned | Excluded until S09 |
| Breezeamp / Spotify | Endpoint VERIFIED, 200 OK | Playback platform per README | S12 closure | verified-action | not assigned | Excluded until S12 |
| BreezeOS | Endpoint VERIFIED, 200 OK | Frontend workspace | O01 runtime | not applicable | not assigned (shell host) | Not a service integration |
| Munder-Difflin | UNRESOLVED | No address recorded | Deferred | none | not assigned | Excluded |

Additional rules:

1. Do not claim an API capability that no verified check supports.
2. Do not invent music or token metrics for Multica.
3. No vault contents or credentials enter BreezeOS for Vaultwarden.
4. Generated metrics and invented agent identities never enter production.
5. Every avatar or status maps to a verified entity.
6. Adapters and gateways must run under a network context that reaches the host-routed services.
   See the network-context limitation in Service-Inventory.md.
7. Browser-facing links use HTTPS hostnames.
   Gateway connections use recorded server-local addresses.
8. Keep upstream secrets server-side. The gateway restricts upstream targets and operations.
9. Assign exactly one IntegrationClass member to each registered function when its ticket completes.
10. The shell host BreezeOS is not a service integration and carries no IntegrationClass.
11. A completed S-ticket moves a service from Excluded to Included in the runtime registry.
12. A projected class is advisory. It never enables a capability or a registry entry.

## 15. Contract change control

1. Runtime code must not read planning records.
2. A change to the baked-lighting representation requires a revised R02 and a repeated F01 proof.
3. A change to a screen-surface contract requires a revised R02 and a repeated F02O proof.
4. Each R02 revision gets a new revision number and a dated change note.
5. The controller records the source revision or snapshot in every handoff.
6. Reviewers receive accepted artifacts and evidence, not only the author narrative.

## 16. Glossary of resolved and pending items

Resolved in this contract:

- Registry schema and rules.
- Window and session state boundaries.
- Service envelope schema, statuses, and freshness semantics.
- Notification schema and deduplication.
- Action lifecycle with the ambiguous-result rule.
- View model contract.
- Asset manifest and anchor schema.
- Camera pose schema.
- Baked-lighting representation and bindings.
- CRT screen surface and pointer ownership.
- Comparison settings and the tolerance record structure.

Pending before F01 dispatch:

- The post-reference calibration of the section 13.3 thresholds, run against the first fixed-camera reference render.

Resolved after R01:

- Host-network endpoint reachability for the services listed in Service-Inventory.md.

Unresolved after R01:

- Product API capabilities for every service.
- Action semantics and freshness envelopes.
- Embedding restrictions.
- Munder-Difflin integration.

Do not advance a service ticket that depends on an unresolved capability.
The S-ticket that resolves it returns the evidence.