'use client';
/**
 * Peta jalur 3D NYATA (gaya Strava) untuk JagaJalur.
 * Patokan visual & perilaku: patokan-peta-nyata.html. Jangan mendesain ulang.
 * Butuh internet + WebGL. Bila tidak ada, tampilkan `cadangan` (PetaJalurCard, mesin canvas offline).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Map as MLMap, GeoJSONSource, LngLatLike, LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { arah, jalurKm, kmTeks, titikTujuan, type LonLat } from './geo';
import type { PetaNyataData } from './types';

const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const SAT_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
type DemLike = { setupMaplibre: (m: unknown) => void; contourProtocolUrl: (o: unknown) => string };

function adaWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export default function PetaNyata({ data, cadangan }: { data: PetaNyataData; cadangan: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const popEl = useRef<HTMLDivElement>(null);
  const needleEl = useRef<HTMLSpanElement>(null);
  const chipTxt = useRef<HTMLSpanElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const fly = useRef<{ raf: number; last: number; ms: number; b: number | null; k: number }>({ raf: 0, last: 0, ms: 0, b: null, k: -1 });
  const selRef = useRef<string | null>(null);
  const boundsRef = useRef<LngLatBoundsLike | null>(null);

  const [gagal, setGagal] = useState<null | string>(null);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [lapis, setLapis] = useState<'sat' | 'topo'>('sat');
  const [sel, setSel] = useState<string | null>(null);
  const [terbang, setTerbang] = useState(false);
  const [flyIn, setFlyIn] = useState(false);
  const [menuBuka, setMenuBuka] = useState(false);
  const menuEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuBuka) return;
    (menuEl.current?.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus();
    const tutup = () => setMenuBuka(false);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuBuka(false); };
    document.addEventListener('click', tutup); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', tutup); document.removeEventListener('keydown', esc); };
  }, [menuBuka]);

  const J = jalurKm(data.route);
  const TOTAL = J.total;
  const CUT = data.zone.cutKm;
  const OPEN = data.open.km;
  const inZ = (km: number) => CUT != null && km >= CUT - 0.001;
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const awalArah = (arah(data.route[0], data.summit) + 200) % 360;

  const chipDiam = CUT != null
    ? (OPEN != null && data.open.type === 'buka_sampai' ? `Batas dibuka km ${kmTeks(OPEN)} · zona mulai km ${kmTeks(CUT)}` : `Zona mulai km ${kmTeks(CUT)}`)
    : 'Rekomendasi tanpa jarak · zona tidak dihitung';

  function buildPoisGeoJson(selectedId: string | null) {
    const firstInZoneIdx = CUT != null ? data.pois.findIndex((p) => inZ(p.km)) : -1;
    return {
      type: 'FeatureCollection' as const,
      features: data.pois.map((p, idx) => {
        const isGate = p.kind === 'gate' || idx === 0;
        const isTop = p.kind === 'top' || idx === data.pois.length - 1;
        const isOpenEnd = !isGate && !isTop && OPEN != null && Math.abs(p.km - OPEN) < 0.01;
        const isFirstZone = !isGate && !isTop && idx === firstInZoneIdx;
        const prio = isGate ? 0 : isTop ? 1 : isOpenEnd ? 2 : isFirstZone ? 3 : 4;
        return {
          type: 'Feature' as const,
          properties: {
            id: p.id,
            name: p.name,
            km: p.km,
            inZ: inZ(p.km),
            prio,
            sel: p.id === selectedId,
          },
          geometry: { type: 'Point' as const, coordinates: p.at },
        };
      }),
    };
  }

  // ---------- pasang peta (sekali per gerbang)
  useEffect(() => {
    if (!adaWebGL()) { setGagal('webgl'); return; }
    if (typeof navigator !== 'undefined' && !navigator.onLine) { setGagal('offline'); return; }
    let batal = false; let map: MLMap | null = null;
    (async () => {
      const maplibregl = (await import('maplibre-gl')).default;
      let dem: DemLike | null = null;
      try { const mc = (await import('maplibre-contour')).default as unknown as { DemSource: new (o: unknown) => DemLike }; const d = new mc.DemSource({ url: DEM_URL, encoding: 'terrarium', maxzoom: 13, worker: true }); d.setupMaplibre(maplibregl); dem = d; } catch { dem = null; }
      if (batal || !mapEl.current) return;
      const b = data.route.reduce((bb, p) => bb.extend(p as LngLatLike), new maplibregl.LngLatBounds(data.route[0], data.route[0]));
      boundsRef.current = b;
      map = new maplibregl.Map({ container: mapEl.current, style: STYLE_URL, bounds: b, fitBoundsOptions: { padding: 60 }, pitch: 60, bearing: awalArah, maxPitch: 80, attributionControl: false });
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      const tutupAtrib = () => { const el = map?.getContainer().querySelector('.maplibregl-ctrl-attrib'); if (el) { el.classList.remove('maplibregl-compact-show'); el.removeAttribute('open'); } };
      map.once('load', tutupAtrib); map.once('idle', tutupAtrib);
      mapRef.current = map;
      let dimuat = false;
      let tileErrors = 0;
      const gagalTotal = () => {
        // Release the WebGL context and listeners before the component unmounts,
        // otherwise a single bad tile leaks a whole MapLibre instance.
        try { map?.remove(); } catch { /* already gone */ }
        mapRef.current = null;
        setGagal('jaringan');
      };
      const tunda = setTimeout(() => { if (!dimuat) gagalTotal(); }, 12000);
      map.on('error', () => {
        if (dimuat) return;
        tileErrors += 1;
        // One 404 tile is not a broken map; three in a row is.
        if (tileErrors >= 3) { clearTimeout(tunda); gagalTotal(); }
      });
      map.on('load', () => {
        dimuat = true; clearTimeout(tunda); if (!map) return;
        const firstSym = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
        map.addSource('dem', { type: 'raster-dem', tiles: [DEM_URL], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'Ketinggian: Terrain Tiles (AWS Open Data, Mapzen)' });
        map.addSource('hs', { type: 'raster-dem', tiles: [DEM_URL], encoding: 'terrarium', tileSize: 256, maxzoom: 13 });
        map.addSource('sat', { type: 'raster', tiles: [SAT_URL], tileSize: 256, maxzoom: 14, attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless – s2maps.eu</a> oleh EOX IT Services GmbH (data Copernicus Sentinel 2016)' });
        map.addLayer({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.05, 'raster-contrast': 0.08 } }, firstSym);
        map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hs', paint: { 'hillshade-exaggeration': 0.15, 'hillshade-shadow-color': '#24302A', 'hillshade-highlight-color': '#FFFFFF' } }, firstSym);
        if (dem) {
          map.addSource('contours', { type: 'vector', tiles: [dem.contourProtocolUrl({ thresholds: { 11: [200, 1000], 12: [100, 500], 13: [50, 250], 14: [20, 100] }, elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours' })], maxzoom: 15 });
          map.addLayer({ id: 'contour', type: 'line', source: 'contours', 'source-layer': 'contours', layout: { visibility: 'none' }, paint: { 'line-color': 'rgba(120,84,40,0.55)', 'line-width': ['match', ['get', 'level'], 1, 1.1, 0.5] } }, firstSym);
          map.addLayer({ id: 'contour-lbl', type: 'symbol', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0],
            layout: { visibility: 'none', 'symbol-placement': 'line', 'text-size': 10, 'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' m'], 'text-font': ['Noto Sans Regular'] },
            paint: { 'text-color': 'rgba(110,74,30,0.9)', 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1.2 } });
        }
        map.setTerrain({ source: 'dem', exaggeration: 1.35 });
        try { map.setSky({ 'sky-color': '#9FB6C8', 'horizon-color': '#DCE3E6', 'fog-color': '#DCE3E6', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.25 }); } catch { /* versi lama */ }
        const line = (c: LonLat[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });
        const poly = (c: LonLat[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [c] } });
        if (data.zone.sector) { const s = data.zone.sector; const ring: LonLat[] = [data.summit]; for (let a = s.fromDeg; a <= s.toDeg; a += 3) ring.push(titikTujuan(data.summit, s.km, a)); ring.push(data.summit);
          map.addSource('sector', { type: 'geojson', data: poly(ring) });
          map.addLayer({ id: 'sector-fill', type: 'fill', source: 'sector', paint: { 'fill-color': '#FF5A4E', 'fill-opacity': 0.1 } });
          map.addLayer({ id: 'sector-line', type: 'line', source: 'sector', paint: { 'line-color': '#FF8077', 'line-width': 1.5, 'line-dasharray': [3, 2.5] } }); }
        if (data.zone.radiusKm) { const ring: LonLat[] = []; for (let a = 0; a <= 360; a += 3) ring.push(titikTujuan(data.summit, data.zone.radiusKm, a));
          map.addSource('zone', { type: 'geojson', data: poly(ring) });
          map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zone', paint: { 'fill-color': '#FF4B3E', 'fill-opacity': 0.22 } });
          map.addLayer({ id: 'zone-line', type: 'line', source: 'zone', paint: { 'line-color': '#FF7A70', 'line-width': 2.2 } }); }
        const kms = []; for (let k = 1; k < TOTAL; k++) kms.push({ type: 'Feature' as const, properties: { k }, geometry: { type: 'Point' as const, coordinates: J.at(k) } });
        map.addSource('trail', { type: 'geojson', data: line(data.route) });
        map.addSource('open', { type: 'geojson', data: line(OPEN != null ? J.slice(0, OPEN) : []) });
        map.addSource('cut', { type: 'geojson', data: line(CUT != null ? J.slice(CUT, TOTAL) : []) });
        map.addSource('kms', { type: 'geojson', data: { type: 'FeatureCollection', features: kms } });
        map.addSource('me', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        const L = { 'line-join': 'round' as const, 'line-cap': 'round' as const };
        map.addLayer({ id: 'trail-case', type: 'line', source: 'trail', layout: L, paint: { 'line-color': 'rgba(10,14,12,0.6)', 'line-width': 8 } });
        map.addLayer({ id: 'trail-rest', type: 'line', source: 'trail', layout: L, paint: { 'line-color': '#F3F5F1', 'line-width': 3, 'line-dasharray': [2, 2] } });
        map.addLayer({ id: 'open-glow', type: 'line', source: 'open', layout: L, paint: { 'line-color': '#5FE3D2', 'line-width': 12, 'line-blur': 8, 'line-opacity': 0.7 } });
        map.addLayer({ id: 'open-line', type: 'line', source: 'open', layout: L, paint: { 'line-color': '#8BEFE2', 'line-width': 4.5 } });
        map.addLayer({ id: 'cut-glow', type: 'line', source: 'cut', layout: L, paint: { 'line-color': '#FF4B3E', 'line-width': 12, 'line-blur': 8, 'line-opacity': 0.7 } });
        map.addLayer({ id: 'cut-line', type: 'line', source: 'cut', layout: L, paint: { 'line-color': '#FF5A4E', 'line-width': 4.5 } });
        map.addLayer({ id: 'kms', type: 'circle', source: 'kms', paint: { 'circle-radius': 3, 'circle-color': '#FFFFFF', 'circle-stroke-color': 'rgba(10,14,12,0.7)', 'circle-stroke-width': 1.5 } });
        map.addLayer({ id: 'me-halo', type: 'circle', source: 'me', paint: { 'circle-radius': 14, 'circle-color': ['case', ['get', 'z'], 'rgba(255,75,62,0.3)', 'rgba(95,227,210,0.35)'] } });
        map.addLayer({ id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 6, 'circle-color': '#FFFFFF', 'circle-stroke-width': 3, 'circle-stroke-color': ['case', ['get', 'z'], '#FF5A4E', '#0F6B70'] } });
        map.addSource('pois', { type: 'geojson', data: buildPoisGeoJson(selRef.current) });
        map.addLayer({
          id: 'pois-dot-minor',
          type: 'circle',
          source: 'pois',
          filter: ['==', ['get', 'prio'], 4],
          paint: {
            'circle-radius': ['case', ['get', 'sel'], 7, 5],
            'circle-color': ['case', ['get', 'sel'], '#FFFFFF', 'rgba(22,28,25,0.85)'],
            'circle-stroke-width': 2,
            'circle-stroke-color': ['case', ['get', 'inZ'], '#FF6B60', '#FFFFFF'],
          },
        });
        map.addLayer({
          id: 'pois-dot-major',
          type: 'circle',
          source: 'pois',
          filter: ['<', ['get', 'prio'], 4],
          paint: {
            'circle-radius': ['case', ['get', 'sel'], 11, 8.5],
            'circle-color': ['case', ['get', 'sel'], '#FFFFFF', 'rgba(22,28,25,0.88)'],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': ['case', ['get', 'inZ'], '#FF6B60', '#FFFFFF'],
          },
        });
        map.addLayer({
          id: 'pois-label',
          type: 'symbol',
          source: 'pois',
          layout: {
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['case', ['<', ['get', 'prio'], 4], 13, 11.5],
            'text-allow-overlap': false,
            'text-optional': true,
            'icon-allow-overlap': true,
            'symbol-sort-key': ['get', 'prio'],
            'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
            'text-radial-offset': 1.2,
          },
          paint: {
            'text-color': '#FFFFFF',
            'text-halo-color': 'rgba(16,22,19,0.9)',
            'text-halo-width': 1.8,
          },
        });
        const poiLayerIds = ['pois-dot-major', 'pois-dot-minor', 'pois-label'];
        poiLayerIds.forEach((lid) => {
          map!.on('click', lid, (e) => {
            const feat = e.features?.[0];
            const id = feat?.properties?.id ? String(feat.properties.id) : null;
            if (!id) return;
            e.originalEvent.stopPropagation();
            setSel((cur) => (cur === id ? null : id));
          });
          map!.on('mouseenter', lid, () => { map!.getCanvas().style.cursor = 'pointer'; });
          map!.on('mouseleave', lid, () => { map!.getCanvas().style.cursor = ''; });
        });
        terapkanLapis(map, 'sat');
      });
      map.on('move', () => {
        if (!map) return;
        if (needleEl.current) needleEl.current.style.transform = `rotate(${-map.getBearing()}deg)`;
        posisiKartu();
      });
      const henti = () => { if (fly.current.raf > 0) hentikanTerbang(); };
      ['mousedown', 'touchstart', 'wheel'].forEach((ev) => map!.getCanvas().addEventListener(ev, henti, { passive: true }));
    })();
    return () => { batal = true; cancelAnimationFrame(fly.current.raf); map?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.key]);

  // ---------- data berubah tanpa ganti gerbang (keputusan / VAR baru)
  useEffect(() => {
    const map = mapRef.current; if (!map || !map.isStyleLoaded()) return;
    const set = (id: string, c: LonLat[]) => (map.getSource(id) as GeoJSONSource | undefined)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } });
    set('open', OPEN != null ? J.slice(0, OPEN) : []); set('cut', CUT != null ? J.slice(CUT, TOTAL) : []);
    (map.getSource('pois') as GeoJSONSource | undefined)?.setData(buildPoisGeoJson(selRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [OPEN, CUT]);

  function terapkanLapis(map: MLMap, k: 'sat' | 'topo') {
    if (!map.getLayer('sat')) return;
    map.setLayoutProperty('sat', 'visibility', k === 'sat' ? 'visible' : 'none');
    map.setPaintProperty('hillshade', 'hillshade-exaggeration', k === 'sat' ? 0.15 : 0.5);
    ['contour', 'contour-lbl'].forEach((id) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', k === 'topo' ? 'visible' : 'none'); });
  }
  useEffect(() => { if (mapRef.current) terapkanLapis(mapRef.current, lapis); }, [lapis]);

  // ---------- pin terpilih + kartu
  useEffect(() => {
    selRef.current = sel;
    const map = mapRef.current;
    if (map && map.isStyleLoaded()) {
      (map.getSource('pois') as GeoJSONSource | undefined)?.setData(buildPoisGeoJson(sel));
    }
    posisiKartu();
  }, [sel]);
  function posisiKartu() {
    const map = mapRef.current, pop = popEl.current, id = selRef.current; if (!map || !pop || !id) return;
    const x = data.pois.find((p) => p.id === id); if (!x) return;
    const pt = map.project(x.at as LngLatLike); const w = map.getContainer().clientWidth, h = map.getContainer().clientHeight; const kiri = pt.x > w * 0.55;
    pop.classList.toggle('l', kiri); pop.classList.toggle('r', !kiri);
    pop.style.left = `${kiri ? pt.x - 26 : pt.x + 26}px`; pop.style.top = `${Math.max(8, Math.min(h - 190, pt.y - 60))}px`;
  }

  // ---------- Telusuri jalur
  function hentikanTerbang() {
    cancelAnimationFrame(fly.current.raf); fly.current.raf = 0; setTerbang(false); setFlyIn(false);
    (mapRef.current?.getSource('me') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
  }
  function langkah(ts: number) {
    const map = mapRef.current; if (!map) return; const f = fly.current;
    const dt = f.last ? Math.min(50, ts - f.last) : 0; f.last = ts;
    f.ms += dt;
    const p = Math.min(1, f.ms / (reduced ? 1 : 15000)); const km = p * TOTAL;
    const here = J.at(km), ahead = J.at(Math.min(TOTAL, km + 0.9));
    const b = arah(here, km < TOTAL - 0.05 ? ahead : data.summit);
    if (![b, here[0], here[1]].every(Number.isFinite)) { f.raf = requestAnimationFrame(langkah); return; }
    if (f.b == null) f.b = b; const dB = ((b - f.b + 540) % 360) - 180; f.b = (f.b + dB * 0.04 + 360) % 360;
    map.jumpTo({ center: here, bearing: f.b, pitch: 62 });
    const z = inZ(km);
    if (p >= 1 || Math.abs(km - f.k) > 0.02) { f.k = km;
      (map.getSource('me') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { z }, geometry: { type: 'Point', coordinates: here } }] });
      if (chipTxt.current) { chipTxt.current.textContent = `km ${kmTeks(km)} · ${CUT == null ? 'zona tidak dihitung' : z ? 'di dalam zona rekomendasi' : 'di luar zona rekomendasi'}`; chipTxt.current.className = z ? 'in' : ''; } }
    if (p < 1) f.raf = requestAnimationFrame(langkah); else { f.raf = -1; setTimeout(hentikanTerbang, 1500); }
  }
  function tombolTerbang() {
    const map = mapRef.current; if (!map) return;
    if (terbang) { hentikanTerbang(); keAwal(60, awalArah); return; }
    setSel(null); setTerbang(true); setFlyIn(true); fly.current = { raf: 0, last: 0, ms: 0, b: null, k: -1 };
    map.flyTo({ center: data.route[0], zoom: 13.4, pitch: 62, bearing: arah(data.route[0], J.at(0.9)), duration: reduced ? 0 : 1800, essential: true });
    map.once('idle', () => { if (fly.current.raf === 0) fly.current.raf = requestAnimationFrame(langkah); });
  }
  function keAwal(pitch: number, bearing: number) {
    const map = mapRef.current; if (!map || !boundsRef.current) return;
    map.fitBounds(boundsRef.current, { padding: 60, pitch, bearing, duration: reduced ? 0 : 900 });
  }
  function aksi(a: 'reset' | 'rot' | 'in' | 'out') {
    const map = mapRef.current; if (!map) return; if (terbang) hentikanTerbang(); const dur = reduced ? 0 : 400;
    if (a === 'in') map.zoomIn({ duration: dur }); else if (a === 'out') map.zoomOut({ duration: dur });
    else if (a === 'rot') map.rotateTo(map.getBearing() + 45, { duration: dur });
    else { setSel(null); keAwal(mode === '3d' ? 60 : 0, mode === '3d' ? awalArah : 0); }
  }
  function gantiMode(m: '3d' | '2d') {
    if (terbang) hentikanTerbang(); setMode(m);
    mapRef.current?.easeTo({ pitch: m === '3d' ? 60 : 0, bearing: m === '3d' ? awalArah : 0, duration: reduced ? 0 : 900 });
  }

  if (gagal) return <>{cadangan}</>;

  const x = data.pois.find((p) => p.id === sel);
  const W = (k: number) => Math.max(0, Math.min(200, (k / TOTAL) * 200));
  return (
    <div className="pj-wrap" ref={wrap}>
      <div className="pj-stage pjn-stage">
        <div ref={mapEl} className="pjn-map" role="region" aria-label={data.aria} />
        <div className="pj-head" aria-hidden="true"><b>{data.title}</b><span>{data.subtitle}</span></div>
        <button type="button" className="pj-lyr" aria-haspopup="true" aria-expanded={menuBuka} aria-controls="pj-lyrmenu" aria-label={`Lapisan peta: ${lapis === 'sat' ? 'Satelit' : 'Topo'}`} onClick={(e) => { e.stopPropagation(); setMenuBuka((v) => !v); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>
        </button>
        {menuBuka && (
          <div className="pj-lyrmenu" id="pj-lyrmenu" role="menu" aria-label="Lapisan peta" ref={menuEl} onClick={(e) => e.stopPropagation()}>
            {([['sat', 'Satelit'], ['topo', 'Topo']] as const).map(([k, t]) => (
              <button key={k} type="button" role="menuitemradio" aria-checked={lapis === k} onClick={() => { setLapis(k); setMenuBuka(false); }}>
                <span className={'sw ' + k} aria-hidden="true" />{t}<svg className="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
              </button>
            ))}
          </div>
        )}
        <div className="pj-ctl">
          <button type="button" className={'pj-mode' + (mode === '3d' ? ' on' : '')} aria-pressed={mode === '3d'} aria-label={mode === '3d' ? 'Tampilan 3D aktif, ketuk untuk 2D' : 'Tampilan 2D aktif, ketuk untuk 3D'} onClick={() => gantiMode(mode === '3d' ? '2d' : '3d')}>{mode === '3d' ? '3D' : '2D'}</button>
          <button type="button" onClick={() => aksi('reset')} aria-label="Kembalikan tampilan"><span className="pj-needle" ref={needleEl} aria-hidden="true" /></button>
          <button type="button" onClick={() => aksi('rot')} aria-label="Putar 45 derajat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" /></svg></button>
          <button type="button" onClick={() => aksi('in')} aria-label="Perbesar">+</button>
          <button type="button" onClick={() => aksi('out')} aria-label="Perkecil">−</button>
        </div>
        {mode === '3d' && (
          <button type="button" className="pj-fly" aria-pressed={terbang} onClick={tombolTerbang}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={terbang ? 'M6 6h12v12H6z' : 'M7 4v16l13-8z'} /></svg><span>{terbang ? 'Hentikan' : 'Telusuri jalur'}</span>
          </button>
        )}
        <div className={'pj-chip' + (flyIn ? ' fly' : '')} role={flyIn ? 'status' : undefined}>
          <i className={CUT != null ? '' : 'n'} /><span ref={chipTxt}>{flyIn ? '' : chipDiam}</span>
        </div>
        {x && (
          <div className="pj-pop r" ref={(el) => { popEl.current = el; posisiKartu(); }} role="status">
            <div className="t"><b>{x.name}</b><span className={'pj-tag ' + (CUT == null ? 'na' : inZ(x.km) ? 'in' : 'out')}><i /><em>{CUT == null ? 'Zona tidak dihitung' : inZ(x.km) ? 'Di dalam zona' : 'Di luar zona'}</em></span></div>
            <dl>
              <div><dt>Dari gerbang</dt><dd>km {kmTeks(x.km)}</dd></div>
              <div><dt>Keputusan</dt><dd>{!data.open.type ? 'Belum diputuskan' : OPEN == null ? 'Gerbang ditutup' : Math.abs(x.km - OPEN) < 0.01 && data.open.type === 'buka_sampai' ? 'Batas dibuka' : x.km <= OPEN ? 'Di bagian dibuka' : 'Di luar bagian dibuka'}</dd></div>
            </dl>
            <svg className="pj-mini" viewBox="0 0 200 16" aria-hidden="true">
              <rect x="0" y="6" width="200" height="4" rx="2" fill="#DCE3DF" />
              <rect x="0" y="6" width={OPEN == null ? 0 : W(OPEN)} height="4" rx="2" fill="#0F6B70" />
              <rect x={CUT == null ? 0 : W(CUT)} y="6" width={CUT == null ? 0 : 200 - W(CUT)} height="4" rx="2" fill="#BE2E28" />
              <circle cx={Math.max(6, Math.min(194, W(x.km)))} cy="8" r="5.5" fill="#fff" stroke="#1C2A33" strokeWidth="2.5" />
            </svg>
            <button type="button" className="x" aria-label="Tutup keterangan" onClick={() => setSel(null)}>×</button>
          </div>
        )}
      </div>
      <div className="pj-foot">
        <ul className="pj-key" aria-label="Keterangan peta">
          <li><i className="k-open" aria-hidden="true" />Dibuka</li>
          <li><i className="k-rest" aria-hidden="true" />Belum dibuka</li>
          <li><i className="k-cut" aria-hidden="true" />Di zona</li>
          {data.zone.radiusKm != null && <li><i className="k-zone" aria-hidden="true" />Zona {String(data.zone.radiusKm).replace('.', ',')} km</li>}
          {data.zone.sector && <li><i className="k-sec" aria-hidden="true" />Sektor, perkiraan</li>}
        </ul>
        <p className="pj-src">Jalur: OpenStreetMap, bukan jalur resmi · Citra: EOX Sentinel-2 2016 · Medan: AWS Terrain Tiles</p>
      </div>
    </div>
  );
}
