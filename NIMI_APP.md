# Xournal++

Take handwritten digital notes, sketch technical diagrams, typeset embedded LaTeX equations, and annotate multi-page notebooks with pressure-sensitive ink—local-first and ready immediately with no account required.

## What you can do today

- **Write and sketch on multi-page digital paper**: Start immediately with three pre-loaded illustrated notebooks (*Linear Algebra Lecture 07*, *Circuit Lab Sketchbook*, and *Product Architecture Whiteboard*) or create your own. Draw smooth variable-width strokes with PointerEvent pressure modulation using the **Pen**, translucent multiply **Highlighter**, and **Stroke Eraser**.
- **Insert crisp geometric diagrams and LaTeX equations**: Draw **Straight Lines**, **Rectangles**, **Circles**, **Arrows**, and **Coordinate Axes**, place editable **Text Boxes**, and embed live-rendered **LaTeX Equation Blocks** (`$...$`) directly on any page.
- **Customize paper, layers, pages, and zoom**: Switch each page independently between **Ruled College**, **5mm Graph**, **Dot Grid**, **Plain Ivory**, **Isometric**, and **Music Staff** backgrounds; add, duplicate, reorder, or delete pages from the thumbnail rail; organize ink on toggleable page layers; step through **Undo/Redo** history; and zoom smoothly from `50%` to `200%`.
- **Link Lecture Audio Bookmark Notes to page strokes**: Record timestamped lecture markers (`MM:SS`) with notes linked to recent ink strokes, and select any bookmark to highlight its associated strokes on the canvas.
- **Export and import offline notebooks**: Export the active page to clean **SVG**, **PNG**, or **Print-to-PDF**, and back up or restore complete multi-page notebooks as **Xournal++ JSON (`.xopp.json`)** files.
- **Generate structured study pages on demand (`lecture_assistant`)**: Open the **AI Assistant** drawer from the toolbar to turn a lecture topic or rough class notes into a structured study page with rendered LaTeX equations, diagram shapes, summaries, and review questions, then append it to your active notebook in one click.
- **Share notebooks with authorized local Nimi apps (`io.github.nimiplatform.xournalpp.notebooks.v1`)**: When granted in Nimi Home Integrations, connected local Nimi apps can list your notebooks (`notebooks.list`) and export clean Markdown summaries with LaTeX equations and audio bookmarks (`notebooks.export_markdown`).

## Setup and sign-in

- No sign-in or Nimi PC connection is required to draw, erase, switch paper templates, edit LaTeX equations, manage pages and layers, create lecture audio bookmarks, or export SVG, PNG, PDF, and `.xopp.json` files.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Lecture & LaTeX Assistant** (`lecture_assistant` text slot). Model selection is managed in Nimi Center, and cross-app integration permissions are managed under Nimi Home Integrations.

## Data and storage

- All notebooks, pages, ink strokes, shapes, text boxes, LaTeX equations, layers, and lecture audio bookmarks are saved locally in your browser's `localStorage` and remain private on your device.
- This app does not send telemetry, usage analytics, or notebook contents to external publisher servers.
- When you ask the **AI Lecture & LaTeX Assistant** to draft a study page, only your entered prompt and the active notebook title/context are sent to your configured Nimi Runtime model.

## Limits and help

- This local-first web adaptation uses Xournal++ JSON (`.xopp.json`) for portable multi-page notebooks along with SVG, PNG, and browser Print-to-PDF export; native GTK/Poppler binary `.xopp` gzip XML archives and raw system audio file recording are not bundled in the web carrier.
- Study pages, equations, and review questions drafted by the AI assistant come from your selected Nimi model—review mathematical derivations and notation carefully before using them in exams or publications.
- Adapted under the GNU General Public License v2.0 (GPL-2.0) from [Xournal++](https://github.com/xournalpp/xournalpp) by the Xournal++ contributors. Report Nimi adaptation issues at [nimiplatform/xournalpp](https://github.com/nimiplatform/xournalpp/issues).
