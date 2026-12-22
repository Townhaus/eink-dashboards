# Home & Harbor

The Kindle Scribe dashboard exported from Tesserae. The device uses a 1860 × 2480 portrait buffer. The layout rotates the 2480 × 1860 design for landscape display in KOReader.

- `layout.html` holds the markup for the Tesserae code element.
- `styles.css` holds the page layout and typography.
- `dashboard.js` renders the Home Assistant data, Ballard chart, and live AIS markers.
- `tesserae.json` records the canvas dimensions, the code element's bounds, and its data sources.

The HTML and JavaScript run in a Tesserae code element. Tesserae supplies the `ctx.data` object at render time. To apply repository changes to the live dashboard, update the matching HTML, CSS, JavaScript, and sources in the `Home & Harbor · Kindle Scribe` canvas, render a preview, then send it to the display. The current Tesserae page ID is `4398e6d7a766`.

The Home Assistant sources use entity names from this installation. Connection details stay in Tesserae's server settings. The ship layer uses the anonymous Open Waters AIS snapshot endpoint. Chart data comes from the City of Seattle's shoreline, street network, and bathymetry datasets. The map footer credits the AIS sources used in each render.

## Local preview

[Saved preview image](preview.png)

From the repository root, run `python3 dashboards/kindle-home-and-harbor/preview.py --live` and open <http://127.0.0.1:8766>. The page reloads when you save an edit to the dashboard files. Live data comes from Tesserae and is cached in memory for the current 15-minute interval.

Omit `--live` to use sample data offline. Live mode uses this workspace's Tesserae configuration and token file, or the `TESSERAE_URL` and `TESSERAE_MCP_TOKEN` environment variables. The preview server listens only on loopback and reads dashboard data without publishing a frame.
