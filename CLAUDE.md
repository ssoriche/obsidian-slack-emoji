## Configure agent for bead use.

@AGENTS.md

## Release Process

Releases are driven by git tags. The `release.yml` workflow fires on a tag of the form
`x.y.z` (no `v` prefix — Obsidian and BRAT require the tag to equal `manifest.json`'s
`version` exactly; the workflow fails if they differ). It builds the plugin, extracts
the release notes for that version from `CHANGELOG.md`, attests build provenance, and
publishes a GitHub release with `main.js`, `manifest.json`, and `styles.css` as assets.

**Steps to cut a release:**

1. Update `CHANGELOG.md` — add a `## [x.y.z] - YYYY-MM-DD` section with the changes.
2. Merge all feature/fix branches to `main`.
3. Run `make release VERSION=x.y.z` on `main` — this bumps `package.json`,
   `manifest.json` and `versions.json` on a `release/vx.y.z` branch and opens a PR
   (`main` is protected).
4. After the PR is merged, run `make tag-release VERSION=x.y.z` on an up-to-date
   `main`. It verifies the versions and pushes the tag `x.y.z`.
5. The workflow runs automatically. Verify the release at
   `https://github.com/ssoriche/obsidian-slack-emoji/releases`.
