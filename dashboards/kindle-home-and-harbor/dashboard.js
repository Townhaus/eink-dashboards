const options = ctx.options ?? {};
const fieldNotes = options.layout === 'field-notes';
const defaultFont = fieldNotes ? 'courier-prime' : 'ibm-plex-mono';
const typefaces = ['courier-prime', 'cousine', 'special-elite', 'cutive-mono',
  'ibm-plex-mono', 'goudy-bookletter-1911', 'im-fell-great-primer'];
const fontChoice = typefaces.includes(options.font_family) ? options.font_family : defaultFont;
const closeUp = options.map_view === 'locks' || (options.map_view !== 'wide' && fieldNotes);
const usePresetType = !fieldNotes && fontChoice === defaultFont;
document.documentElement.dataset.layout = fieldNotes ? 'field-notes' : 'home';
document.documentElement.dataset.dashboardFont = fontChoice;
const dashboardFont = getComputedStyle(document.documentElement).getPropertyValue('--dashboard-font').trim();
const chartFont = (size, style = '', presetFamily) => {
  const family = usePresetType && presetFamily ? presetFamily : dashboardFont;
  return [style, size + 'px', family].filter(Boolean).join(' ');
};

const byId = source => Object.fromEntries((source?.entities || []).map(entity => [entity.entity_id, entity]));
const house = byId(ctx.data.house);
const lights = byId(ctx.data.lights);
const extras = Object.fromEntries((ctx.data.details?.items || []).map(item => [item.name, item]));
const text = (id, value) => { document.getElementById(id).textContent = value; };
const title = value => String(value ?? '').trim().replaceAll('_', ' ').replace(/^./, character => character.toUpperCase());
const unknown = ['unknown', 'unavailable', ''];
const state = entity => !entity || unknown.includes(entity.state) ? 'Unavailable' : title(entity.state);
function temperature(value, unit = '°F') {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) + unit : '—';
}
function node(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}
function card(parent, label, value, description = null) {
  const tile = node('article', 'tile', '');
  const labelNode = node('span', 'label', label);
  const valueNode = typeof value === 'string' ? node('strong', 'value', value) : value;
  if (value === 'Unavailable') valueNode.dataset.unavailable = '';
  if (description === null) {
    tile.append(labelNode, valueNode);
  } else {
    const line = node('div', 'tile-line', '');
    line.append(labelNode, valueNode);
    tile.append(line, node('span', 'subline', description));
  }
  document.getElementById(parent).appendChild(tile);
}

const local = { timeZone: 'America/Los_Angeles' };
const now = new Date();
text('full-date', new Intl.DateTimeFormat('en-US', {...local, weekday:'long', month:'long', day:'numeric'}).format(now));
text('weekday', new Intl.DateTimeFormat('en-US', {...local, weekday:'long'}).format(now));
text('date', new Intl.DateTimeFormat('en-US', {...local, month:'long', day:'numeric'}).format(now));
text('updated', 'Updated ' + new Intl.DateTimeFormat('en-US', {...local, hour:'numeric', minute:'2-digit'}).format(now));

const weather = house['weather.kbfi'];
const outside = weather?.attributes || {};
text('outside', temperature(outside.temperature, outside.temperature_unit));
text('weather', (weather?.state === 'partlycloudy' ? 'Partly cloudy' : state(weather)) + ' · Boeing Field');
const thermostat = house['climate.main_thermostat'];
const indoor = thermostat?.attributes || {};
const unit = indoor.temperature_unit || '°F';
const supply = extras['Heating Supply Temp']?.label;
text('inside', temperature(indoor.current_temperature, unit));
text('climate', [indoor.temperature == null ? 'Thermostat unavailable' : 'Set ' + temperature(indoor.temperature, unit),
  indoor.hvac_action ? title(indoor.hvac_action) : null, supply && !unknown.includes(supply) ? 'Supply ' + supply : null].filter(Boolean).join(' · '));

const alarmEntries = [['Interior', 'interior'], ['Perimeter', 'perimeter'], ['Garage alarm', 'garage']];
const armed = entity => entity?.state?.startsWith('armed_');
const armedCount = alarmEntries.filter(([, key]) => armed(house['alarm_control_panel.' + key])).length;
const alarmAvailable = alarmEntries.filter(([, key]) => {
  const item = house['alarm_control_panel.' + key];
  return item && !unknown.includes(item.state);
}).length;
text('armed', alarmAvailable === 3 ? armedCount + ' of 3 armed' : armedCount + ' armed · ' + (3 - alarmAvailable) + ' unavailable');
function securityBadge(entity, filled, triggered = false) {
  const noState = !entity || unknown.includes(entity.state);
  const badge = node('span', 'alarm-badge' + (filled ? ' filled' : noState ? ' unknown' : ''), triggered ? '!' : '');
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', state(entity));
  badge.title = state(entity);
  return badge;
}
alarmEntries.forEach(([label, key]) => {
  const value = house['alarm_control_panel.' + key];
  const triggered = value?.state === 'triggered';
  const filled = armed(value) || triggered;
  card('alarms', label, securityBadge(value, filled, triggered));
});
const garage = house['cover.garage_door'];
const filledGarageStates = fieldNotes ? ['closed'] : ['open', 'opening', 'closing'];
card('alarms', 'Garage door', securityBadge(garage, filledGarageStates.includes(garage?.state)));
if (extras['Security Devices Offline']?.status === 'on') text('security-note', 'Security device offline');

const groups = [
  ['Lounge', [['lounge_right_light','Ceiling'], ['lounge_desk','Desk'], ['lounge_bathroom','Bathroom'], ['pvr_light_box','Lightbox']]],
  ['Living room', [['living_room_floor_lamp','Floor lamp'], ['cilinder_light','Cylinder'], ['living_room_living_room_rgb_led','Accent']]],
  ['Oficina', [['oficina_ceiling_light','Ceiling'], ['black_light','Black light']]],
  ['Bedroom', [['bedroom_floor_lamp','Floor lamp'], ['bedroom_right_light','Side table'], ['bedroom_orb','Orb'], ['bedroom_bathroom_light','Bathroom']]],
  ['Kitchen & dining', [['kitchen','Kitchen'], ['dining_lights','Dining room']]],
  ['Entry & outside', [['foyer_ceiling','Foyer'], ['stairs','Stairs'], ['closet_ceiling_light_switch','Closet'], ['bike_room_light_switch','Bike room'], ['garage_ceiling_light','Garage'], ['front_door','Front door'], ['rear_outdoor_light','Rear exterior']]],
];
const houseMembers = lights['light.house_lights']?.attributes?.entity_id;
if (Array.isArray(houseMembers)) {
  const leaves = new Set();
  const expand = (id, path) => {
    if (path.has(id)) return;
    const members = lights[id]?.attributes?.entity_id;
    if (!Array.isArray(members) || !members.length) { leaves.add(id); return; }
    const next = new Set([...path, id]);
    members.forEach(member => expand(member, next));
  };
  houseMembers.forEach(member => expand(member, new Set()));
  text('lit-count', [...leaves].filter(id => lights[id]?.state === 'on').length + ' lights');
} else {
  text('lit-count', 'House group unavailable');
}
groups.forEach(([room, members]) => {
  const available = members.map(([key]) => lights['light.' + key])
    .filter(entity => entity && ['on', 'off'].includes(entity.state));
  const litCount = available.filter(entity => entity.state === 'on').length;
  card('rooms', room, available.length ? String(litCount) : 'Unavailable');
});

function renderMedia() {
  const media = byId(ctx.data.media);
  const vinyl = ctx.data.vinyl?.entity?.attributes || {};
  if (extras['Lounge Vinyl Audio Activity']?.status === 'on') {
    const line = [vinyl.title, vinyl.artist, vinyl.album].map(value => String(value || '').trim()).filter(Boolean);
    const item = document.getElementById('vinyl');
    item.textContent = ['Vinyl', ...line].join(' · ');
    item.hidden = false;
  }
  const switches = [['Vinyl Live Lounge Live Stream','Pi cam live'], ['Vinyl Live Aswitch Live Stream','aswitch live'], ['Lounge Vinyl Recording','Recording']];
  text('listening-status', switches.filter(([key]) => extras[key]?.status === 'on').map(([, label]) => label).join(' · '));
  [
    ['Lounge TV','lounge_media'], ['Lounge audio','lounge_audio'],
    ['Living room audio','living_room_audio'], ['Oficina Sonos','bedroom_sonos'],
  ].forEach(([label, key]) => {
    const player = media['media_player.' + key];
    const attrs = player?.attributes || {};
    const detail = [attrs.media_title, attrs.media_artist].filter(Boolean).join(' · ') || attrs.source || attrs.app_name || '';
    card('players', label, state(player), detail);
  });
}
if (!fieldNotes) renderMedia();

const health = ctx.data.health?.entity;
text('health', health?.state === 'on' ? 'Device issue · ' + (health.attributes?.unavailable_entities || 'Check Home Assistant') :
  health?.state === 'off' ? 'No device issues reported' : 'Device health unavailable');

function readChartPaths(encoded) {
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const buffer = new DataView(bytes.buffer);
  const paths = [];
  for (let offset = 0; offset < buffer.byteLength;) {
    const count = buffer.getUint16(offset, true);
    offset += 2;
    const path = [];
    for (let index = 0; index < count; index++, offset += 4) {
      path.push([buffer.getUint16(offset, true), buffer.getUint16(offset + 2, true)]);
    }
    paths.push(path);
  }
  return paths;
}

function waterRings(shore, width, height) {
  const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
  const rings = shore.filter(path => samePoint(path[0], path.at(-1)));
  const segments = new Set(shore.filter(path => !samePoint(path[0], path.at(-1))));

  function followShore(start) {
    const chain = [start];
    for (;;) {
      const end = chain.at(-1);
      const next = [...segments].find(path => samePoint(path[0], end) || samePoint(path.at(-1), end));
      if (!next) return chain;
      segments.delete(next);
      const forward = samePoint(next[0], end) ? next : [...next].reverse();
      chain.push(...forward.slice(1));
    }
  }

  // Close the open Sound and Salmon Bay shorelines along the edge of the source chart.
  const endpoints = [...segments].flatMap(path => [path[0], path.at(-1)]);
  const north = endpoints.find(([, y]) => y === 0);
  const east = endpoints.find(([x]) => x === width);
  if (north) {
    const sound = followShore(north);
    if (sound.at(-1)[1] === height) rings.push([...sound, [0, height], [0, 0]]);
  }
  if (east) {
    const bay = followShore(east);
    if (bay.length > 1 && bay.at(-1)[0] === width) rings.push(bay);
  }
  return rings;
}

function drawHull(ink, x, y, angle, underway, scale = 1) {
  ink.save();
  ink.translate(x, y);
  ink.scale(scale, scale);
  ink.rotate(angle);
  ink.lineJoin = 'round';
  ink.beginPath();
  ink.moveTo(0, -21);
  ink.quadraticCurveTo(13, -13, 12, 0);
  ink.lineTo(10, 16);
  ink.quadraticCurveTo(10, 19, 6, 19);
  ink.lineTo(-6, 19);
  ink.quadraticCurveTo(-10, 19, -10, 16);
  ink.lineTo(-12, 0);
  ink.quadraticCurveTo(-13, -13, 0, -21);
  ink.closePath();
  ink.strokeStyle = '#fff';
  ink.lineWidth = 9;
  ink.stroke();
  ink.fillStyle = underway ? '#111' : '#fff';
  ink.fill();
  ink.strokeStyle = '#111';
  ink.lineWidth = 3.4;
  ink.stroke();
  ink.fillStyle = underway ? '#fff' : '#111';
  ink.fillRect(-4, -2, 8, 11);
  ink.restore();
}

function drawVessels(feed, {ink, point, halo, labelBoxes}) {
  const {width, height} = ink.canvas;
  const legend = fieldNotes ? [['legend-underway', true]] : [['legend-underway', true], ['legend-other', false]];
  for (const [id, underway] of legend) {
    const swatch = document.getElementById(id);
    const legendInk = swatch.getContext('2d');
    legendInk.clearRect(0, 0, swatch.width, swatch.height);
    drawHull(legendInk, 26, 17, Math.PI / 2, underway, 0.78);
  }

  const features = feed?.data?.features;
  const credit = 'AIS · Open Waters (openwaters.io/ais/)';
  text('ais-credit', credit);
  if (!Array.isArray(features)) {
    text('map-status', 'AIS unavailable');
    return;
  }

  const allowedSources = new Set(['station', 'udp', 'mqtt', 'aishub']);
  const cutoff = now.getTime() - 30 * 60 * 1000;
  const candidates = [];
  for (const feature of features) {
    const properties = feature?.properties || {};
    const source = String(properties.source || '').split(':')[0];
    const coordinates = feature?.geometry?.coordinates;
    if (feature?.geometry?.type !== 'Point' || !Array.isArray(coordinates) || !allowedSources.has(source)) continue;
    const [lon, lat] = coordinates;
    const seen = Date.parse(properties.seen);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !(seen >= cutoff)) continue;
    const [x, y] = point(lat, lon);
    if (x < 35 || x > width - 35 || y < 40 || y > height - 35) continue;
    const underway = Number.isFinite(properties.sog) && properties.sog >= 1
      && ![1, 5, 6].includes(properties.nav_status);
    if (fieldNotes && !underway) continue;
    const heading = [properties.cog, properties.heading].find(value => Number.isFinite(value) && value >= 0 && value < 360);
    const name = String(properties.name || '').trim().replace(/\s+/g, ' ');
    candidates.push({x, y, source, seen, underway, heading, name});
  }
  candidates.sort((a, b) => Number(b.underway) - Number(a.underway) || b.seen - a.seen);

  const shown = [];
  for (const vessel of candidates) {
    if (shown.length >= 20) break;
    if (shown.some(other => Math.hypot(other.x - vessel.x, other.y - vessel.y) < 47)) continue;
    shown.push(vessel);
  }
  const labelFont = chartFont(20, 'bold');
  let labelCount = 0;
  for (const vessel of shown) {
    const {x, y, heading, name, underway} = vessel;
    const angle = underway && heading !== undefined ? heading * Math.PI / 180 : Math.PI / 2;
    drawHull(ink, x, y, angle, underway);
    if (!name || labelCount >= 7 || !underway) continue;
    const label = name.length > 19 ? name.slice(0, 18) + '…' : name;
    ink.save();
    ink.font = labelFont;
    const labelWidth = ink.measureText(label).width;
    ink.restore();
    const labelX = x + 25 + labelWidth < width - 34 ? x + 23 : x - 23 - labelWidth;
    const box = {left: labelX - 4, right: labelX + labelWidth + 4, top: y - 30, bottom: y - 6};
    const overlaps = labelBoxes.some(b => b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top);
    const coversMarker = shown.some(other => other !== vessel && other.x > box.left - 12 && other.x < box.right + 12
      && other.y > box.top - 12 && other.y < box.bottom + 12);
    if (labelX < 34 || overlaps || coversMarker) continue;
    halo(label, labelX, y - 18, labelFont);
    labelBoxes.push(box);
    labelCount++;
  }

  if (shown.some(vessel => vessel.source === 'aishub')) {
    text('ais-credit', credit + ' · AISHub contributors (aishub.net)');
  }
  if (!shown.length) {
    text('map-status', fieldNotes ? 'No underway vessels reported' : 'No recent vessel reports');
    return;
  }
  const latest = new Date(Math.max(...shown.map(v => v.seen)));
  const localTime = new Intl.DateTimeFormat('en-US', {...local, hour:'numeric', minute:'2-digit'}).format(latest);
  text('map-status', shown.length + ' shown · latest ' + localTime);
}

function parkHatch(ink) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 12;
  const pen = tile.getContext('2d');
  pen.strokeStyle = '#999';
  pen.lineWidth = 1.8;
  pen.beginPath();
  for (const x of [-12, 0, 12]) {
    pen.moveTo(x, 12);
    pen.lineTo(x + 12, 0);
  }
  pen.stroke();

  const swatch = document.getElementById('legend-parks');
  const legendInk = swatch.getContext('2d');
  legendInk.clearRect(0, 0, swatch.width, swatch.height);
  legendInk.fillStyle = legendInk.createPattern(tile, 'repeat');
  legendInk.fillRect(6, 4, 40, 26);
  legendInk.strokeStyle = '#999';
  legendInk.strokeRect(6, 4, 40, 26);
  return ink.createPattern(tile, 'repeat');
}

function drawSurvey(canvas, chart, vesselFeed, sourceHeight) {
  const ink = canvas.getContext('2d');
  const {width, height} = canvas;
  const chartBounds = {north:47.708,south:47.645,west:-122.451,east:-122.350};
  const zoom = closeUp ? 1.5 : 1;
  const halfLat = (chartBounds.north - chartBounds.south) / (2 * zoom);
  const halfLon = (chartBounds.east - chartBounds.west) / (2 * zoom);
  const bounds = closeUp ? {
    north: 47.670 + halfLat, south: 47.670 - halfLat,
    west: -122.398 - halfLon, east: -122.398 + halfLon,
  } : chartBounds;
  const point = (lat,lon) => [
    (lon-bounds.west)/(bounds.east-bounds.west)*width,
    (bounds.north-lat)/(bounds.north-bounds.south)*height
  ];
  const [homeX, homeY] = point(47.67073, -122.37974);
  const [pathOffsetX, pathOffsetY] = point(chartBounds.north, chartBounds.west);
  const pathScaleY = height / sourceHeight * zoom;
  const starRadius = 22;
  const drawLine = (a,b) => {
    ink.beginPath(); ink.moveTo(...a); ink.lineTo(...b); ink.stroke();
  };
  function tracePaths(paths, close = false) {
    ink.beginPath();
    for (const path of paths) {
      const [firstX, firstY] = path[0];
      ink.moveTo(firstX * zoom + pathOffsetX, firstY * pathScaleY + pathOffsetY);
      for (const [x, y] of path.slice(1)) {
        ink.lineTo(x * zoom + pathOffsetX, y * pathScaleY + pathOffsetY);
      }
      if (close) ink.closePath();
    }
  }
  function drawPaths(paths, color, weight) {
    ink.strokeStyle=color; ink.lineWidth=weight;
    tracePaths(paths);
    ink.stroke();
  }
  function halo(text,x,y,font,align='left') {
    ink.save(); ink.font=font; ink.textAlign=align; ink.textBaseline='middle';
    ink.strokeStyle='#fff'; ink.fillStyle='#111'; ink.lineJoin='round'; ink.lineWidth=8;
    ink.strokeText(text,x,y); ink.fillText(text,x,y); ink.restore();
  }
  ink.fillStyle='#fff'; ink.fillRect(0,0,width,height);
  ink.save(); ink.beginPath(); ink.rect(16,16,width-32,height-32); ink.clip();
  ink.fillStyle = parkHatch(ink);
  tracePaths(chart.parks, true);
  ink.fill('evenodd');
  ink.strokeStyle = '#999';
  ink.lineWidth = 1;
  ink.stroke();
  // Use the chart's shoreline to keep park hatch off submerged parcels.
  tracePaths(chart.water, true);
  ink.fillStyle = fieldNotes ? '#ddd' : '#fff';
  ink.fill('evenodd');
  ink.strokeStyle='#c5c5c5'; ink.lineWidth=1.2; ink.setLineDash([6,8]);
  for(let lon=-122.44;lon < -122.35;lon+=.02) drawLine(point(bounds.north,lon),point(bounds.south,lon));
  for(let lat=47.65;lat < 47.70;lat+=.01) drawLine(point(lat,bounds.west),point(lat,bounds.east));
  ink.setLineDash([]);
  ink.lineJoin='round'; ink.lineCap='round';
  drawPaths(chart.roads,'#b9b9b9',1.5);
  drawPaths(chart.depth,'#858585',1.45);
  drawPaths(chart.shore,'#202020',3.0);
  const labels=[
    ['Puget Sound',47.684,-122.439,chartFont(38, 'italic', 'Georgia')],
    ['Shilshole Bay',47.6714,-122.427,chartFont(29, 'italic', 'Georgia')],
    ['Ballard',47.681,-122.378,chartFont(39, 'bold', 'Georgia')],
    ['Golden Gardens',47.6935,-122.397,chartFont(25)],
    ['Discovery Park',47.6575,-122.421,chartFont(32, 'italic', 'Georgia')],
    ['Magnolia',47.649,-122.395,chartFont(31, 'bold', 'Georgia')],
    ['Salmon Bay',47.6593,-122.373,chartFont(27, 'italic', 'Georgia')],
    ['Ballard Locks',47.6678,-122.4027,chartFont(23, 'bold')]
  ].map(([name, lat, lon, font]) => {
    const [x, y] = point(lat, lon);
    ink.font = font;
    const halfWidth = fieldNotes || closeUp ? ink.measureText(name).width / 2 + 6 : 125;
    return {name, x, y, font, left: x - halfWidth, right: x + halfWidth, top: y - 24, bottom: y + 24};
  }).filter(b => (!fieldNotes && !closeUp) || (b.left > 28 && b.right < width - 28 && b.top > 24 && b.bottom < height - 24));
  for (const {name, x, y, font} of labels) halo(name, x, y, font, 'center');
  const [lockX,lockY]=point(47.6657,-122.3978);
  ink.fillStyle='#111'; ink.beginPath(); ink.arc(lockX,lockY,5,0,Math.PI*2); ink.fill();

  const labelBoxes = [...labels];
  if (fieldNotes) {
    const clearance = starRadius + 8;
    labelBoxes.push({
      left: homeX - clearance, right: homeX + clearance,
      top: homeY - clearance, bottom: homeY + clearance,
    });
  }
  drawVessels(vesselFeed, {ink, point, halo, labelBoxes});

  if (fieldNotes) {
    ink.beginPath();
    for (let tip = 0; tip < 10; tip++) {
      const angle = tip * Math.PI / 5 - Math.PI / 2;
      const radius = tip % 2 === 0 ? starRadius : starRadius * 0.44;
      ink.lineTo(homeX + Math.cos(angle) * radius, homeY + Math.sin(angle) * radius);
    }
    ink.closePath();
    ink.strokeStyle = '#fff';
    ink.lineWidth = 8;
    ink.stroke();
    ink.fillStyle = '#111';
    ink.fill();
  }
  ink.restore();

  ink.strokeStyle='#111'; ink.lineWidth=3; ink.strokeRect(16,16,width-32,height-32);
  for(let x=40;x<width-40;x+=44) {
    drawLine([x,16],[x,28]); drawLine([x,height-16],[x,height-28]);
  }
  for(let y=42;y<height-40;y+=45) {
    drawLine([16,y],[28,y]); drawLine([width-16,y],[width-28,y]);
  }
  const cx = 138, cy = fieldNotes || closeUp ? 145 : 1020;
  ink.save(); ink.translate(cx,cy); ink.fillStyle='#fff'; ink.beginPath(); ink.arc(0,0,44,0,2*Math.PI); ink.fill(); ink.stroke();
  for(let i=0;i<8;i++) {
    ink.save(); ink.rotate(i*Math.PI/4); const long=i%2===0?64:40;
    ink.beginPath(); ink.moveTo(0,-long); ink.lineTo(9,0); ink.lineTo(0,13); ink.lineTo(-9,0); ink.closePath();
    ink.fillStyle=i%2===0?'#111':'#fff'; ink.fill(); ink.stroke(); ink.restore();
  }
  ink.restore(); halo('N',cx,cy-82,chartFont(26, 'bold', 'Georgia'),'center');
  const midLatitude = (bounds.north + bounds.south) / 2;
  const km = width / ((bounds.east - bounds.west) * 111.2 * Math.cos(midLatitude * Math.PI / 180));
  const scaleLength = closeUp ? km / 2 : fieldNotes ? km : height / ((bounds.north - bounds.south) * 111.2);
  const scaleY = height - 60;
  ink.strokeStyle='#111'; ink.lineWidth=4;
  drawLine([58,scaleY],[58+scaleLength,scaleY]);
  drawLine([58,scaleY-10],[58,scaleY+10]);
  drawLine([58+scaleLength,scaleY-10],[58+scaleLength,scaleY+10]);
  halo(closeUp ? '500 m' : '1 km',58+scaleLength/2,scaleY+26,chartFont(22),'center');
}
const chartData = {"shore":"KAB0BPcDbATyA3QE6wNnBO4DaQTnA3EE3gNTBMYDQATGAz8EyQM7BMQDLwTEAy4E0QMaBNEDGgTFAxIExQMSBMIDDgTCAw4E5wMKBOgDCATkAwUE5AMEBOkDAATpAwAE1gP+A9YD/gPoA/cD6AP3A9YD8gPWA/ID6QPfA+kD3wPkA90D5APdA+kDwgPpA8ID5APAA+QDwAPpA7cD6QO3A8MDAwBxA1YAUANrAO0CmwAGAFMFBgNRBQcDUwUJA1YFBwNUBQQDUwUGAwcAVAUDA1QF/wJXBQADVgUJA1IFCgNQBQYDVAUDAwQAVQXyAlQF8AJXBe8CVQXyAh4A9AI0Aw0DOwMEAzgDBgMzAxwDOwM/A0EDHAM6AxQDNwMUAzQD/QIuAwIDIgMLAyADCgMcAxkDHAMbAwkDIAMJAyEDDAMwAwwDMwMSAzoDEgM6Aw4DQQMHA1kDCwNZAxEDWgMNA2UDEwNoAxEDbQMYA2kDHQNwAyQDHQC3A8MDtwOtA+YDrAPmA68D7QOwA+4DqQO3A6kDtwOkA6gDnQOhA5ADowOOA5MDgwOVA38DhAN4A4MDegNxA3ADcQNrA20DaANNA1oDMQNYAzEDXAMpA1wDJgNYAxEDXAMIA1sD+gJSA+YCPwPrAjAD9AI0AxIAlQEFA4cBCwNmATYDEwFlA+AAbgPQAHUDVQG5A1oBxANsAdQDfAHvA5EBBgSgARIEqwEiBKwBKQS9AUAEwAFTBM4BagTSAXkEFQDcAi4D6QIzA+QCPgPPAjgDugIqA6gCIgN9AiIDdgIeA2gCHgNeAhgDVgIRA1ECCANXAuQCTwLUAkoCvwJCArsCIwK9AuwBzgLQAd8CxAHrApUBBQMDAKgEAACqBA8AqAQAABwAeAWMBCcFXATcBCkE0gQoBNEEKwTNBCoEzAQsBMMEKgTHBCAEwAQeBL4EIwS4BCUErwQjBK0EJQShBB8EnQQbBKAEFASdBBIEngQQBJkEDQSUBBUEkQQTBJ4E/gOWBAkEjgQFBJYE9wOKBAkEdAT3AwQAXwX4AmEF9AJmBfUCXwX4AiMAcAMkA4oDPgOMAzwDjwM/A5ADPQOVA0IDkwNDA5YDSAOhA0ADogNFA68DUgO3A04DuwNWA7cDXwPPA3YDzgN6A9UDfQPWA4AD9QOMA/oDgwP+A4UD/wOJAwoEiQMLBIcDDgSKAxEEhAMZBIgDGASOAy4EjgMxBIsDRASOA0MEkgNQBJ8DUwScA1UEnwMCACwFTgR4BX0EBQBQBIsDUgSEA04EgwNOBIsDUASLAwMARQXkAkkF4gJFBeQCBQDzAQUD8AECA/EB/gL2AQED8wEFAwQA6QEgA+kBHQPsAR0D6QEgAwMAywMAAI4DPwBxA1YABABSBR4DUAUZA0wFGgNSBR4DHQDtApsAvQK0AJoC0QCQAuIAiwL4AHECEwFxAiABiQJBAZYCXQGTAnwBjgKPAZQCkwGTApkBjgKaAY0CqQGWAq0BkQLZAXkCEAJ0AhECcAIXAlcCUgJPAlMCTgJaAjsCWwI7AmoCRgJxAkcCdQJNAncCUAJ8AgMA0gF5BNIBrATOAboEAwBlBfgCZAX7AmUF+AIGANwCKgPZAikD2wIlAwYDMwMGAzYD3AIqAx0AUAJ8AlACggJLAoYCUwKHAlACkAJXApECVgKcAlkCoQJiAqECYwKsAmkCrAJtArACbQK+AnICzAJ8AtcChQLoAoYC8AKRAvcCkgL8ApoC/QKiAgYDxgIaA8cCHQPaAiQD2AIoA8ACIQPqAjAD6QIyA9wCLgMPAFUEnwNbBKQDYgSwA3AEugNwBL4DewTJA4IEygOCBM0DiwTOA4sE0AOHBNADjQTXA40E2wPgBBsELAVOBAQAUwX3AlIF9QJVBfUCUwX3AgQA8AEQA/EBFAPuARID8AEQAwUAawXzAmYF9AJqBfICbwX6AmsF8wIDAFUFAwNWBf8CVQUDAwYAbwX7AnQF/QJ2BfYCdAX+Am8F/wJvBfsC","roads":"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","depth":"AwBOAwwAXQMGAF0DAgACAGACoAB3ApEAAgBWAqkAXwKgAAIARgL7AF8CIwEFAH0CpwF4AqUBegKfAYACoQF9AqcBBABlAt8BZgLaAWwC3QFlAt8BAgD9AfYBBQLtAQYAXgL6AVkC+QFXAvQBXQLxAWMC9QFeAvoBBAB3Ag4CdAINAncCBwJ3Ag4CBQBSAjgCVAIzAlACMAJOAjcCUgI4AgUA+AE7AvwBOAL4ATUC9QE5AvgBOwIEAE4CPgJQAjsCSwI7Ak4CPgIEACECRgImAkQCIgJDAiECRgIFAMcBVALMAVECyAFKAsABTgLHAVQCBAAUAmICFQJdAhACXAIUAmICBAAXAmUCFwJiAhICYwIXAmUCBQADAmsC/AFpAgUCYQIKAmkCAwJrAgQAGwJqAhkCZQIWAmgCGwJqAgUAHgJ1AiECdAIfAm0CHAJwAh4CdQIEAEgCqwJKAqkCQgKiAkgCqwIEAO0BsgLwAasC8gGvAu0BsgIDACUCvwImArkCKAK/AgUAJQK/AiMCuQInArcCKgK5AikCvwIEAGEB6wJqAeACYQHnAmEB6wIDABYBLAMSAT0DCQFHAwIA0gBiA8EAZAMCAKsAbwPTAGIDAwDTAGMDtABrA64AcwMEAL0AdQO+AHEDugByA70AdQMEAK4AeQOtAHwDoQB7A6UAeQMEAH0AlgOAAJUDhACfA34ApQMDAMEA6wO6AOkDwQDrAwQAxAD9A8MA+QPPAPoDxAD9AwQAzwAHBMgABATTAAYEzwAHBAQA3gALBNcACATmAAYE3gALBAIAgAEgBJABAgQDAHgBugR7AbUEfwG6BAgAUQK6AFICvwBHAsoAQwLVAEYC3QBAAugARgLuAEcC9QACAFECtwB3ApUAAgB3ApUAoQJ9AAIAoQJ9AMYCZQACAMYCZQDnAlIAAgDnAlIADAM8AAIADAM8ADADJQACADADJQBaAw4AAgBaAw4AbwMAAAQAbALZAWcC1QFnAs8BdAKsAQkAdAKsAXcCpgGAAqkBcwK7AXcCwAF2AscBcALRAXIC1wFuAtgBBAAbAlICHgJOAhgCOAIgAiUCAgAgAiUCTAIFAgIATAIFAl8C1gECAF8C1gFzAqgBBABzAqgBgAKIAX4ChAF5Ao0BAgB5Ao0BZgK7AQMAZgK7AVcC3wFNAuUBBABNAuUBQQLxATwCBgI1Ag4CAwA1Ag4CHAIiAhQCNQICABQCNQIbAlICBgAaAlQCIQJSAiQCSQIfAkkCGgI6AhwCNAIDABwCNAIjAiUCQAIQAgMAQAIQAkwCBwJbAuUBAgBbAuUBbgK2AQIAbgK2AYECiQEEAIECiQGCAoQBfAKEAW0CqAEFAG0CqAFmArgBXQK7AWECwwFbAtEBBABbAtEBVwLbAUIC6AE8AvgBAwA8AvgBOQIHAh0CIAIDAB0CIAIKAjoCGgJUAggAzgFYAtIBVgLUAU0CwwFEArwBTAK9AVACwQFVAs4BWAIDAGgCMQFwAkUBcAJcAQIAcAJcAV8CgwECAF8CgwFMAqcBAgBMAqcBOwLJAQQAOwLJATIC2gEnAt8BKgLjAQMAKgLjASYC6wEOAvsBAwAOAvsB9QENAvEBFQIGAPEBFQLsARsC4QEfAuIBIwLdAScC5gEoAgIA5gEoAtEBZQICANMBZgLmATkCAwDmATkC+gEUAgICEQICAAICEQImAv4BBQAmAv4BLgL4ATIC7QEwAugBOQLbAQMAOQLbAUUC0QFPArQBAgBPArQBZgKIAQMAZgKIAXICbgF2AlgBAwB2AlgBcQI7AWYCKQEDAGYCKQFPAgwBSgL9AAUASgL9AE4C9gBDAuYASALdAEYC1wAFAEYC1wBIAs0AUwLDAFYCtgBfAqwAAgBfAqwAiwKPAAIAiwKPALkCdgACALkCdgDkAl4AAgDkAl4ADQNFAAIADQNFADYDKgACADYDKgBjAxEAAgBjAxEAcgMAAAMAhQMDAHYDIwB3AykABQB3AykAdAMnAHYDKwBwAzUAZAM9AAIAZAM9ADsDUQACADsDUQATA2oAAgATA2oA5wKFAAIA5wKFALwCngACALwCngCQArkAAgCQArkAbALOAAMAbALOAE8C4ABUAu0AAwBUAu0AVQIIAWICGwECAGICGwF+AkcBAwB+AkcBhgJaAYgCeAEDAIgCeAGNApUBiwKqAQQAiwKqAZMCrwGTArQBggLTAQUAggLTAX0C2wGGAuQBhgLuAYAC+wEEAIAC+wF4Ag4CbwIUAmkCJgICAGkCJgJSAlICBABSAlICTQJaAjYCXAI0Am4CBAA0Am4CNQJ8AkYClQJhAqMCAgB/AwAAeQMMAAMAeQMMAG0DIQBZAzQAAgBZAzQALgNLAAIALgNLAAUDZwACAAUDZwDYAoIAAgDYAoIAqwKbAAIAqwKbAIECsgACAIECsgBaAsgAAwBaAsgATALfAFMC9AADAFMC9ABTAgsBZAIgAQIAZAIgAX8CTQEDAH8CTQGEAl0BhgJ/AQUAhgJ/AYkCkQGFApMBhgKlAYMCqwEDAIMCqwF4ArsBdQLYAQMAdQLYAXEC6QFdAgACBQBdAgACWQICAmQCBwJyAggCaQIZAgMAaQIZAmACNAJZAjUCBQBZAjUCXAI/AlQCQQJYAkgCTwJSAggATwJSAksCVwJKAlACRwJQAkUCUwJKAlUCSQJZAjkCWAIFADkCWAIzAlcCMgJiAiwCbAIyAnsCBAAyAnsCRwKZAk4CnwJVAp4CBABVAp4CWQKhAlACpQJcArECAgB5AwAAcwMNAAMAcwMNAGYDHgBPAy4AAgBPAy4AIgNJAAIAIgNJAPUCZgACAPUCZgDHAn8AAgDHAn8AlwKXAAIAlwKXAGoCsQAEAGoCsQBbAr0ASgLUAEwC1wAGAEwC1wBKAuQAUwL3AFIC/gBOAv4AUAICAQMAUAICAVMCDgFtAi4BAwBtAi4BfQJLAYACXQECAIACXQF2Ao4BAwB2Ao4BZwKvAV0CuAEGAF0CuAFaAr8BXgLGAVgC1wFPAtgBSQLeAQQASQLeATwC7QE5AgUCNAIKAgIANAIKAgwCKgIDAAwCKgIAAjMCFAJRAgIAFAJRAjECfQICADECfQJbArYCAgAiARADNgHxAgIANgHxAlAB1QICAFAB1QJvAb4CAgBvAb4ClQGnAgIAlQGnArQBlQIDALQBlQLEAYkCxwF+AgMA0AFwAskBiAK+AZoCAgC+AZoCnQGtAgIAnQGtAncBxQICAHcBxQJVAd4CAwBVAd4CQwHuAjMBBQMCADMBBQMkAR0DAgAjASADCwFKAwMACwFKA/kAVgPmAFwDAgB2AwAAbQMOAAMAbQMOAGIDGwBCAywAAgBCAywAGQNHAAIAGQNHAOwCYwACAOwCYwC9AnwAAgC9AnwAjgKUAAIAjgKUAGECsAAEAGECsABKAs4ARwLVAEsC2wAGAEsC2wBIAuIAUAL0AFEC+gBMAv4ATwIEAQMATwIEAVECDQFsAi8BAwBsAi8BegJLAXsCXwECAHsCXwFtAo8BAgBtAo8BVwK7AQMAVwK7AVEC0QE8AuIBBAA8AuIBNQLyATQCAwIpAgsCAgApAgsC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DQFsBAIADQFsBB4BhgQCAB4BhgQxAZwEAgAxAZwESgG6BAYArwB1A7IAcwOzAHcDuAB4A7YAfwOeAH8DBACeAH8DkQCIA4oAkwOZAKUDAwCZAKUDrgDLA7YAzgMHALYAzgO+AMgDygDMA9QAygPWAM0D3gDKA9kAzwMDANkAzwPaANsD7AD5AwUA7AD5A+gACATiAAwE2gANBMgABwQCAMgABwTaADUEAwDaADUE5wBTBPIAYAQCAPIAYAQCAYQEAgACAYQEFQGcBAIAFQGcBC4BtQQFALAAdwO3AHkDtQB9A6EAfQOQAIYDBQCQAIYDhQCTA44AoAOOAKkDmACsAwIAmACsA7UA1gMEALUA1gO4AN4DtADgA8EAAAQCAMEAAATSADAEAgDSADAE5wBfBAMA5wBfBPMAbATzAIYEAwDzAIYE+gCXBAIBoAQCAAIBoAQZAboECAA2A0UDJgNCAxEDOAMLAz0DIwNJA0EDSwNGA0cDNgNFAxUAlwT7A54E/gOaBPkDnwT4A2kEzQNYBMIDUATBA0EEtQMtBK0DKgSvAxUEogPuA5YD5wOYA+MDngPUA50DugOMA8gDmAPHA6ID0QOhA8gDowPJA6sDBQB4BYoEDwVJBKAE+AOfBAAEmwQABAcAeAWBBAYFOwSVBOgDeQTLA14EuwNYBLMDDASbAwYAFQMsAxgDMwMqAzADJwMrAxoDKAMVAywDFAAMAzoDDANGAxQDSgM6A08DWgNYA5sDdgOiA3QDqQN3A7IDcAOuA2kDpANiA6QDZgOhA2EDmwNqA4QDYwN5A1oDYQNRA0oDQAM+A0EDDgM3Aw8ADASbA7MDdQO0A2wDqQNgA68DVgOkA1wDngNXA5IDXAOQA1IDlgNTA5IDTQOCA0YDawNLA1YDQQNWAz4DCQAOAzYDGgM4Ax4DNQM0Az0DPgM9Az0DNQNDAzgDVAMzA1QDOQMMAIIDcwOCA28DdANpA3MDZANWA1gDDwNMAwIDRgP9AkADBQNDAwsDQAMGAzwDDAM6AwUA2wOSA9QDkgPRA4sD4gOSA9sDkgMEAMEDrQO7A58DvQOYA7UDkwMMALEDkAOvA40DtgOHA7cDgQOuA3wDqgOBA6YDfgOgA4EDmwN+A5wDdwOWA3oDhwN0Aw=="};
// Seattle Parks Boundary (outline), clipped to the source chart and packed like the shoreline.
const parkPaths =
  'BwBMARYDTwERA1sB/gJyAe8CagHkAlAB9gJAAQ8DCABSARkDawEmA24BIQN1ARUDgwELA4YBCAN2AfQCYAEDAwUASgEaAz0BFAM4AR0DJwE4Az' +
  'QBPwMFAGIBNQNoASsDUAEeAzkBQgNZAToDAwAkAT0DHgFIAzABRAMIAPQAbgPrAG8DzQB2A+kAfwPuAIED7QB3A+8AdQP0AHQDCQC1AJwDwACx' +
  'A80AqwPaAKUDwgB4A7sAfQO2AIQDswCLA7MAlQMKAJ0AgQOZAJIDrgC5A7oAtAOuAJwDrACTA6wAjQOtAIYDsACBA7MAfAM/ADsBrQNAAbEDNA' +
  'G2A00B5gNaAeADZgHaA3QB6AOGAQwEhwELBI8BBwSSAQwEiQEQBKIBQASyATgEmwEaBLEBNQSwAQkEjwIKBJACuwOQArkDkAK4A4sCuAOLAqgD' +
  'agKnA2cCpANqAo0DdAKDA3QCbANKAmwDSgI7A0cCOwNHAjoDQwI6A0ECOgNBAgYDPQIDA0AC9wI4AvcCNgL3AhQC9gIRAvYC/gH2AsMB9wLRAf' +
  'YC0QHeAtEB2gLPAdsCwgHnAr8B6QK0AfACtAHyArQB8wKxAfUCrgH2Aq4B9AKrAfcCowH8AmMBWAMrAYwDJwGQAx0BmQMoAZ8DMgGyAwQALAGN' +
  'Ay4BjQMsAY4DJwGQAwMAUwKWA1UClgNaApkDAwARAnADCwJyAwwCcQMDALABiQOwAYgDtAGKAxEA5wFuA+wBbgPtAXED7gFxA/ABdwPvAXcD8g' +
  'F9A/YBgQP3AYED9gGJA/UBigP1AYsD5gGLA+MBdwPmAXYD5gFyA+cBcAMDAPUBjQP6AYsD9wGNAwMAEQJyAxICcQMcAnIDBAAqAoYDJgKBAyQC' +
  'egMnAoEDBQAQAtoDDgLQAx8CzwMfAt0DFALiAwwAEgLFAxICzQMCAs0DAwK/AwwCvgMOAqQDGAKZAyACrAMYAqwDFwKzAx8CtAMfAsUDAwA0Ah' +
  'YDOAIlAzQCGQMEAOEAqAPqALgD8QCsA/sAnAMFABMBvwMtAbQDIwGhAxQBowMCAZ0DBQAOAcID/gCjA+0AvwP1AM0DAAHIAwUA5gC9A9wAqgPD' +
  'ALUD1gDZA90AzQMEALAAvgPEAOQD0QDeA70AuAMDAOoAxAPeANgD8ADQAwUALwG5AxYBxAMvAfMDOwHuA0gB6AMFACoB9gMRAccD+ADSAxABAQ' +
  'QcAfwDBQALAQQE8wDUA9kA4APyAA8E+wALBAUAgQEOBGkB3wNPAeoDaAEaBHUBFAQEAMcA6QPfABgE7AASBNMA4wMFAGMBHARKAe0DMQH4A0oB' +
  'JwRXASIEBQBFASoELAH7AxMBBgQsATUEOAEwBAUAJwE4BA4BCAT1ABQEDQFDBBoBPgQEAPsATAQHAUYE7gAXBOIAHQQFAGYBIQRMASwEZQFbBH' +
  'IBVgR+AVAEBQBgAV4ERwEvBC4BOgRHAWkEUwFkBAUAQgFsBCkBPAQQAUgEKQF3BDUBcQQFACIBegQKAUsE/QBRBBYBgAQdAXwEBQCBAVUEaAFg' +
  'BIABjwSNAYoEmgGEBAUAYwFiBEkBbgRiAZ0EaAGbBHsBkgQGAFABpQRdAaAERAFwBCsBfAQ5AZcETAGoBAUAMQGWBCUBfwQYAYUEJQGcBC0BmQ' +
  'QGAD0BowQ0AZsEJwGhBCgBowQ4AbEERQGrBAQAZQGiBHEBugSQAboEfgGXBAQAUAGrBGEBugRrAboEYAGkBAQASgGuBDwBtQRCAboEVwG6BAUA' +
  '/QFaAvABVQLoAWkC9QFtAvcBaQIFAAcCXQICAlsC+QFxAgkChwIcAnoCBgDeAaUC8wFyAuYBbQLgAXwC0gGcAtoBpwIEAPcBdwLmAZ8C7AGbAg' +
  'UCigIEAA0CjAIdAqICLwKWAh8CgAIGAPMBvgIYAqUCCQKPAvwBmALeAawC7wHBAgQAAwK6AgsCuQIkArYCGwKpAgYA1gGqAs0BoAK7AawCoAG/' +
  'AqgByQKtAcYCDgALAusC+QH1Av4B9QIQAvUCEgL1AhMC6AISAuQCEgLAAhwCvAL6AcEC6QHNAg8CwQIPAuMCDgLnAgYAwQHhAuoBxQLaAa8CyA' +
  'G8AqwBzgK9AeQCBgB7AegCpAHMApsBwgKOAcsCbgHhAnYB6wIHAJABAwO4AecCqAHRApYB3gJ6AfECigEEA4wBBQMFAJ0BQgSEARMEawEeBIMB' +
  'TgSQAUgEBQC7AU0ErAFUBK0BVgS+AVYEvAFSBAYA4QFSBOQBYQTsAWEE7AFdBOgBXQToAVIEIAAAArEEAAKuBAICrgQAAqoEAQJSBAICUAQLAk' +
  'cEEQJEBBwCQQQhAj4EIwI6BCQCNgQjAjIEHQInBBsCIQQbAh0EHgINBBgCDQQVAh4EFwInBB4CMwQeAjYEHQI5BBkCPQQPAj8ECQJCBPwBTgT7' +
  'AVIE+gG6BAkCugQGArcEAwKxBAgApAFuBJ8BZASsAV4EnwFHBIYBUgSfAYIEuAF2BLABaAQFALgBmQS4AXwEoQGGBK4BngSzAZwEBgCXAZ0EpA' +
  'GXBJwBiQSDAZQEiAGeBJQBmAQEANABlAS+AZQEvgGWBNABlgQEAL4BpQS+AakE0AGpBNABpQQEALgBsgS4AaUEuAGfBLABowQHAJcBnQSKAaIE' +
  'lwG6BLABugS1AbgEpgGcBJkBoQQDAMkDAADHAwAAsAMaAAQAAQPIAAQDyAAEA8IAAQPCAAQAAAPQAAMD0AADA8sAAAPLAAUAPAPUADQD1AA0A9' +
  '4APAPeADwD2QAIAAkD5wAJA+0ABwPtAAcD5wAGA+cABgPyAA4D8gAOA+cAEAA9A+AAPQPrAEID9wA5A/cAOQMBAToDAgE6AwcBUAMHAVADAAFK' +
  'AwABSgPuAEoD7ABHA+wARwPlAEQD5QBEA+AABABUAwcBWQMGAVkDAwFUAwMBBQAJAwMBCQMJARQDCQEUAwYBFAMDAQwAQQMOAUQDFgFEAxoBSg' +
  'MaAUoDEgFtAxIBbgMKAV8DCgFfAwkBPwMJAT8DDQE/Aw4BBQDIAw8BwgMOAcIDFwHIAxcByAMVAUYAlwKTAaACkwGgAocBoQKFAagCgwGnApMB' +
  'pgKYAa8CmAGvApcBvwKXAcMCiQHEAoMBxAJuAcUCaQHKAl4B0AJeAdECVAHTAlQB0wJQAdgCUAHYAk8BxgJPAcACOQG3AioBtgIlAbQCHAGrAg' +
  '4BogL2AJ4C6ACeAuQAoALhAKcC3QCuAtEAqgLKAJ0C1QCXAt0AkwLkAJAC8ACPAvoAkQIIAZACCAGSAg4BqgJeAagCgQGjAoEBpQJiAaMCVAGP' +
  'AhIBjgITAY0CDgGKAgMBigL1AIsC6wCOAuIAkgLaAJoC0QCrAsMApwLDAKMCxQCGAsUAeQLNAG4C9gB2AgIBcQIGAWsCCwFsAgwBZAIMAY4CTg' +
  'F0ApgBlwKYAQcAcQIGAWcC9gBzAskAeQLFAGUCxQBXAvkAYAIGAQQAuQPbAbkDuwGeA7sBngPbAQgAvALcAbsCvQGwAr0BsALPAbYCzwG2AtAB' +
  'sALQAbAC3AEEAMgDKgLIAxwCrQMcAq0DKgIIAOACQgLgAkcC4QJHAuECTALpAkwC6QJHAusCRwLrAkICBABKA54CJgOeAiYDqgJKA6oCBQAyAp' +
  'oCIAKmAioCtQIyArQCQwKyAgQAcgKxAmwCrAJqAqwCbQKxAgUARwK3AkACuAJJAr0CTALBAksCvQIDADwCvQI1Ar8CPAK/AgQABwPPAgcDygIE' +
  'A8oCBAPPAgQAhAPVApUD1QKVA8oChAPKAgQAmQP+Ap0D+wKYA/YCmAP9AgMAlQP9ApEDAQOVAwQDBACdAigDogInA6ICIAOcAiADDADbAkAD3A' +
  'I7A84CNQO6AicDtQIkA7ACIwOoAiEDqQIrA7wCNQPJAj8D1AJDA9gCPwM+AKYCsAOqAq4DrAKbA6wCmAOnApYDpgKUA60CiQOyAo4DtQKMA7YC' +
  'jgPEApQD0gKSA9ECjwPKAogDxgKMA8ACiAO8AoIDvwKCA78CewPJAnYDygJoA8wCZQPSAmADyQJcA70CVAOzAksDqQI9A6UCNAOjAiwDnQIsA6' +
  'ICOgOpAkcDsgJSA78CXAOzAlwDswJkA7cCZAO3AmcDswJnA7MCaQOwAnEDpwJxA6cCfwOlAoIDowKNA5wCjQOhAoIDnAKCA50ChAOZAosDmQKS' +
  'A5gCkgOTApIDkwKYA5oCmAOdAqADoQKgA54CmQOlApkDqwKbA6kCqgOmAqoDEwAwA9oDMAPpAzYD6QM2A/gDMAP4AzADCgRXAwoEXQMKBF0DCA' +
  'RdAwIEVwMCBFcD/QNHA/0DRgPrA0YD6QM+A+kDPgPeAz0D3gM9A9sDBQAkA/EDHwP2AxsDAgQkAwIEJAP9Aw4AOgNKBEADTARQA0wEUANIBE4D' +
  'QgRNAz8EUAM2BEEDNQQ3AzQEJwM1BCcDQgQsA0IELwNGBC8DSgQDAEMCQARFAkQERQJABAcA2QK4BNkCsgTZApkEwQKZBMACugTRAroE0QK4BB' +
  'IA0QQZANEECQC/BAkAvAQFALsEAACaBAAAmgQSAJwEEgChBCUApAQsAKYENQC+BDUAugQyALoEKgC7BCcAwgQnAMIEJgDFBCAABgDSA0UA0ANG' +
  'ANADSADSA0gA1ANIANQDRgAiALgEPwC0BFYAoARXAKAEXwCbBF8AmwRiAKMEYgCjBHUApgRyAKoEcgCqBGoApwRmAKYEXACpBFoAtARZALkEVQ' +
  'C9BFQAvQRkAMgEWwDGBFsAxQRSAMsEUADLBFEA0wROANMETADWBEwA2ARLANgEQwDWBEIAzwRDAMgERQDFBEMAxQQ3ALIENwAEAMoDWADEA1gA' +
  'xwNbAMoDWQAFAMsDYADJA10AxQNgAMUDYQDGA2EABwAsBNoALATlADIE5QA7BN8AOwTSADIE0gAyBNoABAADBOUAzQPlAM0D/gADBP4ABQAHBe' +
  'cA+ATnAPgEBwEHBQcBBwUFAQUAdwUUAWgFFAFoBSoBdwUrAXcFFwEHACgEXQEoBFkBKARWARkEVgEZBFkBHwRZAR8EXQEEADYFhQE2BXoBMQV6' +
  'ATEFhQEEAL4EywG+BMYBuQTGAbkEywEEAHwEGwKBBBsCgQQGAnwEBgIEAAcEUAISBFACEgRFAgcERQIFAOYDhALjA4QC4wOPAuYDjwLmA4kCBA' +
  'AzBKsCNASgAjEEoAIxBKsCBAAzBLkCNASuAjEErgIxBLkCAwDgBOsC3ATxAuAE8QIFAD0FNwN4BTcDeAW6Aj0FugI9BfMCBAB0BBgDdAQEA1oE' +
  'BANaBBcDBAAMBRkDEAUcAxAFGAMMBRgDAwAHBSEDBwUjAwkFIwMFACIFggMVBYIDFQWIAyIFiAMiBYQDBAA0BH8DLgR/Ay4EjgM0BI4DBQDVBJ' +
  'ID1QStA+AErAPgBKID4QSSAwMA7wQ3BN8ELQTfBDMEFADzBCIE8wQgBPIEIATrBBgE4wQWBOMEGwTeBBgE3gQZBPAEJQQYBUEEOAVWBDkFVQQw' +
  'BU8EOQVSBDkFUQQQBTcEDQU1BAwFMgT+BCsE9QQkBA0A1QOcBNUDnQTVA7oECQS6BAgEnQT5A50E+QObBPkDiwTlA4sE5QN6BNYDegTUA4IE1A' +
  'OcBAUA2QScBNkEqQTfBKkE3wSmBN8EnAQFAN8ErATZBKwE2ASvBN8ErwTfBK0ECQAGBboEBgW5BAUFuQQFBacE9ASnBOUEqATjBK4E4wS5BOME' +
  'ugQSAF4EugRiBLoEYgS0BGQErgRqBKsEfASrBH8ErQSCBK8EgwSzBIMEugSHBLoEhwSqBIcEqARqBKgEZASqBGAErQRfBLEEXgSxBA==';
const chart = document.getElementById('chart');
const chartSourceHeight = chart.height;
chart.setAttribute('aria-label', fieldNotes
  ? 'North-up map of western Seattle with parkland, a star for home, and recent AIS vessel positions'
  : 'North-up map of western Seattle with parkland and recent AIS vessel positions');
const shore = readChartPaths(chartData.shore);
const chartPaths = {
  shore,
  roads: readChartPaths(chartData.roads),
  depth: readChartPaths(chartData.depth),
  parks: readChartPaths(parkPaths),
  water: waterRings(shore, chart.width, chartSourceHeight),
};
const paintSurvey = () => {
  if (fieldNotes && chart.clientWidth && chart.clientHeight) {
    const height = Math.round(chart.width * chart.clientHeight / chart.clientWidth);
    if (chart.height !== height) chart.height = height;
  }
  drawSurvey(chart, chartPaths, ctx.data.vessels, chartSourceHeight);
};
paintSurvey();
if (document.fonts) {
  Promise.all([document.fonts.load(chartFont(28)), document.fonts.load(chartFont(28, 'bold')),
    document.fonts.load(chartFont(28, 'italic'))]).then(paintSurvey, () => {});
}
