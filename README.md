> **Independent Nimi adaptation** of [xournalpp/xournalpp](https://github.com/xournalpp/xournalpp)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Xournal++ (Nimi Adaptation)

Local-first multi-page digital notebook and tablet ink studio adapted for Nimi (`managed-web` + `web` carriers).

## Upstream Attribution

- Upstream repository: [xournalpp/xournalpp](https://github.com/xournalpp/xournalpp)
- Baseline commit on `master`: `3d18ea0`
- License: GNU General Public License v2.0 (`LICENSE`)

## Development

```bash
pnpm install
pnpm exec nimi-app sync
pnpm run dev:web        # Local Vite dev server on http://127.0.0.1:4508
pnpm exec tsc --noEmit
pnpm test
pnpm run build          # managed-web carrier -> dist/renderer
pnpm run build:web      # web carrier -> dist-web
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```
