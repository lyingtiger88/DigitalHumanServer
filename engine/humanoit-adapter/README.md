# Humanoit adapter

This directory is the boundary between the DigitalHumanServer job system and the upstream Humanoit editor/Companion.

## Current status

Not implemented. The API accepts and persists requests, but the worker marks them `blocked` with `HUMANOIT_ADAPTER_NOT_READY`. This is deliberate: the current upstream workflow is browser-mediated and Companion-backed; there is no verified public headless generation API.

## Required adapter contract

Implement only after the Linux feasibility gate passes:

- `probe()`: report editor, browser, Companion and native capabilities.
- `createWorkspace(job)`: create an isolated workspace with bounded disk use.
- `openProject(workspace, project)`: open a project through a supported editor control path.
- `applyCharacterSpec(project, spec)`: apply validated, typed controls; never execute arbitrary code from requests.
- `saveProject(project)`: persist an editable project and its provenance.
- `collectArtifacts(project)`: return artifact manifest, checksums and sizes.
- `disposeWorkspace(workspace)`: stop browser/Companion child processes and release resources.

The adapter must not silently download or use upstream character models, data or artwork. The production base character and its supporting assets must be project-owned.
