# Home & Harbor

One Kindle Scribe dashboard with two layouts. **Home & Harbor** has a wider home column with weather details and Now Playing. **Field Notes** gives more space to the Ballard chart and stacks the home readings in one column.

| Setting | Layout default |
| --- | --- |
| Layout | Home & Harbor |
| Typeface | IBM Plex Mono and Georgia for Home & Harbor, Courier Prime for Field Notes |
| Map View | Wide chart for Home & Harbor, Locks close-up for Field Notes |

Either layout can use any typeface or map view. Home & Harbor shows underway vessels and other recent reports. Field Notes shows recent vessels traveling at least 1 knot whose reported status is neither anchored, moored, nor aground.

Diagonal hatching marks parkland in both map views. The [Seattle Parks Boundary (outline) layer](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/ArcGIS/rest/services/Park_Boundaries/FeatureServer/1) is bundled as static geometry. The polygons are generalized, clipped to the wide chart's bounds, and merged before encoding. The chart shoreline masks parts of park parcels that extend into the water.

## Local preview

From the repository root, run:

```sh
python3 dashboards/kindle-home-and-harbor/preview.py
```

Open <http://127.0.0.1:8766> and use **Layout**, **Typeface**, and **Map View** to compare presets. Add `--layout field-notes` to start with Field Notes, or `--live` to use Tesserae data. The preview reloads when the shared source changes. Live mode uses the workspace's Tesserae configuration and token file, or the `TESSERAE_URL` and `TESSERAE_MCP_TOKEN` environment variables. It caches data for the current 15-minute interval and serves the preview on loopback.

[Saved preview of the original Home & Harbor layout](preview.png)

## Tesserae

- `layout.html` and `styles.css` define both layouts. The Kindle uses a 1860 × 2480 portrait buffer, and the CSS rotates the 2480 × 1860 design for landscape display in KOReader.
- `dashboard.js` renders the home sections and the shared map. `drawSurvey` provides the map projection and chart drawing, and `drawVessels` draws the AIS overlay.
- `tesserae.json` records the code element's bounds, sources, defaults, and Configure inputs.

Both existing canvases use the shared source. Open **Configure** on either page to change its layout, typeface, or map view.

| Canvas | Page ID | Code element ID | Default layout |
| --- | --- | --- | --- |
| Home & Harbor · Kindle Scribe | `4398e6d7a766` | `de7752a6` | `home` |
| Home & Harbor · Field Notes | `ff913e127fae` | `c1e10e72` | `field-notes` |

When publishing a source change, update the HTML, CSS, JS, sources, and Configure inputs on both canvases. Point each input at the code element ID for its canvas and keep that canvas's settings in its element options. Tesserae supplies the source data as `ctx.data` and the selected settings as `ctx.options`.

The Home Assistant sources use entity names from this installation. Connection details live in Tesserae's server settings. The chart uses [City of Seattle open data](https://data.seattle.gov/). Vessel data comes from [Open Waters AIS](https://openwaters.io/ais/) under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and from AISHub contributors under the [AISHub terms](https://www.aishub.net/terms). Include the applicable credits with any shared screenshot or public display.
