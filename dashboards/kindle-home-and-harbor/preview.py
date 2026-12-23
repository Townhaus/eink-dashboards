"""Serve the local Home & Harbor source as a landscape browser preview."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import lru_cache
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import time
import tomllib
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


HERE = Path(__file__).resolve().parent
REFRESH_SECONDS = 15 * 60
FILES = {"layout.html", "styles.css", "dashboard.js", "tesserae.json"}


def sample_data():
    def entity(id, state, **attributes):
        return {"entity_id": id, "state": state, "attributes": attributes}

    vessels = [
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]},
         "properties": {"name": name, "sog": speed, "cog": course, "source": "station",
                        "seen": datetime.now(timezone.utc).isoformat()}}
        for name, lon, lat, speed, course in [
            ("Sample tug", -122.435, 47.673, 6, 145),
            ("Sample ferry", -122.408, 47.667, 4, 90),
            ("Sample moored vessel", -122.392, 47.663, 0, 0),
        ]
    ]
    return {
        "house": {"entities": [
            entity("weather.kbfi", "cloudy", temperature=51, temperature_unit="°F"),
            entity("climate.main_thermostat", "heat", current_temperature=69, temperature=70, hvac_action="idle"),
            entity("alarm_control_panel.interior", "disarmed"),
            entity("alarm_control_panel.perimeter", "disarmed"),
            entity("alarm_control_panel.garage", "armed_home"),
            entity("cover.garage_door", "closed"),
        ]},
        "lights": {"entities": [entity("light.house_lights", "on", entity_id=["light.lounge_desk"]),
                                 entity("light.lounge_desk", "on")]},
        "media": {"entities": [entity("media_player.lounge_audio", "playing", media_title="After Hours")]},
        "health": {"entity": {"state": "off"}},
        "vessels": {"data": {"features": vessels}},
    }


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def live_connection():
    url = os.environ.get("TESSERAE_URL")
    if not url:
        config = HERE.parent.parent / ".codex" / "config.toml"
        if config.is_file():
            with config.open("rb") as handle:
                url = tomllib.load(handle)["mcp_servers"]["tesserae"]["env"]["TESSERAE_URL"]
    url = url or "http://127.0.0.1:8765"
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.query or parts.fragment:
        raise ValueError("TESSERAE_URL must be a Tesserae HTTP(S) base URL.")
    token = os.environ.get("TESSERAE_MCP_TOKEN")
    token_file = Path.home() / ".config" / "tesserae" / "xteink-x4-pro-usbc.mcp-token"
    if not token and token_file.is_file():
        token = token_file.read_text().strip()
    return url.rstrip("/"), token


@lru_cache(maxsize=1)
def live_snapshot(url, token, encoded_sources, refresh_slot):
    def fetch(source):
        key = source["key"]
        if not re.fullmatch(r"[a-z0-9_]+", key):
            return source["name"], {}
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        request = Request(
            f"{url}/api/mcp/widgets/{key}/data",
            data=json.dumps({"options": source.get("options", {})}).encode(),
            headers=headers,
        )
        try:
            with build_opener(NoRedirect).open(request, timeout=12) as response:
                result = json.load(response)
        except (URLError, TimeoutError, ValueError):
            return source["name"], {}
        return source["name"], result.get("data") if result.get("data_source") == "live" else {}

    with ThreadPoolExecutor(max_workers=4) as workers:
        return dict(workers.map(fetch, json.loads(encoded_sources)))


def source_version(directory, live):
    edited = max((directory / file).stat().st_mtime_ns for file in FILES)
    return f"{edited}-{int(time.time()) // REFRESH_SECONDS if live else 0}"


def preview_selections(manifest, query, layout_default=None):
    for field in manifest.get("inputs", []):
        choices = field.get("choices", [])
        if field["type"] != "select" or not choices:
            continue
        default = manifest["element"].get("options", {}).get(field["name"], field.get("default", ""))
        if field["name"] == "layout" and layout_default:
            default = layout_default
        requested = query.get(field["name"], [default])[0]
        selected = requested if any(choice["value"] == requested for choice in choices) else default
        yield field, selected


PAGE = """<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Home &amp; Harbor · Local preview</title>
<style>
body {margin:0;background:#e6e5e0;text-align:center;font:15px system-ui,sans-serif}
header {padding:14px;color:#222}
select {font:inherit;margin-left:6px}
#stage {margin:auto;overflow:hidden;background:#fff}
iframe {display:block;width:2480px;height:1860px;border:0;transform-origin:top left}
</style>
<header>__TITLE__ · __MODE__ __CONTROLS__</header>
<div id="stage"><iframe title="Kindle Scribe landscape preview"></iframe></div>
<script>
const frame = document.querySelector('iframe');
const stage = document.getElementById('stage');
const selectors = document.querySelectorAll('header select');
function fit() {
  const scale = Math.min(1, (innerWidth - 24) / 2480, (innerHeight - 60) / 1860);
  stage.style.width = 2480 * scale + 'px';
  stage.style.height = 1860 * scale + 'px';
  frame.style.transform = 'scale(' + scale + ')';
}
let version;
function reloadFrame() {
  const params = new URLSearchParams({v: version});
  for (const select of selectors) params.set(select.name, select.value);
  frame.src = '/frame?' + params;
}
async function refresh() {
  const next = await (await fetch('/version', {cache: 'no-store'})).text();
  if (next !== version) {
    version = next;
    reloadFrame();
  }
}
addEventListener('resize', fit);
for (const select of selectors) select.addEventListener('change', reloadFrame);
fit();
refresh();
setInterval(refresh, 1500);
</script>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Read configured sources through Tesserae")
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--dashboard", default=HERE.name, help="Dashboard folder under dashboards/")
    parser.add_argument("--layout", choices=("home", "field-notes"), help="Initial layout preset")
    args = parser.parse_args()
    dashboard = args.dashboard
    layout_default = args.layout
    if dashboard == HERE.name + "-field-notes":
        dashboard = HERE.name
        layout_default = layout_default or "field-notes"
    directory = (HERE.parent / dashboard).resolve()
    if directory.parent != HERE.parent or not all((directory / file).is_file() for file in FILES):
        parser.error("Select a dashboard folder with the required source files.")
    connection = live_connection() if args.live else None

    class Preview(BaseHTTPRequestHandler):
        def do_GET(self):
            host = self.headers.get("Host")
            if host != f"127.0.0.1:{self.server.server_port}":
                self.send_error(400)
                return
            url = urlsplit(self.path)
            path = url.path
            mime = "text/html"
            if path == "/":
                manifest = json.loads((directory / "tesserae.json").read_text())
                mode = "Live Tesserae data" if connection else "Sample data"
                controls = []
                for field, selected in preview_selections(manifest, parse_qs(url.query), layout_default):
                    options = "".join(
                        f'<option value="{escape(item["value"])}"'
                        + (" selected" if item["value"] == selected else "")
                        + f'>{escape(item["label"])}</option>'
                        for item in field["choices"]
                    )
                    controls.append(
                        f'<label> · {escape(field["label"])}'
                        f'<select name="{escape(field["name"])}">{options}</select></label>'
                    )
                body = PAGE.replace("__MODE__", mode).replace("__TITLE__", escape(manifest["name"]))
                body = body.replace("__CONTROLS__", " ".join(controls))
            elif path == "/version":
                body, mime = source_version(directory, args.live), "text/plain"
            elif path == "/frame":
                manifest = json.loads((directory / "tesserae.json").read_text())
                element = manifest["element"]
                sources = json.dumps(element["sources"])
                data = live_snapshot(*connection, sources, int(time.time()) // REFRESH_SECONDS) if connection else sample_data()
                options = dict(element.get("options", {}))
                options.update({field["name"]: selected for field, selected in preview_selections(manifest, parse_qs(url.query), layout_default)})
                payload = json.dumps({"data": data, "options": options}).replace("<", "\\u003c")
                fonts_url = manifest.get("preview", {}).get("fonts_url", "")
                fonts = ""
                if urlsplit(fonts_url).scheme == "https" and urlsplit(fonts_url).netloc == "fonts.googleapis.com":
                    fonts = f'<link rel="stylesheet" referrerpolicy="no-referrer" href="{escape(fonts_url)}">'
                body = (
                    '<!doctype html><html lang="en"><meta charset="utf-8">'
                    '<title>Home &amp; Harbor</title><link rel="stylesheet" href="/styles.css">'
                    '<style>.landscape{transform:none!important}</style>'
                    + fonts
                    + (directory / "layout.html").read_text()
                    + f'<script>window.ctx={payload}</script><script src="/dashboard.js"></script>'
                )
            elif path in ("/styles.css", "/dashboard.js"):
                body = (directory / path[1:]).read_text()
                mime = "text/css" if path.endswith(".css") else "text/javascript"
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", f"{mime}; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.end_headers()
            self.wfile.write(body.encode())

        def log_message(self, format, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", args.port), Preview) as server:
        print(f"Preview at http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
