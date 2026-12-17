import React from 'react';
import { appById } from '../../runtime/registry';

// O01 + V03: visible, labeled fixture guardrail for every non-Spotify service
// screen (Contract rule: a fixture carries a visible label). D14: quiet,
// localized compact badge instead of the full-width striped banner.
export function FixtureBadge({ appId }: { appId: string }) {
  const app = appById(appId);
  if (!app || app.integrationSource !== 'fixture') return null;
  return (
    <div role="note" className="breeze-fixture-note">
      <span className="breeze-fixture-pill">[DEMO FIXTURE]</span>
      <span className="breeze-fixture-copy">{app.name} — local simulation, not a live service.</span>
      {app.nativeUrl && (
        <a
          href={app.nativeUrl}
          target="_blank"
          rel="noreferrer"
          className="breeze-fixture-link"
        >
          Open original ↗
        </a>
      )}
    </div>
  );
}