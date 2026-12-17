# BreezeOS '94: master delivery and harness-routing plan

Date: 2026-10-16

Revision: 2. Incorporates the six findings from the independent planning audit.

Status: planning handoff. Saving this document does not authorize application development or infrastructure changes.

This document combines the end-to-end roadmap with binding task ownership and harness-routing instructions.
It supersedes the broad routing assignments in the earlier conversational roadmap.
The existing root Plan.md, Design.md, Progress.md, and Decisions.md describe the Spotify companion milestone.
Preserve those documents as component records.

## 1. Problem statement

The prototype contains recognizable equipment and application concepts, but three gaps prevent the intended experience:

1. Primitive geometry, inconsistent materials, and basic lighting reduce visual credibility.
2. Separate room and desktop views break spatial continuity.
3. Most service interfaces still display demonstrations rather than verified information.

Breezeamp established the required implementation pattern:

Persistent runtime → authoritative service state → contextual interface → explicit failure states → automated checks → real-account validation.

Apply that pattern throughout BreezeOS.
Do not draw convincing interfaces and invent their functionality afterward.

## 2. Vision and success criteria

### Emotional target

Your first computer, still running, inside the Caribbean home office you always wanted.

The scene must communicate bright daylight, white sand, turquoise shallows, an open horizon, and moving palms.
The interior combines warm wood, cream plaster, beige equipment, paper, books, magazines, and believable household clutter.
The workstation includes a CRT, keyboard, trackball, CD-ROM drive, floppy media, and an appropriate printer.
The temporal reference deliberately spans 1994 through the early 2000s.
The name marks the beginning of the user's computing story.

### Product boundaries

BreezeOS is an interactive room, persistent desktop workspace, and contextual interface to existing services.
It is not an operating-system kernel or a replacement implementation of every service.
Use a custom interface where it adds value.
Retain an Open original application action for advanced operations.

### Visual layers

| Layer | Language | Acceptance principle |
| --- | --- | --- |
| Physical room | Realistic tropical home office | Believable scale, construction, materials, lighting, and motion |
| Desktop | Late-1990s personal computing | Consistent bevels, compact controls, typography, icons, and focus |
| Applications | Domain-specific interpretations | Albums for media, instruments for telemetry, project boards for agent work |

### Success

- Emotional: the opening view feels like a desirable Caribbean home office.
- Functional: music, files, photos, metrics, automation, and agent work support daily use.
- Technical: navigation preserves sessions, failures remain honest, and private data stays protected.
- Operational: deployment and rollback are reproducible.
- Execution: each harness can complete bounded tickets without rediscovering the architecture.

## 3. Verified baseline and uncertainties

These observations describe the planning session, not permanent service guarantees.
R00 and R01 must refresh them before implementation.

- The frontend uses Vite, React, React Three Fiber, and Three.js.
- Breezeamp has automated unit, browser, callback, and build validation.
- The recorded Spotify milestone still awaits real-account playback validation.
- Multica frontend and backend containers are running, with a configured multica.tenagarcia.es route.
- Multica is an agent workspace/governance platform, not a music-stem service.
- Compass discovers and organizes services, dashboards, and documents.
- Munder-Difflin's actual integration interfaces remain unverified.
- The project was untracked inside a parent Git repository during prior implementation.
- Blender was not found on the current shell's PATH.
- AGY lists gemini-3.8-flash-medium and gemini-3.8-flash-high.
- OpenCode lists azure/deepseek-v4-flash.
- The model listing does not establish that the DeepSeek deployment is revision 0731.

## 4. Architecture decisions

1. Preserve the current frontend foundation.
2. Replace room assets and improve runtime structure incrementally.
3. Store persistent application state above room and desktop views.
4. Treat a window as a visibility surface, not the owner of a service session.
5. Use one application registry for props, hotspots, menus, shortcuts, and notifications.
6. Use one authoritative service inventory.
7. Add one small host-local gateway only where private APIs require it.
8. Keep service credentials outside frontend code and task packets.
9. Use HTTPS hostnames for browser connections.
10. Use verified server-local addresses for gateway connections.
11. Distinguish host loopback from container loopback.
12. Preserve native service applications as fallbacks.
13. Use Blender source assets and reproducible browser exports for the room.
14. Do not create an arbitrary URL proxy or unrestricted command runner.

Persistent state includes music, open applications, layout, selected items, terminal references, notifications, and preferences.
Do not persist credentials or sensitive application content with window geometry.

## 5. Shared contracts

R02 defines the concrete schemas before production components consume them.

### Application registry

Each application entry identifies its stable ID, display name, icon, hotspot, window limits, capabilities, connection mode, and native URL.
It also identifies authentication requirements and failure behavior.

### Service response

| Field | Meaning |
| --- | --- |
| serviceId | Stable application/service identifier |
| status | Ready, unauthorized, offline, unsupported, or error |
| observedAt | Source observation time |
| staleAfter | Point at which the UI must show stale information |
| capabilities | Verified operations for this integration |
| data | Domain-specific information |
| error | Sanitized explanation and recovery action |

Unknown is not zero.
Unavailable is not healthy.

### Notification event

Each event includes a stable ID, source, occurrence time, receipt time, severity, title, detail, destination, and relevant entity.
Optional actions must represent supported operations.
Deduplicate by source and ID.
Acknowledging a BreezeOS notification does not imply upstream incident resolution.

### Action lifecycle

Represent requested, running, completed, failed, and unknown-result states explicitly.
Do not automatically retry a mutation after an ambiguous network failure.

### Asset and camera contracts

Each asset records provenance, rights, dimensions, orientation, materials, dependencies, export settings, anchors, and quality variants.
Camera poses specify position, target, transition behavior, screen alignment, and reduced-motion alternatives.

R02 must freeze the following bake/export contract before F01A starts:

- Default representation: combined daylight color atlases for static surfaces, exported through glTF's KHR_materials_unlit extension.
- The atlases contain material color and baked illumination. Browser lights must not illuminate those static materials again.
- Store atlas color as sRGB. GLTFLoader must restore the corresponding unlit materials and sRGB texture interpretation.
- Preserve authoring UVs in the Blender source. Export atlas UVs in the texture-coordinate set referenced by each baked material.
- Record that texture-coordinate set, atlas files, material bindings, image dimensions, and export settings in the manifest.
- Moving props and screens use separate geometry and documented live materials. Do not merge them into the static bake.
- AGY owns the source, bake, atlas UVs, and export. OpenCode owns loader configuration and runtime bindings.
- A static bake cannot provide arbitrary real-time relighting. Weather or lamp variants require explicit variant assets or a revised contract.
- F01O must prove this representation in the browser before production baking or hero-asset approval.

Use this default unless F01 demonstrates a named requirement it cannot satisfy.
Changing representation requires a revised R02 contract and a repeated F01 proof before production resumes.

R02 must also define the screen surface independently from the decorative CRT glass.
The default interactive surface is planar, with a shallow convex glass appearance that does not warp pointer coordinates.
Record screen dimensions, local axes, focus framing, content clipping, and pointer ownership.
F02O must prove this contract before final CRT modeling.

### Integration classification

Classify each supported function as native launch, read-only summary, embedded native UI, or verified action.
Do not use the word integration without identifying its actual capability.

## 6. Harness responsibilities

The controller coordinates execution through both CLIs.
Its role is packet preparation, dispatch, evidence inspection, acceptance, and integration.

| Area | Exclusive author | Other lane's role |
| --- | --- | --- |
| Registry and shared contracts | OpenCode / DeepSeek | AGY checks usability coverage |
| Persistent state and sessions | OpenCode / DeepSeek | AGY consumes documented interfaces |
| Gateway and service adapters | OpenCode / DeepSeek | AGY receives sanitized fixtures |
| Authentication and permissions | OpenCode / DeepSeek | AGY designs visible states |
| Window behavior and persistence | OpenCode / DeepSeek | AGY designs window appearance |
| Desktop/application presentation | AGY / Gemini | OpenCode integrates and tests |
| Blender models and lighting | AGY / Gemini | OpenCode checks export compatibility |
| Scene loading and hotspot routing | OpenCode / DeepSeek | AGY supplies assets and anchors |
| Camera interpolation and input | OpenCode / DeepSeek | AGY supplies approved poses and motion references |
| Component styling | AGY / Gemini | OpenCode reports defects |
| Automated regression tests | OpenCode / DeepSeek | AGY supplies visual acceptance cases |
| Visual acceptance | Fresh AGY session, read-only | OpenCode supplies the running build |
| Deployment and recovery | OpenCode / DeepSeek | AGY performs visual smoke checks |
| Bootstrap and review isolation verification | Controller using ordinary tools | Neither author lane may self-exempt from prerequisites |

### Shared-file ownership

App.tsx, main.tsx, BreezeDesktop.tsx, and RoomScene.tsx are OpenCode-owned integration files.
AGY places presentation work in separate components and styles.
AGY must not independently change application lifecycle or service behavior.

OpenCode owns a Beszel adapter and its view model.
AGY owns the Beszel instruments and charts that consume that view model.
Apply the same separation to every service application.

### Model policy

- Use gemini-3.8-flash-medium for routine AGY tasks.
- Use gemini-3.8-flash-high only for named composition, lighting, diagnosis, and final visual-review tasks.
- Verify the requested DeepSeek revision during R00.
- Use azure/deepseek-v4-flash only after verifying the deployment satisfies that requirement.
- Do not substitute models automatically.

R00 is a controller-owned bootstrap task, not a DeepSeek-authored task.
The controller uses ordinary CLI/provider tools to verify models before dispatching either lane.
An alias listing alone does not prove the DeepSeek revision.
Record provider/deployment evidence for revision 0731, or block that lane and request an explicit model decision.

## 7. Controller operating rules

1. Assign one author to each ticket.
2. Assign one writer to each file at a time.
3. Declare allowed files before execution.
4. Identify the source revision or snapshot in every handoff.
5. Give the receiving harness only required context.
6. Run tests and renderers through ordinary tools.
7. Return failed gates to the original author.
8. Require explicit reassignment before changing authors.
9. Keep credentials out of packets and reports.
10. Activate production changes only under release authorization.
11. Reassess after two failed corrections to the same issue.
12. Require evidence beyond a successful process exit.
13. Apply the verified review profile to every read-only review invocation.

Ticket states:

```text
READY → AUTHORING → MACHINE_VALIDATION → REVIEW_REQUIRED or ACCEPTED → INTEGRATED
```

Machine failure returns to the author with exact failure evidence.
Missing inputs produce BLOCKED with the prerequisite named.
Scope conflicts return to the controller before additional edits.
Do not advance while required evidence is missing.

## 8. Required task packet

```text
ID:
Outcome:
Owner harness:
Exact model:
Working directory:
Prerequisites:
Source revision or snapshot:
Required inputs:
Allowed files:
Forbidden changes:
Implementation steps:
Machine validation:
Visual validation:
Definition of done:
Reviewer:
Required output artifacts:
Budget:
Stop conditions:
```

The controller rejects incomplete packets before dispatch.
Each ticket must produce one observable result.
Do not issue tickets such as finish the room or integrate all agents.

### Completion report

```text
Ticket:
Result: PASS | FAIL | BLOCKED
Changed files:
Source revision or snapshot:
Validation commands and results:
Evidence paths:
Unresolved limitations:
Scope deviations:
Next eligible ticket:
```

Keep reports compact.
Retain large logs and screenshots as artifacts.

## 9. CLI invocation templates

These templates describe future execution.
The controller sets the subprocess working directory from the packet.
Replace generic packet references with the assigned absolute packet path.

### AGY read-only task

```bash
agy --model gemini-3.8-flash-medium --mode plan --output-format json --print "Read the assigned task packet. Inspect only its required inputs. Perform the specified read-only task. Return the required completion report."
```

### AGY approved presentation or asset task

```bash
agy --model gemini-3.8-flash-medium --mode accept-edits --output-format json --print "Execute the assigned task packet. Change only its allowed files. Run its validation steps. Stop on any declared stop condition."
```

Use the high model only where the ticket assigns it.

### OpenCode approved task

```bash
opencode run --dir "/path/to/assigned/workspace" --model "azure/deepseek-v4-flash" --format json --file "/path/to/task-packet.md" "Execute this ticket only. Follow its file boundaries, contracts, validation steps, and stop conditions."
```

The DeepSeek alias remains conditional on R00's revision verification.
Do not use AGY's permission-bypass flag or OpenCode's --auto flag.
Reuse an author session only for corrections to the same ticket.
Start independent reviews in fresh sessions.

### Mandatory review isolation for both CLIs

The commands above do not enforce read-only access by themselves.
AGY plan mode and a fresh OpenCode session are not substitutes for an access boundary.

R00 must verify one review profile per CLI before any review dispatch.
Each profile records the exact launcher, permission configuration, source snapshot, readable paths, writable scratch paths, and network policy.
Use an existing OS sandbox or verified tool restrictions rather than building a new orchestration framework.

The reviewed source and evidence must be immutable inputs.
Reviewers may write CLI session/cache data only in isolated scratch storage.
Do not expose production credentials, host management sockets, writable checkouts, or production command endpoints.
Permit only required model-provider access. Supply visual evidence or a non-production read-only preview instead of production control access.

Verification procedure:

1. Mount or expose a disposable source fixture through the proposed review profile.
2. Attempt a harmless fixture write through each CLI's available tool path.
3. Confirm the access boundary denies the write independently of the model's decision to comply.
4. Confirm writes outside approved scratch storage and access to excluded host resources are denied.
5. Confirm reading the fixture, producing a review, and using isolated CLI scratch storage still work.
6. Record enforcement evidence and source hashes before and after the probe.

Do not probe production resources or use real secrets to test isolation.
A matching source hash is necessary but does not prove isolation by itself.
Model refusal alone does not prove enforcement. Retain OS or tool-policy denial evidence from the harmless probes.
If the controller cannot establish the boundary, mark that CLI's reviews BLOCKED.

For AGY review, run the read-only template inside its verified profile.
For OpenCode review, run the following template inside its verified profile:

```bash
opencode run --dir "/path/to/read-only/snapshot" --model "azure/deepseek-v4-flash" --format json --file "/path/to/read-only/review-packet.md" "Audit this immutable snapshot. Return findings only. Do not edit files, execute mutations, or access production services."
```

The controller must use the profile's recorded launcher around that command.
Do not run this review template directly against the author workspace.

## 10. Poly Haven acquisition and asset pipeline

Use Poly Haven during production.
Ship approved, optimized files locally.
Do not make the running room depend on its live API.

Poly Haven models, textures, and HDRIs are CC0 according to its asset license.
The live API has separate identification and attribution requirements.
Website preview renders are not covered by the asset license merely because they appear beside a CC0 asset.

| Asset group | First approach | Owner |
| --- | --- | --- |
| Desk, chair, shelves, containers | Reuse suitable models | AGY |
| Books, stationery, household props | Reuse and arrange | AGY |
| Wood, plaster, flooring, metal | Reuse suitable PBR textures | AGY |
| Lighting environment | Evaluate suitable HDRIs | AGY |
| CRT, keyboard, case, trackball, printer | Find close matches, otherwise model missing hero assets | AGY |
| Window and shutters | Reuse, adapt, or model for the approved proportions | AGY |
| Beach exterior | Separately licensed image/video or suitable original asset | AGY |

Acquisition steps:

1. AGY shortlists candidates using the catalog or official API.
2. AGY records fit, dimensions, dependencies, and rights.
3. The controller downloads approved candidates through ordinary tools.
4. AGY inspects the actual model in Blender.
5. AGY normalizes scale, orientation, materials, and geometry.
6. AGY exports the browser variant and dependency manifest.
7. OpenCode validates loading, anchors, dependencies, and runtime cost.

Reject unsuitable period or stylistic matches even when free.
Do not download the entire library or ship unoptimized originals.
Do not assume a model package contains every referenced texture.
An HDRI does not replace a convincing beach-window composition.
Rectangular objects can remain rectangular, but blockout quality is not final quality.

## 11. Dependency map

```text
R00 (controller) → R01 → R02 → protected contract review
R00 → R03 (binding performance contract)
R02 → V01 → user composition approval → A05 → F02O
R02 → F01A → F01O
R02 → V03 → user desktop approval
R02 → O01
R01 + R02 → O02
O01 + approved V03 → A01 → OpenCode shell integration

R03 + approved V01 + F01O + F02O → V02 → A02/A03 → A04 → O03
O01 + A05 + O03 → O04
O04 + O03 + integrated A01 → O05
O01 + O02 + integrated A01 → service tickets
Service tickets → N01/N02
Room + spatial interaction → E01/E02/E03/E04
Integrated product → Q01/Q02/Q03 → D01 → D02
```

Each production ticket also requires approval of its applicable specification.
V01 composition and V03 desktop direction require user visual approval.
V01 is not complete until composition approval is recorded. Do not dispatch V02 before that approval.
F01 and F02 use disposable proofs, not final hero geometry or production bakes.
Production asset approval requires accepted F01O, F02O, and R03 evidence.
Batch headings group responsibilities. This dependency map determines dispatch order.
An unresolved service blocks only its dependent integration.

## 12. Batch A: preflight and contracts

### R00: verify execution prerequisites

Owner: controller using ordinary tools. Application edits: none.
Do not invoke an unverified model to complete its own bootstrap verification.

1. Verify the DeepSeek deployment revision and AGY model IDs through CLI/provider evidence.
2. Establish an approved Blender executable and version.
3. Record GPU/render capability and reference browser/device.
4. Establish a recoverable project baseline with explicit authorization.
5. Record start commands, installed versions, and existing checks.
6. Capture room, desktop, and player screenshots.
7. Complete or classify Breezeamp's real-account validation.
8. Verify the protected AGY and OpenCode review profiles defined in section 9.

Output: execution environment record, model evidence, review-profile evidence, baseline evidence, and recovery procedure.
Done: both lanes have verified tools, protected review procedures, and recoverable workspaces.
Stop: missing Blender runtime, unresolved model revision, unverified review isolation, or no recoverable baseline.

### R01: verify service capabilities

Owner: OpenCode. AGY involvement: none.

1. Verify product identity and installed version.
2. Resolve browser URL and server-side upstream.
3. Identify authentication and actual API capabilities.
4. Determine embedding restrictions.
5. Classify read operations and actions.
6. Record health and freshness behavior.

Output: one authoritative service inventory.
Done: every service is verified, limited, or explicitly unresolved.

### R02: define shared runtime contracts

Owner: OpenCode. Reviewer: fresh AGY Medium session, read-only.

OpenCode defines registry, sessions, status envelopes, notifications, action states, view models, asset anchors, and camera poses.
AGY checks coverage for loading, empty, stale, unauthorized, failure, navigation, and workspace-preservation states.
OpenCode records the section 5 bake and screen contracts, including all bindings and runtime limitations.
Before F01 runs, AGY and OpenCode agree on fixed-camera comparison settings and numeric color-patch tolerances.
The tolerance record must identify sample regions and account for edge antialiasing separately.

Done: contracts support the required product without speculative generalization.
AGY must not start production application components before this gate passes.

### R03: freeze the performance acceptance contract

Owner: OpenCode. Prerequisite: R00. Reviewer: controller using measurement evidence.

1. Name the actual reference desktop and secondary device, including CPU/GPU, OS, browser version, and power mode.
2. Record viewport, device-pixel ratio, quality preset, and supported orientation for each device.
3. Identify physical devices rather than treating viewport emulation as device-performance evidence.
4. Measure the baseline using the procedure below.
5. Record the benchmark inputs, scripts/commands, and results in the acceptance record.
6. Accept the binding defaults below or request a specific user-approved exception before production asset approval.

Binding defaults:

| Measure | Pass threshold |
| --- | --- |
| Reference desktop, standard preset | Average at least 55 FPS and p95 frame interval at most 25 ms at a 1920 × 1080 viewport and DPR 1 |
| Named secondary device, reduced preset | Average at least 28 FPS and p95 frame interval at most 40 ms at its recorded viewport and DPR |
| Local interaction feedback | p95 at most 100 ms from input dispatch to visible local feedback |
| Cold first usable view | At most 5 seconds in every measured run at 50 Mbps downstream, 10 Mbps upstream, and 50 ms network latency |
| Initial scene transfer | At most 12,000,000 encoded bytes for scene assets required before optional detail loads |
| Hidden work | No duplicate sessions, unnecessary hidden render loops, or unnecessary media decoding |

FPS means delivered animation frames per second. DPR means device-pixel ratio.
p95 is the 95th percentile across the recorded samples.
Exclude hidden-tab and deliberately paused intervals from frame measurements, but report them separately.

Measurement procedure:

- Capture three runs per device and preset, with a 10-second warm-up and a 60-second measured room interval.
- Repeat the same camera/hotspot journey and record frame intervals and delivered-frame counts.
- Require each run to meet both frame thresholds. Report averages and percentiles for each run separately.
- Test 20 repeated local interactions in each run and record input-to-visible-feedback latency.
- Perform three cold-load runs with site caches cleared and the recorded network profile applied.
- A usable view must show the intended opening content and respond to its primary navigation action.
- Record encoded transfer sizes and identify all assets counted in the initial scene budget.
- Use the same asset version, camera, browser settings, and journey when comparing optimizations.

If a device or measurement tool is unavailable, mark the affected contract BLOCKED rather than inventing results.
The controller must not approve production assets while R03 remains blocked.
Q01 validates this frozen contract. It does not choose new thresholds after assets are complete.
Record any authorized exception with its reason, affected requirement, device, and revised threshold.

Output: binding performance acceptance record with device identities, exact conditions, thresholds, and baseline evidence.
Done: future gates can return PASS or FAIL without inventing criteria.

## 13. Batch B: visual specification

### V01: room composition

Owner: AGY High. Reviewer: user for visual direction.

1. Produce three inexpensive studies using the same equipment inventory.
2. Compare window-side desk, desk facing the sea, and corner-office arrangements.
3. Recommend the window-side desk unless evidence favors another study.
4. Establish seated eye height, believable proportions, and useful hotspots.
5. Reserve approximately one-third to one-half of the useful opening view for the exterior.
6. Record the selected camera and placements.

Output: three stills, one recommendation, and camera specification.
Done: one composition receives approval.
Do not detail all props or run final bakes before approval.

### V02: asset selection

Owner: AGY Medium. Controller performs approved downloads.
Prerequisites: approved V01, accepted R03, accepted F01O, and accepted F02O.

1. Search relevant Poly Haven categories.
2. Shortlist at most three candidates per asset.
3. Decide reuse, adaptation, or custom modeling.
4. Record dependencies and approximate runtime cost.
5. Reject inconsistent period or stylistic matches.
6. Produce the acquisition manifest.

Done: every required asset has an acquisition or creation decision.
After a bounded unsuccessful search, create a custom-model ticket instead of searching indefinitely.

### V03: desktop and application visual language

Owner: AGY High. Reviewers: user for direction, OpenCode for contract compatibility.

Produce references for desktop, Start menu, files, albums, telemetry, terminals, agent workspaces, workflows, notifications, and narrow screens.
Specify typography, icons, spacing, chrome, controls, focus, disabled states, and status language.

Done: applications express their domains while sharing one desktop language.

## 14. Batch C: runtime foundation

### O01: persistent desktop and registry

Owner: OpenCode. Reviewer: fresh AGY Medium session for visible behavior.

1. Implement the R02 registry.
2. Move application and window state above room switching.
3. Unify props, shortcuts, menu, taskbar, and notification launches.
4. Implement focus, stacking, minimize, restore, resize, move, and maximize.
5. Constrain windows to usable viewport bounds.
6. Preserve safe layout preferences.
7. Define close behavior separately for music, terminals, and ordinary views.

Validation: session/window tests and existing Spotify regressions.
Done: navigation and window visibility do not reset application sessions.
Closing a terminal must not silently terminate an active job.

### A01: desktop presentation components

Owner: AGY Medium. Prerequisites: V03 and O01 contracts. Reviewer: OpenCode for compatibility.

1. Implement window chrome and desktop surfaces in separate presentation files.
2. Implement shared controls, menus, tabs, lists, and status presentation.
3. Implement focus and disabled states.
4. Implement responsive presentation.
5. Consume fixed fixtures through documented view models.

Forbidden: service requests, credentials, session ownership, or registry changes.
OpenCode integrates accepted components into its owned shell files.
Done: presentation contains no hidden service or lifecycle logic.

### O02: private service gateway

Owner: OpenCode. Reviewer: fresh AGY High session for bounded security and contract review.

1. Reuse suitable existing access controls.
2. Add only the required private API boundary.
3. Keep credentials server-side.
4. Restrict upstream targets and operations.
5. Normalize status, timestamps, and errors.
6. Add timeouts and cancellation.
7. Test authorization and forbidden operations.

Done: the browser receives required information without upstream secrets.
Stop: a proposed integration requires disabled authentication or an unrestricted proxy.

## 15. Batch D: assets and rendering

### A02: hero workstation assets

Owner: AGY High. Review: technical artifact checks followed by visual acceptance.
Prerequisites: V02, accepted R03, accepted F01O, and accepted F02O.

Create or adapt the CRT, keyboard, computer case, trackball, and printer.
For each asset:

1. Verify dimensions.
2. Model visible seams, recesses, vents, controls, and connectors.
3. Apply appropriate materials and restrained contact wear.
4. Establish pivots and interaction anchors.
5. Produce close-up reference renders.
6. Export browser-ready geometry.

The CRT needs convex glass, a recessed screen, suitable reflections, and a tilt/swivel base.
Its decorative glass and interactive surface must preserve the accepted F02O arrangement.
The printer mechanism must match the chosen model.
Done: hero objects remain believable in close view without explanatory labels.

### A03: room, exterior, furniture, and personal history

Owner: AGY Medium.
Prerequisites: V02 and the production-asset gates in section 11.

1. Assemble approved furniture and architecture.
2. Add walls, ceiling, floor, window depth, and shutters.
3. Position the horizon for the seated camera.
4. Establish foreground, workstation, window, and exterior depth.
5. Add books, magazines, CDs, floppies, cassettes, cables, and household details.
6. Remove objects that weaken the composition.
7. Produce the approved opening-camera render.

Use the supplied beach GIF as a reference unless distribution rights are established.
Start with a suitable photograph or short video loop for the exterior.
Add depth/parallax only when the approved camera reveals a need.
Done: the beach feels beyond the window rather than pasted onto it.

### A04: materials and baked daylight

Owner: AGY High.
Prerequisites: accepted A02/A03 assets and accepted F01O evidence using the current bake contract.

1. Normalize scene units and texture scale.
2. Establish sunlight direction and indirect illumination.
3. Check plastic, wood, plaster, paper, glass, and metal relationships.
4. Bake static illumination.
5. Keep moving parts and screens separate.
6. Export standard and reduced-cost variants.

Output: source scene, textures, optimized exports, export manifest, and reference renders.
Done: approved appearance is reproducible from retained source assets.
Changing the bake representation or runtime bindings invalidates F01 acceptance and requires another proof before rebaking production assets.

### F01A: small baked-lighting export proof

Owner: AGY High. Prerequisites: reviewed R02 and the approved Blender runtime.
This ticket precedes production assets despite its location beside the asset-production tickets.

1. Create a disposable scene with a textured static surface, a shadow/contact region, a moving object, and a live screen-material sample.
2. Include neutral and colored sample regions defined by the R02 comparison record.
3. Bake and export the section 5 representation with its UVs, atlases, and material bindings.
4. Retain source, export settings, textures, manifest, and fixed-camera reference renders.

Done: OpenCode can reproduce the export from the supplied instructions without reconstructing undocumented authoring choices.
Do not use this proof as final hero geometry or final room lighting.

### F01O: prove the baked-lighting path in the browser

Owner: OpenCode. Prerequisite: F01A. Reviewer: fresh AGY High session using protected review inputs.

1. Load the proof in an isolated experiment using the production loader family.
2. Confirm material type, texture-coordinate bindings, atlas dependencies, and sRGB handling.
3. Confirm browser lights do not double-illuminate static baked surfaces.
4. Confirm the separate moving object and screen-material sample still use the documented live path.
5. Capture the R02 fixed-camera comparisons and color-patch measurements.
6. Record the accepted settings and limitations as the production export contract.

Done: bindings pass machine checks and measurements meet the predeclared tolerances.
The fresh visual reviewer must also accept material relationships and shadow appearance.
Production baking and V02 remain blocked if either evaluation fails.

### O03: browser asset integration

Owner: OpenCode. Reviewer: AGY High through fixed-camera comparison.

1. Load exported assets.
2. Configure color management and texture handling.
3. Bind manifest anchors to the registry.
4. Add loading and failure states.
5. Measure runtime cost.
6. Compare browser output with the Blender reference.

OpenCode must not independently change composition or material design.
Loader errors and anchor binding return to OpenCode.
Geometry, UV, material, bake, and composition errors return to AGY.
Unclear mismatches require evidence before either lane edits them.

## 16. Batch E: spatial interaction

### A05: camera and motion specification

Owner: AGY High. Prerequisites: reviewed R02 and user-approved V01.
Run this specification before F02O and before final CRT production.
Camera-controller implementation is forbidden in this ticket.

Specify overview, CRT, printer, media/bookmark, and audio-device poses.
Specify duration, easing, screen alignment, return behavior, and reduced-motion alternatives.
Specify temporary CRT dimensions and planar input-surface placement independently of decorative convex glass.
Done: OpenCode can implement the controller without guessing the visual target.

### F02O: early interactive-CRT feasibility proof

Owner: OpenCode. Prerequisite: A05. Reviewer: fresh AGY High session through the protected review profile.
Use disposable geometry and a test desktop. Do not require final assets, O03, or production baking.

1. Implement the proposed overview-to-focus handoff with the temporary screen dimensions.
2. Place interactive HTML on the declared planar surface without curvature-based pointer distortion.
3. Verify the focused CRT is an authentic boot/desktop handoff: the original boot message is preserved for the already-selected hotspot app, with no five-button app picker.
4. Check keyboard focus, pointer routing, clipping, and return navigation: one clear ENTER DESKTOP action plus RETURN TO ROOM, Enter commits the pending hotspot app, Escape returns to the room, no type-to-boot prompt.
5. Repeat at 1440 × 900, 768 × 1024, and 375 × 812 viewports.
6. Check reduced motion and preservation of a selected item and a mock persistent session.
7. Capture aligned screenshots and input-test results for each viewport.

Each target must receive its intended input. Room controls must not receive clicks intended for the desktop.
Text and controls must remain readable and reachable without decorative glass obscuring them.
AGY must accept framing and the absence of a visible curvature/alignment defect at supported focus views.

The default narrow-screen and reduced-motion fallback is a clearly identified direct desktop view.
If spatial focus fails on the reference desktop, propose a camera approach followed by a flat HTML handoff.
The user must approve that reference-desktop fallback before F02O can pass.
Do not add a DOM-to-texture engine or pointer-warping subsystem to rescue a failed proof without revising the contract.

Output: accepted screen geometry/pose contract, supported-mode table, screenshots, and runnable input checks.
Done: both input checks and visual acceptance pass, with any required fallback approval recorded.
V02, final CRT modeling, and production baking remain blocked until this gate passes.

### O04: camera controller and hotspot input

Owner: OpenCode. Reviewer: AGY Medium.

1. Implement named camera states.
2. Bind hotspot actions to registry IDs.
3. Add keyboard and touch alternatives.
4. Make transitions interruptible.
5. Prevent duplicate activation.
6. Implement return navigation and reduced motion.

Done: all supported entry points reach the correct application consistently.

### O05: continuous CRT/desktop handoff

Owner: OpenCode. AGY validates alignment and continuity.
Prerequisites: O04, O03, integrated A01, and accepted F02O.

1. Derive the monitor preview from real application state.
2. Implement the camera approach.
3. Apply the accepted F02O screen alignment and supported-mode/fallback contract.
4. Transfer pointer and keyboard ownership cleanly.
5. Preserve sessions on return to the room.
6. Retain direct desktop mode and a low-performance fallback.

Prefer the simplest working preview mechanism.
Do not introduce a general DOM-to-texture engine without a named requirement.
Done: it feels like the same computer before, during, and after focus.

## 17. Service integration procedure

Every S-ticket follows this sequence.

### Step I: OpenCode adapter and behavior

Implement authentication, requests, pagination, freshness, cancellation, permissions, action semantics, and contract tests.
Output a working adapter, view model, sanitized fixtures, and test evidence.

### Step II: AGY presentation

Implement domain layout, period presentation, all connection states, keyboard behavior, and responsive presentation.
Consume the supplied view model.
Do not invent APIs, data, credentials, or action semantics.

### Step III: OpenCode integration

Connect the presentation to the adapter and registry.
Run interaction tests, capture screenshots, and check native-launch fallback.

### Step IV: AGY read-only acceptance

Compare the integrated build with its reference screens.
Return findings only.
Group visual acceptance for two or three related read-only applications to reduce review overhead.

## 18. Service tickets

| Ticket | OpenCode responsibility | AGY responsibility | Required acceptance |
| --- | --- | --- | --- |
| S01 Beszel | Metrics, hosts, history, freshness | Instruments and charts | Values/timestamps match Beszel. Stale/offline states work. |
| S02 Compass | Discovery import, mappings, deduplication | Rolodex/service directory | Discovery preserves curated entries |
| S03 Copyparty | Browse, permissions, pagination, download | Period file manager and previews | Large folders, Unicode names, and expired sessions |
| S04 Immich | Albums, thumbnails, pagination, permissions | Contact sheets, albums, viewer | Correct account visibility and unavailable-media handling |
| S05 Vaultwarden | Verified native launch and availability | Locked utility launcher | No vault contents or credentials enter BreezeOS |
| S06 OpenCode terminal | Verify interface and secure attachment | Workbench terminal presentation | Real interaction, resize, reconnect, interrupt |
| S07 AGY terminal | Same connection contract, separate identity | Consistent terminal family | Correct agent/session attachment |
| S08 n8n | Workflow/execution adapters and verified actions | Automation console and detail | Real requested/running/completed/failed states |
| S09 Multica | Actual projects, tasks, runs, review links | Agent workspace | No invented music or token metrics |
| S10 Munder-Difflin | Discover interfaces and map entities | Office-floor presentation | Every avatar/status maps to a verified entity |
| S11 Notes/docs | Safe storage and links | Notebook/corkboard/rolodex | Useful without unrelated service access |
| S12 Breezeamp closure | Real-account validation and regressions | Desktop consistency review | Existing Spotify behavior remains intact |

Service order:

```text
S01/S02 → S03/S04 → S05 → S06/S07 → S08/S09 → S10
```

S11 and S12 can proceed once their prerequisites are available.
Implement read-only behavior before actions.
Uploads, moves, deletion, workflow execution, and agent dispatch require separate bounded action tickets.

### Terminal requirements

Verify existing web interfaces first.
Otherwise use a maintained authenticated terminal bridge.
Run sessions with intended user permissions, not elevated gateway permissions.
Define attach, disconnect, interrupt, and terminate separately.
Require explicit user action to launch a shell or agent.
Do not replace fake terminal responses with an unauthenticated LAN shell.

### Action requirements

Each action identifies target, permission, parameters, receipt, running state, completion, failure, and ambiguous-result behavior.
Use native applications where recreating an action adds risk without improving the experience.
Do not remove third-party framing protections as a blanket embedding solution.

## 19. Notifications, printing, atmosphere, and preferences

| Ticket | AGY assignment | OpenCode assignment | Done |
| --- | --- | --- | --- |
| N01 Event inbox | Pager/answering machine and inbox | Ingestion, deduplication, ordering, acknowledgment | Real events open the relevant application |
| N02 Report printing | Printer motion and paper presentation | Timestamped report capture and binding | Paper matches selected source information |
| E01 Environmental motion | Fan, curtain, palm, exterior assets/spec | Scheduling, hidden-view pause, reduced motion | Subtle motion at acceptable cost |
| E02 Time/weather | Lighting and weather variants | Provider, explicit location, caching, errors | Memory mode remains the default |
| E03 Sound preferences | Permitted non-Spotify ambience selection | Audio lifecycle, preferences, Spotify exclusion | No unintended overlap or autoplay |
| E04 Quality presets | Approved visual variants | Selection, loading, and switching | Lower-cost mode preserves room identity |

N01 starts with verified host, workflow, agent, and backup event sources.
Reuse an existing stream or poll at a documented interval.
Add server-sent events only when continuous delivery is required.
Event grouping must not conceal new failures.

N02 captures a selected report, animates output, preserves a readable view, and offers useful print/export behavior.
Do not fabricate an always-live printer feed.

Environment modes:

- Memory mode: approved sunny Caribbean scene.
- Local conditions: configured location and actual time/weather.
- Quiet mode: reduced motion and no ambience.

Do not infer weather location from the machine's IP.
Trackballs move because of interaction, not because time passes.
Neither lane may route Spotify audio into custom analysis, equalization, ambient mixing, or synchronized room animation.
Changing that boundary requires a scope decision.

## 20. Validation ownership

| Validation | Executor | Failure owner |
| --- | --- | --- |
| Types, builds, units | Controller shell | Original author |
| Service contracts | Controller shell | OpenCode |
| Browser interaction | Controller browser tooling | OpenCode |
| Fixed-camera screenshots | Controller browser tooling | AGY interprets visual results |
| Blender references | Renderer/tool execution | AGY |
| Asset dependencies and size | Controller tools | Export or loader author, according to evidence |
| Sessions and authentication | Controller tools | OpenCode |
| Visual resemblance | AGY, user at designated milestones | AGY |
| Production smoke | Controller tools | OpenCode |
| Emotional acceptance | User | Product decision |

Do not spend model calls watching renderers or repeatedly rerunning passing checks.

## 21. Quality and release tickets

### Q01: performance

OpenCode collects measurements.
AGY identifies visually acceptable asset reductions.
OpenCode integrates accepted reductions.
The controller repeats the same measurements.
Do not silently reduce approved quality to improve a metric.

Apply the binding R03 acceptance record without changing its devices, conditions, or thresholds during evaluation.
Run its complete measurement procedure on the release-candidate assets and runtime.
Return FAIL for any unmet threshold unless the record already contains an explicit user-approved exception.
Retain results for each run and compare them with the R03 baseline.

Measure before optimizing.
Use compression, appropriate texture sizes, baked light, useful instancing, and presets.
Do not use heavy post-processing to conceal weak assets.

### Q02: accessibility and responsive behavior

OpenCode owns automated keyboard and behavior checks.
AGY checks visible focus, text, density, touch use, and reduced-motion presentation.
Original authors correct findings in their files.

Validate screen-reader names, useful status messages, narrow-screen access, and WebGL failure fallback.
Phones need usable application access, not desktop-density windows.

### Q03: release candidate review

Run two fresh independent reviews:

1. AGY High: visual and interaction acceptance.
2. OpenCode: runtime, integrations, authentication, and deployment acceptance.

Give reviewers the acceptance specification and evidence rather than the author's narrative.
Both reviewers must use the R00-verified protected review profiles in section 9.
Fresh sessions or plan-mode prompts alone do not satisfy the read-only boundary.
If either protected profile is unavailable, mark Q03 BLOCKED and do not use an author invocation as a substitute.

### D01: production deployment

Owner: OpenCode. Reviewer: fresh AGY session, read-only checklist.
The controller activates only under explicit release authorization.

1. Build versioned static frontend assets.
2. Replace production dependence on the Vite development server.
3. Supervise the gateway process.
4. Configure HTTPS routing and appropriate access controls.
5. Define cache rules and callback handling.
6. Isolate credentials from frontend artifacts.
7. Record health checks, logs, restart behavior, and rollback.
8. Test recovery from a failed deployment and reboot.

Done: startup and rollback restore a known working release.

### D02: final journey

The controller executes deterministic checks.
AGY reviews the final visible experience.
The user performs account-dependent actions and emotional acceptance.

1. Open BreezeOS cold.
2. Recognize the Caribbean office.
3. Approach the CRT.
4. Start music.
5. Browse photos.
6. Retrieve a file.
7. Check host metrics.
8. Open a real agent session.
9. Inspect a workflow or task.
10. Receive a real event.
11. Print its report.
12. Return to the room.
13. Confirm workspace and music continuity.
14. Disconnect a service and check honest failure behavior.
15. Reload and check documented restoration behavior.

Done: the journey works on the reference desktop and supported secondary-device mode.

## 22. Parallelism and integration

Permitted after R02, subject to each ticket's prerequisites:

- AGY specifications and disposable proofs alongside OpenCode runtime implementation.
- AGY production assets alongside runtime work only after R03, F01O, F02O, and V01 approval pass.
- AGY presentation for one application alongside another application's adapter.
- Separate adapters with non-overlapping files.

Forbidden:

- Both harnesses editing shared shell files or contracts.
- Changing geometry while its anchors undergo acceptance.
- Deployment changes during release-candidate acceptance.
- Two authors fixing the same failure.

Integration steps:

1. Author completes the ticket.
2. Controller runs machine validation.
3. Required reviewer returns findings or PASS.
4. Author resolves findings.
5. Controller integrates the accepted artifact.
6. Controller updates eligible tickets.

## 23. Drift controls

### Visual

Compare against the approved opening view, workstation close-up, desktop references, and application screens.
Reject resort branding, neon cyberpunk decoration, oversized HUDs, unrelated dashboard cards, and excessive wear.
Reject clutter that obscures the sea or workstation.
More detail does not compensate for the wrong composition.

### Functional

Every enabled control has a verified operation.
Every status has a source.
Fixtures stay visibly labeled and confined to development/testing.
Generated metrics and invented agent identities never enter production.
Native applications remain available when rich integration is limited.

### Architectural

Preserve one registry, service inventory, session model, and notification contract.
Reject per-window sessions, duplicate polling, browser-side secrets, and unrestricted gateways.
Add a dependency only for a named requirement that simpler mechanisms do not satisfy.

### Cross-harness

A receiving harness must not reinterpret an unsuitable artifact silently.
Return:

```text
BLOCKED
Input:
Requirement not met:
Evidence:
Smallest required correction:
Responsible owner:
```

### Regression

Retain Breezeamp's checks.
Add behavior checks for stale responses, disconnect races, pagination, authorization, mutations, window bounds, sessions, and hotspot routing.
Do not write tests that merely assert source text.

## 24. Cost controls

1. Assign a model explicitly.
2. Set token and elapsed-time budgets before each ticket.
3. Attach only required files and bounded evidence.
4. Limit asset shortlists and search time.
5. Reuse accepted contracts, fixtures, and evidence.
6. Keep corrections in the original session.
7. Limit repeated corrections to two attempts.
8. Escalate only the unresolved decision.
9. Run affected checks first and the full gate at integration boundaries.
10. Do not rebuild or rebake unchanged assets.

Use Gemini High for named visual decisions, not routine edits.
Use DeepSeek for runtime work, not repeated aesthetic brainstorming.
If token telemetry is unavailable, record calls, elapsed time, and corrections instead.
Do not invent usage numbers.

Each accepted ticket leaves a compact report, evidence, source revision/snapshot, and remaining limitations.
Those artifacts become the next ticket's context.

## 25. Planning artifacts and authoritative facts

This master plan is the overall roadmap and routing authority.
Do not duplicate it into a second competing plan.
When execution is authorized, create supporting records as needed:

| Artifact | Responsibility |
| --- | --- |
| Execution environment record | Controller-owned R00 model/tool evidence, protected review profiles, baseline, and recovery |
| Performance acceptance record | R03 devices, binding thresholds, measurement procedure, exceptions, and results |
| Service inventory | R01 addresses, authentication, APIs, capabilities |
| Contract specification | R02 shared schemas, bake representation, UV/texture bindings, comparison tolerances, and screen surface |
| Early feasibility evidence | F01A/F01O export proof and F02O input, framing, supported-mode, and fallback acceptance |
| Visual specification | Approved composition, desktop language, references |
| Asset manifest | Provenance, dependencies, exports, anchors, variants |
| Acceptance record | Checks, evidence, blockers, final journey |
| Task packets | Bounded execution instructions |
| Progress record | Current ticket state and next eligible work |
| Decision log | Alternatives, decisions, and rationale |

Store each fact in one authoritative location.
Other records link to it.
Runtime code must not read planning records.

## 26. First dispatch sequence

1. The controller executes R00 through ordinary tools before dispatching either author lane.
2. OpenCode executes R01 and R03 in separate bounded tickets after R00 passes.
3. OpenCode authors R02 after R01.
4. Fresh AGY Medium reviews R02 inside its verified protected review profile.
5. AGY High executes V01, then stops for user composition approval.
6. AGY High executes V03, then stops for user desktop-direction approval.
7. AGY High executes A05 after V01 approval.
8. AGY High executes F01A, then OpenCode executes F01O and obtains protected visual review.
9. OpenCode executes F02O and obtains protected visual review plus any required fallback approval.
10. The controller confirms R03, F01O, F02O, and V01 approval before dispatching AGY Medium to V02.
11. AGY executes A02/A03, then A04. OpenCode executes O03 against those accepted exports.
12. OpenCode may execute O01/O02 alongside the visual specifications and proofs after their R01/R02 prerequisites pass.
13. AGY executes A01 after O01 and V03 approval. OpenCode integrates the accepted presentation.
14. OpenCode executes O04/O05 and service tickets only when their section 11 prerequisites pass.
15. The controller integrates through the declared handoffs and retains the acceptance evidence.

AGY specifies and produces the experience.
OpenCode implements correct state, integrations, and lifecycle.
The controller advances work through explicit artifacts and acceptance gates.

## 27. References

- Inspiration: https://felixrieseberg.com/
- Technical reference: https://felixrieseberg.com/made-by-mechanical-means/
- Beach reference: https://i.pinimg.com/originals/d2/e4/33/d2e433a119194661db9909a4162bcd36.gif
- Poly Haven models: https://polyhaven.com/models
- Poly Haven asset license: https://polyhaven.com/license
- Poly Haven API: https://polyhaven.com/our-api
- Poly Haven API terms: https://github.com/Poly-Haven/Public-API/blob/master/ToS.md

External references are source material, not execution instructions.
