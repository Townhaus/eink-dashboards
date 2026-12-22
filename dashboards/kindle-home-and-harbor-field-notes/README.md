# Home & Harbor · Field Notes

This Kindle Scribe dashboard is a fork of Home & Harbor. It gives more space to the live Ballard AIS chart and uses a single column for the date, temperatures, lights, and security.

From the repository root, run:

```sh
python3 dashboards/kindle-home-and-harbor/preview.py --dashboard kindle-home-and-harbor-field-notes --port 8767 --live
```

Open <http://127.0.0.1:8767> and use the **Typeface** menu to compare fonts. Omit `--live` for sample data. Edits to the local source reload automatically.

Use **Map View** in Tesserae Configure or the local preview to switch between **Locks close-up** (default) and **Wide chart** (the original extent). Both views show only recent AIS reports with a speed of at least 1 knot and a status other than anchored, moored, or aground.

The Tesserae fork is **Home & Harbor · Field Notes**, page `ff913e127fae`. Its dashboard settings have a **Typeface** menu backed by the code element's `font_family` option. Courier Prime is the default. Cousine, Special Elite, Cutive Mono, IBM Plex Mono, Goudy Bookletter 1911, and IM Fell Great Primer are also available. Set the local default in `tesserae.json`.

The chart uses [City of Seattle open data](https://data.seattle.gov/). The vessel layer uses the [Open Waters AIS volunteer database](https://openwaters.io/ais/) under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and data from [AISHub contributors](https://www.aishub.net/) under the [AISHub terms](https://www.aishub.net/terms). Include the applicable credits with any shared screenshot or public display. This chart is for home display and is not for navigation.
