// Honest studio content contract (D14, S08, S09). Pure data, no React, so it
// runs under node --test.
//
// The studio is a labeled fixture. n8n workflow execution has no verified
// capability (only the /healthz read is recorded, S08), and Multica has no
// runtime registry entry until S09 acceptance passes. This module is the only
// content source the view renders: two unresolved read-only lanes. No stem,
// music, or token metric exists here, and a fabricated mixer cannot appear in
// the view without failing the studio honesty tests.

export type StudioPanel = {
  key: 'multica' | 'n8n';
  title: string;
  subtitle: string;
  // A capability becomes true only when its S-ticket evidence is accepted and
  // the registry entry records it. Until then the view renders unresolved.
  capabilityVerified: boolean;
};

export function studioPanels(): StudioPanel[] {
  return [
    {
      key: 'multica',
      title: 'Multica — Agent Workspace',
      subtitle: 'Read-only lane · product API unverified · registry entry excluded until S09 acceptance',
      capabilityVerified: false,
    },
    {
      key: 'n8n',
      title: 'n8n Producer Automation',
      subtitle: 'Health endpoint verified · workflow list and execution APIs unresolved',
      capabilityVerified: false,
    },
  ];
}