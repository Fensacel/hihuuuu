/**
 * SpatialMap3D — MapLibre GL JS 3D White-Clay Styling, 60fps Distance-Based PP Bus Engine,
 * Zoom LOD (>= 13.8), Viewport Culling (+10%), Multi-Leg Detour Rendering & Pause/Resume GPU Guard.
 */

import { store, escapeHtml } from "../store.js";
import { TJ_HUBS } from "../data/mockTjData.js";
import {
  buildCumulativeDistances,
  ensureOppositeDirections,
  projectStopDistances,
  sampleAlongPolyline,
  shortestAngleDelta,
} from "../engines/geoPolyline.js";
import {
  checkGeofenceProximity,
  computeDelayMinutes,
  formatClockOffset,
  getMotionStatusLabel,
  snapCoordinateToRoute,
} from "../engines/liveGpsEngine.js";
import { getActiveIncidents } from "../engines/hypeEngine.js";

const BUS_VISIBLE_MIN_ZOOM = 13.8;
const MIN_HEADWAY_METERS = 500;

export class SpatialMap3D {
  constructor(containerId, callbacks = {}) {
    this.containerId = containerId;
    this.callbacks = callbacks;
    this.map = null;
    this.styleReady = false;
    this.paused = false;
    this.rafId = null;
    this.lastFrameTs = 0;
    this.lastTelemetrySyncTs = 0;

    // Preprocessed corridor geometry & 60fps mutable bus fleet
    this.routeGeos = new Map();
    this.buses = [];
    this.busMarkers = new Map();
    this.incidentMarkers = [];
    this.itineraryMarkers = [];
    this.watchId = null;

    this._initGeometryAndFleet();
    this._initMap();
    this._bindStoreSubscriptions();
  }

  _initGeometryAndFleet() {
    const { corridors } = store.getState();
    for (const cor of corridors) {
      const { outbound, inbound } = ensureOppositeDirections(
        cor.outboundCoordinates,
        cor.inboundCoordinates
      );
      const outCum = buildCumulativeDistances(outbound);
      const inCum = buildCumulativeDistances(inbound);
      const totalM = outCum[outCum.length - 1] || 1000;
      const outStops = projectStopDistances(cor.stops, outbound, outCum);
      const inStops = projectStopDistances([...cor.stops].reverse(), inbound, inCum);

      this.routeGeos.set(cor.code, {
        corridor: cor,
        outbound,
        inbound,
        outCum,
        inCum,
        totalM,
        outStops,
        inStops,
        laneOffsetMeters: cor.isDualTrackGeometry ? 0 : 6,
      });

      // Spawn 4 buses per corridor: 50% outbound, 50% inbound, guaranteed >= 500m headway
      const fleet = cor.busFleet || [`TJ-${cor.code}01`, `TJ-${cor.code}02`, `TJ-${cor.code}03`, `TJ-${cor.code}04`];
      fleet.forEach((busCode, idx) => {
        const direction = idx % 2 === 0 ? "outbound" : "inbound";
        const slotIndex = Math.floor(idx / 2);
        const spacing = Math.max(MIN_HEADWAY_METERS + 250, totalM / 2);
        const startDist = (slotIndex * spacing + (idx * 220)) % totalM;
        const coords = direction === "outbound" ? outbound : inbound;
        const cum = direction === "outbound" ? outCum : inCum;
        const sample = sampleAlongPolyline(
          coords,
          cum,
          startDist,
          18,
          cor.isDualTrackGeometry ? 0 : 6
        );

        this.buses.push({
          id: `${cor.code}-${busCode}`,
          busCode,
          corridorCode: cor.code,
          direction,
          distanceMeters: startDist,
          speedKmh: cor.baseSpeedKmh,
          coord: sample.coord,
          bearing: sample.bearing,
          liveGpsPassengers: 0,
          isLiveGps: false,
          customCoord: null,
        });
      });
    }
  }

  _initMap() {
    if (!window.maplibregl) return;
    this.map = new window.maplibregl.Map({
      container: this.containerId,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [106.8230, -6.2080],
      zoom: 13.8,
      pitch: 52,
      bearing: -15,
      antialias: true,
      attributionControl: true,
    });

    this.map.on("load", () => {
      this.styleReady = true;
      this._applyWhiteClayStyle();
      this._addCorridorLayers();
      this._addItineraryLayers();
      this._createBusMarkers();
      this.refreshIncidentPins();
      this.refreshItineraryVisuals();
      this._startAnimationLoop();
    });

    this.map.on("zoom", () => {
      if (!this.map) return;
      store.setState({ mapZoom: this.map.getZoom() });
      this._updateZoomLodPill();
    });

    this.map.on("rotate", () => {
      this._syncBusMarkerRotationsOnly();
    });

    this.map.on("dragstart", () => {
      const s = store.getState();
      if (s.selectedBusId && s.autoFollowBus) {
        store.setState({ autoFollowBus: false });
      }
    });
  }

  _isReady() {
    return Boolean(this.map && this.styleReady && this.map.isStyleLoaded());
  }

  _applyWhiteClayStyle() {
    if (!this._isReady()) return;
    try {
      const layers = this.map.getStyle()?.layers || [];
      for (const layer of layers) {
        if (layer.type === "background") {
          this.map.setPaintProperty(layer.id, "background-color", "#F4F4F5");
        } else if (layer.id.includes("water") && layer.type === "fill") {
          this.map.setPaintProperty(layer.id, "fill-color", "#E4E4E7");
        } else if (
          (layer.id.includes("park") || layer.id.includes("landuse") || layer.id.includes("landcover")) &&
          layer.type === "fill"
        ) {
          this.map.setPaintProperty(layer.id, "fill-color", "#EFEFF1");
        }
      }

      // Add 3D White-Clay Building Extrusion Layer if vector source exists
      const sources = this.map.getStyle()?.sources || {};
      const vectorSourceName = Object.keys(sources).find(
        (k) => sources[k].type === "vector"
      );
      if (vectorSourceName && !this.map.getLayer("tj-3d-buildings")) {
        const labelLayerId = layers.find(
          (l) => l.type === "symbol" && l.layout && l.layout["text-field"]
        )?.id;
        this.map.addLayer(
          {
            id: "tj-3d-buildings",
            source: vectorSourceName,
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 13,
            paint: {
              "fill-extrusion-color": "#FFFFFF",
              "fill-extrusion-height": [
                "coalesce",
                ["get", "render_height"],
                ["get", "height"],
                14,
              ],
              "fill-extrusion-base": [
                "coalesce",
                ["get", "render_min_height"],
                0,
              ],
              "fill-extrusion-opacity": 0.85,
            },
          },
          labelLayerId
        );
      }
    } catch {
      // Ignore optional style layer mismatch on fallback tiles
    }
  }

  _addCorridorLayers() {
    if (!this._isReady()) return;
    try {
      const features = [];
      for (const [code, geo] of this.routeGeos.entries()) {
        features.push({
          type: "Feature",
          properties: { code, name: geo.corridor.name },
          geometry: { type: "LineString", coordinates: geo.outbound },
        });
      }

      this.map.addSource("tj-corridors-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      });

      // Base soft monochrome casing
      this.map.addLayer({
        id: "tj-corridors-casing",
        type: "line",
        source: "tj-corridors-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#FFFFFF",
          "line-width": 6,
          "line-opacity": 0.9,
        },
      });

      // Base monochrome corridor lines
      this.map.addLayer({
        id: "tj-corridors-line",
        type: "line",
        source: "tj-corridors-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#71717A",
          "line-width": 3,
          "line-opacity": 0.72,
        },
      });

      // Highlighted active corridor line (strict pure black #09090B)
      this.map.addLayer({
        id: "tj-corridors-active",
        type: "line",
        source: "tj-corridors-src",
        filter: ["==", ["get", "code"], "__none__"],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#09090B",
          "line-width": 5,
          "line-opacity": 0.98,
        },
      });

      // Interactive pointer & click on corridor lines (Route-Triggered Activation)
      this.map.on("mouseenter", "tj-corridors-line", () => {
        if (this.map) this.map.getCanvas().style.cursor = "pointer";
      });
      this.map.on("mouseleave", "tj-corridors-line", () => {
        if (this.map) this.map.getCanvas().style.cursor = "";
      });
      this.map.on("click", "tj-corridors-line", (e) => {
        const code = e.features?.[0]?.properties?.code;
        if (code) {
          this.selectCorridor(code);
        }
      });
    } catch {
      // Defensive guard
    }
  }

  _addItineraryLayers() {
    if (!this._isReady()) return;
    try {
      const empty = { type: "FeatureCollection", features: [] };
      this.map.addSource("tj-itinerary-leg1-src", { type: "geojson", data: empty });
      this.map.addSource("tj-itinerary-leg2-src", { type: "geojson", data: empty });

      // Leg 1: Solid Black (5px) with White Casing (9px)
      this.map.addLayer({
        id: "tj-itinerary-leg1-casing",
        type: "line",
        source: "tj-itinerary-leg1-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.98 },
      });
      this.map.addLayer({
        id: "tj-itinerary-leg1-line",
        type: "line",
        source: "tj-itinerary-leg1-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#09090B", "line-width": 5, "line-opacity": 1 },
      });

      // Leg 2 / 3: Dashed Black ([2.5, 1.5]) with White Casing
      this.map.addLayer({
        id: "tj-itinerary-leg2-casing",
        type: "line",
        source: "tj-itinerary-leg2-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.95 },
      });
      this.map.addLayer({
        id: "tj-itinerary-leg2-line",
        type: "line",
        source: "tj-itinerary-leg2-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#18181B",
          "line-width": 4.5,
          "line-dasharray": [2.5, 1.5],
          "line-opacity": 0.96,
        },
      });
    } catch {
      // Defensive guard
    }
  }

  _createBusMarkers() {
    if (!this.map) return;
    for (const bus of this.buses) {
      const el = document.createElement("div");
      el.className = "tj-bus-marker";
      el.style.display = "none";
      el.innerHTML = `
        <div class="tj-selection-ring hidden"></div>
        <div class="tj-bus-body"></div>
        <div class="tj-bus-badge">${escapeHtml(bus.corridorCode)}</div>
      `;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectBus(bus.id);
      });

      const marker = new window.maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat(bus.coord)
        .addTo(this.map);

      this.busMarkers.set(bus.id, {
        marker,
        el,
        bodyEl: el.querySelector(".tj-bus-body"),
        ringEl: el.querySelector(".tj-selection-ring"),
      });
    }
  }

  _bindStoreSubscriptions() {
    store.subscribe(["selectedCorridorCode", "showAllBuses"], () => {
      this._refreshCorridorHighlight();
      this._updateZoomLodPill();
    });

    store.subscribe(["threads"], () => {
      this.refreshIncidentPins();
    });

    store.subscribe(["activeItinerary", "sheetSnap"], () => {
      this.refreshItineraryVisuals();
    });

    store.subscribe(["selectedBusId"], () => {
      this._syncSelectionRings();
      const s = store.getState();
      const backBtn = document.getElementById("bus-back-btn");
      if (backBtn) backBtn.classList.toggle("hidden", !s.selectedBusId);
    });
  }

  _refreshCorridorHighlight() {
    if (!this._isReady()) return;
    if (
      !this.map.getLayer("tj-corridors-active") ||
      !this.map.getLayer("tj-corridors-line")
    ) {
      return;
    }
    const { selectedCorridorCode } = store.getState();
    try {
      this.map.setFilter(
        "tj-corridors-active",
        selectedCorridorCode
          ? ["==", ["get", "code"], selectedCorridorCode]
          : ["==", ["get", "code"], "__none__"]
      );
      this.map.setPaintProperty(
        "tj-corridors-line",
        "line-opacity",
        selectedCorridorCode ? 0.25 : 0.72
      );
    } catch {
      // Defensive guard
    }
  }

  _syncSelectionRings() {
    const { selectedBusId } = store.getState();
    for (const [id, entry] of this.busMarkers.entries()) {
      const isSel = id === selectedBusId;
      entry.el.classList.toggle("is-selected", isSel);
      entry.ringEl.classList.toggle("hidden", !isSel);
    }
  }

  _updateZoomLodPill() {
    const pill = document.getElementById("zoom-lod-pill");
    if (!pill || !this.map) return;
    const s = store.getState();
    const wantsBuses = Boolean(s.selectedCorridorCode || s.showAllBuses || s.selectedBusId);
    const tooFar = this.map.getZoom() < BUS_VISIBLE_MIN_ZOOM;
    pill.classList.toggle("hidden", !(wantsBuses && tooFar));
  }

  _getDynamicBottomPadding() {
    const isDesktop = window.innerWidth >= 768;
    if (isDesktop) return 60;
    const snap = store.getState().sheetSnap;
    const vh = window.innerHeight || 844;
    if (snap === "full") return Math.round(vh * 0.55);
    if (snap === "peek") return Math.round(vh * 0.22);
    return Math.round(vh * 0.54);
  }

  selectCorridor(code) {
    const geo = this.routeGeos.get(code);
    store.setState({
      selectedCorridorCode: code,
      selectedBusId: null,
      selectedBusTelemetry: null,
      detourOpen: false,
      activeTab: "routes",
    });

    if (geo && this.map) {
      const mid = geo.outbound[Math.floor(geo.outbound.length / 2)];
      this.map.flyTo({
        center: mid,
        zoom: 15.0,
        pitch: store.getState().is3D ? 55 : 0,
        duration: 800,
      });
    }
  }

  selectBus(busId) {
    const bus = this.buses.find((b) => b.id === busId);
    if (!bus) return;
    store.setState({
      selectedBusId: busId,
      selectedCorridorCode: bus.corridorCode,
      autoFollowBus: true,
      geofenceTriggered: false,
    });
    this._syncSelectedBusTelemetryNow();
    if (this.map) {
      this.map.flyTo({
        center: bus.coord,
        zoom: Math.max(15.2, this.map.getZoom()),
        pitch: store.getState().is3D ? 56 : 0,
        duration: 650,
      });
    }
  }

  focusBusCurrentPosition() {
    const { selectedBusId } = store.getState();
    const bus = this.buses.find((b) => b.id === selectedBusId);
    if (!bus || !this.map) return;
    store.setState({ autoFollowBus: true });
    this.map.flyTo({
      center: bus.coord,
      zoom: Math.max(15.2, this.map.getZoom()),
      duration: 500,
    });
  }

  focusHub(hubId) {
    const hub = TJ_HUBS[hubId];
    if (!hub || !this.map) return;
    this.map.flyTo({
      center: hub.coord,
      zoom: 15.2,
      pitch: store.getState().is3D ? 54 : 0,
      duration: 700,
    });
  }

  refreshIncidentPins() {
    for (const m of this.incidentMarkers) m.remove();
    this.incidentMarkers = [];
    if (!this.map) return;

    const active = getActiveIncidents(store.getState().threads);
    for (const thr of active) {
      const hub = TJ_HUBS[thr.hubId];
      if (!hub) continue;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "tj-incident-pin";
      el.innerHTML = `
        <span class="relative flex h-2 w-2">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-85"></span>
          <span class="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
        </span>
        <span>K${escapeHtml(thr.corridorCode)} · ${escapeHtml(hub.shortName.toUpperCase())}</span>
      `;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        store.setState({ activeTab: "feed", selectedBusId: null });
        this.focusHub(thr.hubId);
      });

      const marker = new window.maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat(hub.coord)
        .addTo(this.map);
      this.incidentMarkers.push(marker);
    }
  }

  refreshItineraryVisuals() {
    for (const m of this.itineraryMarkers) m.remove();
    this.itineraryMarkers = [];
    if (!this._isReady()) return;

    const { activeItinerary } = store.getState();
    const empty = { type: "FeatureCollection", features: [] };

    try {
      if (!activeItinerary || !activeItinerary.legs?.length) {
        this.map.getSource("tj-itinerary-leg1-src")?.setData(empty);
        this.map.getSource("tj-itinerary-leg2-src")?.setData(empty);
        return;
      }

      const leg1 = activeItinerary.legs[0];
      const otherLegs = activeItinerary.legs.slice(1);

      this.map.getSource("tj-itinerary-leg1-src")?.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { code: leg1.corridorCode },
            geometry: { type: "LineString", coordinates: leg1.coords },
          },
        ],
      });

      this.map.getSource("tj-itinerary-leg2-src")?.setData({
        type: "FeatureCollection",
        features: otherLegs.map((l) => ({
          type: "Feature",
          properties: { code: l.corridorCode },
          geometry: { type: "LineString", coordinates: l.coords },
        })),
      });

      // Endpoint A & B Markers
      const makeEndpoint = (label, coord) => {
        const el = document.createElement("div");
        el.className = "tj-endpoint-pin";
        el.textContent = label;
        return new window.maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat(coord)
          .addTo(this.map);
      };

      if (activeItinerary.originHub) {
        this.itineraryMarkers.push(makeEndpoint("A", activeItinerary.originHub.coord));
      }
      if (activeItinerary.destHub) {
        this.itineraryMarkers.push(makeEndpoint("B", activeItinerary.destHub.coord));
      }

      // Transit Markers (double black-white ring + TRANSIT · [Halte])
      for (const tr of activeItinerary.transfers || []) {
        const el = document.createElement("div");
        el.className = "tj-transit-pin";
        el.innerHTML = `
          <span class="w-2.5 h-2.5 rounded-full border-2 border-zinc-950 bg-white inline-block"></span>
          <span>TRANSIT · ${escapeHtml(tr.stopName.toUpperCase())}</span>
        `;
        this.itineraryMarkers.push(
          new window.maplibregl.Marker({ element: el, anchor: "bottom" })
            .setLngLat(tr.coord)
            .addTo(this.map)
        );
      }

      // Dynamic camera fitBounds respecting mobile bottom-sheet height!
      const allCoords = activeItinerary.legs.flatMap((l) => l.coords);
      if (allCoords.length >= 2) {
        const bounds = new window.maplibregl.LngLatBounds(allCoords[0], allCoords[0]);
        for (const c of allCoords) bounds.extend(c);
        const isDesktop = window.innerWidth >= 768;
        this.map.fitBounds(bounds, {
          padding: {
            top: 90,
            right: 54,
            left: isDesktop ? 480 : 36,
            bottom: this._getDynamicBottomPadding(),
          },
          maxZoom: 15.0,
          duration: 750,
        });
      }
    } catch {
      // Defensive guard
    }
  }

  startRealGpsWatch() {
    this.stopRealGpsWatch();
    if (!navigator.geolocation) return false;
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const s = store.getState();
        if (!s.ridingBusId) return;
        const bus = this.buses.find((b) => b.id === s.ridingBusId);
        if (!bus) return;
        const geo = this.routeGeos.get(bus.corridorCode);
        if (!geo) return;
        const coords = bus.direction === "outbound" ? geo.outbound : geo.inbound;
        const cum = bus.direction === "outbound" ? geo.outCum : geo.inCum;
        const snapped = snapCoordinateToRoute(
          [pos.coords.longitude, pos.coords.latitude],
          coords,
          cum
        );
        bus.distanceMeters = snapped.distanceMeters;
        bus.isLiveGps = true;
        bus.liveGpsPassengers = Math.max(1, bus.liveGpsPassengers);
        if (typeof pos.coords.speed === "number" && pos.coords.speed >= 0) {
          bus.speedKmh = Math.round(pos.coords.speed * 3.6);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
    return true;
  }

  stopRealGpsWatch() {
    if (this.watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }

  toggle3D() {
    if (!this._isReady()) return;
    const next3D = !store.getState().is3D;
    store.setState({ is3D: next3D });
    this.map.easeTo({ pitch: next3D ? 54 : 0, duration: 450 });
    try {
      if (this.map.getLayer("tj-3d-buildings")) {
        this.map.setLayoutProperty(
          "tj-3d-buildings",
          "visibility",
          next3D ? "visible" : "none"
        );
      }
    } catch {
      // Defensive guard
    }
  }

  zoomIn() {
    this.map?.zoomIn({ duration: 250 });
  }

  zoomOut() {
    this.map?.zoomOut({ duration: 250 });
  }

  zoomToBuses() {
    this.map?.zoomTo(14.8, { duration: 450 });
  }

  resetCamera() {
    if (!this.map) return;
    this.map.flyTo({
      center: [106.8230, -6.2080],
      zoom: 13.8,
      pitch: store.getState().is3D ? 52 : 0,
      bearing: -15,
      duration: 600,
    });
  }

  pause() {
    this.paused = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.lastFrameTs = performance.now();
    this.map?.resize();
    this._startAnimationLoop();
  }

  destroy() {
    this.pause();
    this.stopRealGpsWatch();
    this.map?.remove();
    this.map = null;
  }

  _startAnimationLoop() {
    if (this.paused || this.rafId !== null) return;
    this.lastFrameTs = performance.now();

    const tick = (now) => {
      if (this.paused || !this.map) return;
      const dt = Math.min((now - this.lastFrameTs) / 1000, 0.1);
      this.lastFrameTs = now;

      this._stepBuses(dt);
      if (now - this.lastTelemetrySyncTs >= 500) {
        this.lastTelemetrySyncTs = now;
        this._syncSelectedBusTelemetryNow();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  _syncBusMarkerRotationsOnly() {
    if (!this.map) return;
    const mapBearing = this.map.getBearing();
    for (const bus of this.buses) {
      const m = this.busMarkers.get(bus.id);
      if (!m || m.el.style.display === "none") continue;
      const relAngle = bus.bearing - mapBearing;
      m.bodyEl.style.transform = `rotate(${relAngle.toFixed(1)}deg)`;
    }
  }

  _stepBuses(dt) {
    if (!this.map) return;
    const state = store.getState();
    const zoom = this.map.getZoom();
    const mapBearing = this.map.getBearing();
    const bounds = this.map.getBounds();
    const lngSpan = (bounds.getEast() - bounds.getWest()) * 0.1;
    const latSpan = (bounds.getNorth() - bounds.getSouth()) * 0.1;
    const minLng = bounds.getWest() - lngSpan;
    const maxLng = bounds.getEast() + lngSpan;
    const minLat = bounds.getSouth() - latSpan;
    const maxLat = bounds.getNorth() + latSpan;

    for (const bus of this.buses) {
      const geo = this.routeGeos.get(bus.corridorCode);
      if (!geo) continue;

      const isRidingThis = state.ridingBusId === bus.id;
      const isStuckSim = isRidingThis && state.demoStuckActive;
      const isDemoGps = isRidingThis && state.demoGpsActive;

      if (isStuckSim) {
        bus.speedKmh = 2.5;
        bus.isLiveGps = true;
        bus.liveGpsPassengers = 4;
      } else if (isDemoGps) {
        bus.speedKmh = geo.corridor.baseSpeedKmh + 3;
        bus.isLiveGps = true;
        bus.liveGpsPassengers = 3;
      } else {
        bus.speedKmh = geo.corridor.baseSpeedKmh;
        if (!isRidingThis) {
          bus.isLiveGps = false;
          bus.liveGpsPassengers = 0;
        }
      }

      // Enforce MIN_HEADWAY_METERS = 500 behind same-direction bus
      let headwayBlocked = false;
      for (const other of this.buses) {
        if (
          other.id !== bus.id &&
          other.corridorCode === bus.corridorCode &&
          other.direction === bus.direction
        ) {
          const gap = other.distanceMeters - bus.distanceMeters;
          if (gap > 0 && gap < MIN_HEADWAY_METERS) {
            headwayBlocked = true;
            break;
          }
        }
      }

      const effSpeedMps = ((headwayBlocked ? bus.speedKmh * 0.45 : bus.speedKmh) * 1000) / 3600;
      bus.distanceMeters += effSpeedMps * dt;

      // Turn around seamlessly at terminus (outbound <-> inbound, distanceMeters = 0)
      if (bus.distanceMeters >= geo.totalM) {
        bus.direction = bus.direction === "outbound" ? "inbound" : "outbound";
        bus.distanceMeters = 0;
      }

      const coords = bus.direction === "outbound" ? geo.outbound : geo.inbound;
      const cum = bus.direction === "outbound" ? geo.outCum : geo.inCum;
      const sample = sampleAlongPolyline(
        coords,
        cum,
        bus.distanceMeters,
        18,
        geo.laneOffsetMeters
      );

      bus.coord = sample.coord;
      const deltaAngle = shortestAngleDelta(bus.bearing, sample.bearing);
      bus.bearing = (bus.bearing + deltaAngle * Math.min(1, dt * 8) + 360) % 360;

      // Visibility Gate: Active corridor (or Show All) + Zoom LOD (>= 13.8) + Viewport Culling
      const matchesFilter =
        state.showAllBuses ||
        state.selectedCorridorCode === bus.corridorCode ||
        state.selectedBusId === bus.id;
      const inViewport =
        bus.coord[0] >= minLng &&
        bus.coord[0] <= maxLng &&
        bus.coord[1] >= minLat &&
        bus.coord[1] <= maxLat;
      const shouldShow = matchesFilter && zoom >= BUS_VISIBLE_MIN_ZOOM && inViewport;

      const markerEntry = this.busMarkers.get(bus.id);
      if (markerEntry) {
        markerEntry.el.style.display = shouldShow ? "flex" : "none";
        if (shouldShow) {
          markerEntry.marker.setLngLat(bus.coord);
          markerEntry.bodyEl.style.transform = `rotate(${(bus.bearing - mapBearing).toFixed(1)}deg)`;
        }
      }

      // Smooth Auto-Follow Camera for selected bus
      if (state.selectedBusId === bus.id && state.autoFollowBus) {
        this.map.setCenter(bus.coord);
      }
    }
  }

  _syncSelectedBusTelemetryNow() {
    const state = store.getState();
    if (!state.selectedBusId) return;
    const bus = this.buses.find((b) => b.id === state.selectedBusId);
    if (!bus) return;
    const geo = this.routeGeos.get(bus.corridorCode);
    if (!geo) return;

    const stops = bus.direction === "outbound" ? geo.outStops : geo.inStops;
    let prevStop = stops[0];
    let nextStop = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (bus.distanceMeters >= stops[i].routeDistanceMeters) {
        prevStop = stops[i];
        nextStop = stops[i + 1];
      }
    }

    const segTotal = Math.max(
      120,
      nextStop.routeDistanceMeters - prevStop.routeDistanceMeters
    );
    const segCovered = Math.max(0, bus.distanceMeters - prevStop.routeDistanceMeters);
    const segProgress = Math.max(0, Math.min(1, segCovered / segTotal));
    const remainingToNextM = Math.max(0, nextStop.routeDistanceMeters - bus.distanceMeters);
    const etaNextMin = Math.max(
      1,
      Math.round((remainingToNextM / 1000 / Math.max(4, bus.speedKmh)) * 60)
    );
    const delayMin = computeDelayMinutes(
      geo.corridor.baseSpeedKmh,
      bus.speedKmh,
      Math.max(800, geo.totalM - bus.distanceMeters)
    );

    // Geofencing Alarm Check (< 450m)
    if (state.geofenceStopId && !state.geofenceTriggered) {
      const targetStop = stops.find((st) => st.id === state.geofenceStopId);
      if (targetStop) {
        const gf = checkGeofenceProximity(bus.coord, targetStop.coord);
        if (gf.inRange) {
          store.setState({ geofenceTriggered: true });
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
          this.callbacks.onGeofenceAlarm?.(targetStop.name, Math.round(gf.distanceMeters));
        }
      }
    }

    store.setState({
      selectedBusTelemetry: {
        busId: bus.id,
        busCode: bus.busCode,
        corridorCode: bus.corridorCode,
        corridorName: geo.corridor.name,
        originLabel: stops[0].name,
        destLabel: stops[stops.length - 1].name,
        prevStop,
        nextStop,
        stops,
        speedKmh: Math.round(bus.speedKmh),
        segmentProgress: segProgress,
        motionStatus: getMotionStatusLabel(bus.speedKmh, segProgress),
        remainingKm: (remainingToNextM / 1000).toFixed(2),
        etaNextMin,
        delayMin,
        isLiveGps: bus.isLiveGps,
        liveGpsPassengers: bus.liveGpsPassengers,
        departTime: formatClockOffset(8, 10, 0),
        prevTime: formatClockOffset(8, 18, 0),
        nextTime: formatClockOffset(8, 18, etaNextMin),
        arriveTime: formatClockOffset(8, 18, etaNextMin + 18 + delayMin),
      },
    });
  }
}
