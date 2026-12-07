import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  hasSelfIntersection,
  wouldNextSegmentIntersect
} from "../utils/geospatial";

const INDIA_VIEW = [20.5937, 78.9629];

const markerIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

const midpointIcon = L.divIcon({
  className: "custom-midpoint-handle",
  html: `<div style="width:16px;height:16px;background:rgba(255,255,255,0.92);color:#15803d;border:1.5px solid #16a34a;border-radius:50%;font-size:12px;font-weight:700;line-height:13px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,0.25);cursor:pointer;">+</div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

function createNumberedVertexIcon(index, isCloseTarget = false, isIntersecting = false) {
  const bg = isIntersecting
    ? "#dc2626"
    : isCloseTarget
      ? "#0f766e"
      : "#15803d";
  const ring = isCloseTarget ? "0 0 0 4px rgba(20,184,166,0.35), " : "";
  return L.divIcon({
    className: "custom-vertex-handle",
    html: `<div style="width:20px;height:20px;background:${bg};color:#ffffff;border:2px solid #ffffff;border-radius:50%;box-shadow:${ring}0 1px 4px rgba(0,0,0,0.45);font-size:10px;font-weight:700;line-height:16px;text-align:center;cursor:grab;">${index + 1}</div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10]
  });
}

function MapViewport({ center }) {
  const map = useMap();

  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.setView(center, Math.max(map.getZoom(), 14));
    }
  }, [center, map]);

  return null;
}

function MapClickListener({ onMapClick, onCursorMove, drawingMode = false, enabled = true }) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = enabled && drawingMode ? "crosshair" : "";
    return () => {
      container.style.cursor = "";
    };
  }, [map, enabled, drawingMode]);

  useMapEvents({
    click(event) {
      if (enabled) {
        onMapClick?.([event.latlng.lat, event.latlng.lng]);
      }
    },
    mousemove(event) {
      if (enabled && drawingMode) {
        onCursorMove?.([event.latlng.lat, event.latlng.lng]);
      }
    },
    mouseout() {
      if (drawingMode) {
        onCursorMove?.(null);
      }
    }
  });

  return null;
}

export default function FarmLocationMap({
  center,
  boundaryPath = [],
  onCenterChange,
  onMapClick,
  onVertexMove,
  onVertexRemove,
  onVertexInsert,
  onFinishDrawing,
  onAutoFixCrossing,
  overlays = [],
  selectedOverlayId = "",
  onOverlaySelect,
  interactive = true,
  drawingMode = false,
  showHint = true,
  mapType = "satellite", // default to satellite!
  onMapTypeToggle,
  height = 520
}) {
  const [activeLayer, setActiveLayer] = useState(mapType || "satellite");
  const [cursorPoint, setCursorPoint] = useState(null);
  const mapCenter = center && Number.isFinite(center[0]) && Number.isFinite(center[1]) ? center : INDIA_VIEW;

  const isIntersecting = useMemo(
    () => hasSelfIntersection(boundaryPath),
    [boundaryPath]
  );

  const previewWouldCross = useMemo(
    () => (drawingMode && cursorPoint ? wouldNextSegmentIntersect(boundaryPath, cursorPoint) : false),
    [drawingMode, boundaryPath, cursorPoint]
  );

  const edgeMidpoints = useMemo(() => {
    if (!interactive || !onVertexInsert || boundaryPath.length < 3 || isIntersecting) {
      return [];
    }
    return boundaryPath.map((pt, idx) => {
      const nextPt = boundaryPath[(idx + 1) % boundaryPath.length];
      return {
        insertIndex: idx + 1,
        position: [
          Number(((pt[0] + nextPt[0]) / 2).toFixed(6)),
          Number(((pt[1] + nextPt[1]) / 2).toFixed(6))
        ]
      };
    });
  }, [interactive, onVertexInsert, boundaryPath, isIntersecting]);

  useEffect(() => {
    if (mapType) setActiveLayer(mapType);
  }, [mapType]);

  const toggleLayer = (layer) => {
    setActiveLayer(layer);
    onMapTypeToggle?.(layer);
  };

  return (
    <div className="farm-location-map-wrap" style={{ position: "relative" }}>
      {/* Floating Live Drawing & Self-Intersection Guide */}
      {(isIntersecting || (interactive && drawingMode)) && (
        <div
          role="status"
          style={{
            position: "absolute",
            top: 10,
            left: 52,
            zIndex: 1000,
            maxWidth: "calc(100% - 245px)",
            background: isIntersecting ? "rgba(254, 242, 242, 0.96)" : "rgba(255, 255, 255, 0.95)",
            color: isIntersecting ? "#991b1b" : "#1e293b",
            border: `1px solid ${isIntersecting ? "#f87171" : "#cbd5e1"}`,
            borderRadius: "6px",
            padding: "6px 10px",
            fontSize: "11px",
            fontWeight: "600",
            boxShadow: "0 2px 6px rgba(0,0,0,0.14)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            flexWrap: "wrap"
          }}
        >
          {isIntersecting ? (
            <>
              <span>⚠ Lines are crossing! Drag corners or fix automatically.</span>
              {onAutoFixCrossing && (
                <button
                  type="button"
                  onClick={onAutoFixCrossing}
                  style={{
                    background: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "4px",
                    padding: "3px 8px",
                    fontSize: "11px",
                    fontWeight: "700",
                    cursor: "pointer"
                  }}
                >
                  Fix Crossing Lines
                </button>
              )}
            </>
          ) : previewWouldCross ? (
            <span style={{ color: "#b91c1c" }}>
              ⚠ Moving here crosses an existing line — pick corners in order around the field edge.
            </span>
          ) : boundaryPath.length < 3 ? (
            <span>
              Click corners around your field edge ({boundaryPath.length}/3 min points).
            </span>
          ) : (
            <span>
              Click edge to add corner, click #1 to finish, or drag numbered pins.
            </span>
          )}
        </div>
      )}

      {/* Map Layer Switcher (Standard vs Satellite) */}
      <div style={{
        position: "absolute",
        top: 10,
        right: 10,
        zIndex: 1000,
        display: "flex",
        background: "rgba(255, 255, 255, 0.95)",
        borderRadius: "6px",
        boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
        overflow: "hidden",
        border: "1px solid #cbd5e1"
      }}>
        <button
          type="button"
          onClick={() => toggleLayer("standard")}
          style={{
            padding: "5px 10px",
            fontSize: "11px",
            fontWeight: "600",
            border: "none",
            background: activeLayer === "standard" ? "#166534" : "#ffffff",
            color: activeLayer === "standard" ? "#ffffff" : "#475569",
            cursor: "pointer"
          }}
        >
          🗺 Standard Map
        </button>
        <button
          type="button"
          onClick={() => toggleLayer("satellite")}
          style={{
            padding: "5px 10px",
            fontSize: "11px",
            fontWeight: "600",
            border: "none",
            borderLeft: "1px solid #cbd5e1",
            background: activeLayer === "satellite" ? "#166534" : "#ffffff",
            color: activeLayer === "satellite" ? "#ffffff" : "#475569",
            cursor: "pointer"
          }}
        >
          🛰 Satellite View
        </button>
      </div>

      <MapContainer
        center={mapCenter}
        zoom={center ? 15 : 5}
        scrollWheelZoom
        className="farm-location-map"
        style={{ height: `${height}px`, width: "100%", zIndex: 0 }}
      >
        {activeLayer === "satellite" ? (
          <TileLayer
            attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        ) : (
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
        )}

        <MapViewport center={center} />
        <MapClickListener
          onMapClick={onMapClick}
          onCursorMove={setCursorPoint}
          drawingMode={drawingMode}
          enabled={interactive}
        />

        {/* Center / Location Marker */}
        {center && Number.isFinite(center[0]) && Number.isFinite(center[1]) && !drawingMode && (
          <Marker
            position={center}
            icon={markerIcon}
            draggable={interactive}
            eventHandlers={{
              dragend(event) {
                const position = event.target.getLatLng();
                onCenterChange?.([position.lat, position.lng]);
              }
            }}
          />
        )}

        {/* Drawn Polygon Boundary */}
        {boundaryPath.length >= 3 && (
          <Polygon
            positions={boundaryPath}
            pathOptions={{
              color: isIntersecting ? "#dc2626" : "#16a34a",
              fillColor: isIntersecting ? "#ef4444" : "#22c55e",
              fillOpacity: isIntersecting ? 0.2 : 0.25,
              weight: isIntersecting ? 3 : 2.5,
              dashArray: isIntersecting ? "6, 6" : undefined
            }}
          />
        )}

        {/* Unclosed Boundary Polyline (when fewer than 3 points) */}
        {boundaryPath.length >= 2 && boundaryPath.length < 3 && (
          <Polyline
            positions={boundaryPath}
            pathOptions={{ color: "#16a34a", dashArray: "6, 6", weight: 2.5 }}
          />
        )}

        {/* Rubber-band preview line from last point to cursor while drawing */}
        {drawingMode && interactive && boundaryPath.length >= 1 && cursorPoint && (
          <>
            <Polyline
              positions={[boundaryPath[boundaryPath.length - 1], cursorPoint]}
              pathOptions={{
                color: previewWouldCross ? "#dc2626" : "#2563eb",
                dashArray: "5, 5",
                weight: 2
              }}
            />
            {boundaryPath.length >= 2 && (
              <Polyline
                positions={[cursorPoint, boundaryPath[0]]}
                pathOptions={{
                  color: previewWouldCross ? "#f87171" : "#93c5fd",
                  dashArray: "4, 6",
                  weight: 1.5
                }}
              />
            )}
          </>
        )}

        {/* Edge Midpoint '+' Handles for Easy Corner Insertion */}
        {edgeMidpoints.map((mid) => (
          <Marker
            key={`mid-${mid.insertIndex}-${mid.position[0]}-${mid.position[1]}`}
            position={mid.position}
            icon={midpointIcon}
            eventHandlers={{
              click(event) {
                L.DomEvent.stopPropagation(event);
                onVertexInsert?.(mid.insertIndex, mid.position);
              }
            }}
          >
            <Tooltip direction="top" offset={[0, -8]}>Click + to add a corner here</Tooltip>
          </Marker>
        ))}

        {/* Numbered Vertex Markers for boundary editing */}
        {interactive && boundaryPath.map((pt, idx) => {
          const isCloseTarget = drawingMode && idx === 0 && boundaryPath.length >= 3;
          return (
            <Marker
              key={`vertex-${idx}`}
              position={pt}
              icon={createNumberedVertexIcon(idx, isCloseTarget, isIntersecting)}
              draggable={interactive}
              eventHandlers={{
                click(event) {
                  L.DomEvent.stopPropagation(event);
                  if (isCloseTarget) {
                    setCursorPoint(null);
                    onFinishDrawing?.();
                  }
                },
                dragend(event) {
                  const pos = event.target.getLatLng();
                  onVertexMove?.(idx, [pos.lat, pos.lng]);
                },
                contextmenu(event) {
                  L.DomEvent.stopPropagation(event);
                  onVertexRemove?.(idx);
                }
              }}
            >
              <Tooltip direction="top" offset={[0, -10]}>
                {isCloseTarget
                  ? "Corner #1 — Click to finish & close boundary, or drag to move"
                  : `Corner #${idx + 1} — Drag to move${onVertexRemove ? " · Right-click to remove" : ""}`}
              </Tooltip>
            </Marker>
          );
        })}

        {/* Plot Overlays (Digital Twin & multiple plots) */}
        {overlays.map((overlay) => (
          overlay.path?.length >= 3 ? (
            <Polygon
              key={overlay.id}
              positions={overlay.path}
              pathOptions={{
                color: overlay.id === selectedOverlayId ? "#16a34a" : "#64748b",
                fillColor: overlay.id === selectedOverlayId ? "#22c55e" : "#94a3b8",
                fillOpacity: overlay.id === selectedOverlayId ? 0.35 : 0.15,
                weight: overlay.id === selectedOverlayId ? 3 : 1
              }}
              eventHandlers={{
                click: () => onOverlaySelect?.(overlay.id)
              }}
            >
              <Tooltip sticky>
                <div>
                  <strong>{overlay.label}</strong>
                  {overlay.crop && <div>Crop: {overlay.crop}</div>}
                  {overlay.area && <div>Area: {overlay.area} {overlay.areaUnit || "acres"}</div>}
                </div>
              </Tooltip>
            </Polygon>
          ) : null
        ))}
      </MapContainer>

      {!center && showHint && (
        <span className="farm-map-hint">Click on the map or enter coordinates to mark your farm location.</span>
      )}
    </div>
  );
}
