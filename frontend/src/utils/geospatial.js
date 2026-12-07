const WGS84_RADIUS_METERS = 6378137;
const SQUARE_METERS_PER_ACRE = 4046.8564224;
const SQUARE_METERS_PER_HECTARE = 10000;

/**
 * Calculates geodesic polygon area on the WGS-84 sphere (accurate to standard GIS/Turf.js)
 * @param {Array<[number, number]>} points Array of [lat, lng] coordinates
 * @returns {number} Area in square meters
 */
export function calculatePolygonAreaSquareMeters(points) {
  if (!Array.isArray(points) || points.length < 3) {
    return 0;
  }

  // Ensure ring closes
  const ring = points.map(([lat, lng]) => [
    (lat * Math.PI) / 180,
    (lng * Math.PI) / 180
  ]);
  const n = ring.length;
  let totalAngle = 0;

  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const next = ring[(i + 1) % n];
    totalAngle += (next[1] - prev[1]) * Math.sin(ring[i][0]);
  }

  const areaSqMeters = Math.abs((totalAngle * WGS84_RADIUS_METERS * WGS84_RADIUS_METERS) / 2);
  return Number.isFinite(areaSqMeters) ? areaSqMeters : 0;
}

/**
 * Returns formatted land area in acres and hectares
 */
export function calculateLandArea(points) {
  const sqMeters = calculatePolygonAreaSquareMeters(points);
  const acres = sqMeters / SQUARE_METERS_PER_ACRE;
  const hectares = sqMeters / SQUARE_METERS_PER_HECTARE;

  return {
    squareMeters: Math.round(sqMeters),
    acres: +acres.toFixed(2),
    hectares: +hectares.toFixed(2),
    formattedAcres: `${acres.toFixed(2)} acres`,
    formattedHectares: `${hectares.toFixed(2)} ha`
  };
}

export function polygonPathToGeoJSON(points) {
  if (!Array.isArray(points) || points.length < 3) {
    return null;
  }

  const ring = points.map(([latitude, longitude]) => [longitude, latitude]);
  const firstPoint = ring[0];
  const lastPoint = ring[ring.length - 1];

  if (firstPoint[0] !== lastPoint[0] || firstPoint[1] !== lastPoint[1]) {
    ring.push([...firstPoint]);
  }

  return {
    type: "Polygon",
    coordinates: [ring]
  };
}

export function geoJSONToPolygonPath(boundary) {
  const ring = boundary?.type === "Polygon" ? boundary.coordinates?.[0] : null;

  if (!Array.isArray(ring)) {
    return [];
  }

  const path = ring.map(([longitude, latitude]) => [latitude, longitude]);
  const firstPoint = path[0];
  const lastPoint = path[path.length - 1];

  if (
    path.length > 1
    && firstPoint[0] === lastPoint[0]
    && firstPoint[1] === lastPoint[1]
  ) {
    path.pop();
  }

  return path;
}

function orientation(a, b, c) {
  const cross = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
  if (Math.abs(cross) < 1e-12) return 0;
  return cross > 0 ? 1 : 2;
}

function onSegment(a, b, c) {
  return (
    c[0] <= Math.max(a[0], b[0]) + 1e-12 &&
    c[0] >= Math.min(a[0], b[0]) - 1e-12 &&
    c[1] <= Math.max(a[1], b[1]) + 1e-12 &&
    c[1] >= Math.min(a[1], b[1]) - 1e-12
  );
}

/**
 * Checks whether two line segments (p1-q1 and p2-q2) intersect.
 */
export function segmentsIntersect(p1, q1, p2, q2) {
  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, q1, p2)) return true;
  if (o2 === 0 && onSegment(p1, q1, q2)) return true;
  if (o3 === 0 && onSegment(p2, q2, p1)) return true;
  if (o4 === 0 && onSegment(p2, q2, q1)) return true;
  return false;
}

/**
 * Returns true if any non-adjacent edges of the polygon cross each other.
 * Supports closed polygons (>= 3 points).
 */
export function hasSelfIntersection(points) {
  if (!Array.isArray(points) || points.length < 4) {
    return false;
  }

  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const a1 = points[i];
    const a2 = points[(i + 1) % n];
    for (let j = i + 1; j < n; j += 1) {
      // Skip same edge and adjacent edges sharing a vertex
      if (j === i || j === (i + 1) % n || (i === 0 && j === n - 1)) {
        continue;
      }
      const b1 = points[j];
      const b2 = points[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether appending candidatePoint as the next vertex creates a crossing
 * edge against earlier segments in the open polyline.
 */
export function wouldNextSegmentIntersect(points, candidatePoint) {
  if (!Array.isArray(points) || points.length < 2 || !candidatePoint) {
    return false;
  }
  const n = points.length;
  const last = points[n - 1];
  // Check against all non-adjacent existing segments (0..n-3)
  for (let i = 0; i <= n - 3; i += 1) {
    if (segmentsIntersect(points[i], points[i + 1], last, candidatePoint)) {
      return true;
    }
  }
  return false;
}

/**
 * Untangles a self-intersecting polygon into a clean, simple perimeter loop
 * using polar-angle sorting around the centroid followed by 2-opt uncrossing.
 */
export function untanglePolygonPoints(points) {
  if (!Array.isArray(points) || points.length < 4) {
    return Array.isArray(points) ? points : [];
  }

  const centroid = points.reduce(
    (acc, [lat, lng]) => [acc[0] + lat / points.length, acc[1] + lng / points.length],
    [0, 0]
  );

  // Start with cyclic polar-angle order around centroid
  const ordered = [...points].sort((a, b) => {
    const angA = Math.atan2(a[0] - centroid[0], a[1] - centroid[1]);
    const angB = Math.atan2(b[0] - centroid[0], b[1] - centroid[1]);
    return angA - angB;
  });

  // 2-opt cleanup for any remaining crossings on concave shapes
  const n = ordered.length;
  let improved = true;
  let passes = 0;
  while (improved && passes < n * 4) {
    improved = false;
    passes += 1;
    for (let i = 0; i < n; i += 1) {
      const iNext = (i + 1) % n;
      for (let j = i + 2; j < n; j += 1) {
        if (i === 0 && j === n - 1) continue;
        const jNext = (j + 1) % n;
        if (segmentsIntersect(ordered[i], ordered[iNext], ordered[j], ordered[jNext])) {
          // Reverse sub-segment (i+1 .. j)
          let left = i + 1;
          let right = j;
          while (left < right) {
            const tmp = ordered[left];
            ordered[left] = ordered[right];
            ordered[right] = tmp;
            left += 1;
            right -= 1;
          }
          improved = true;
        }
      }
    }
  }

  return ordered;
}

/**
 * Generates an editable rectangular boundary centered at [lat, lng] sized to targetAcres.
 */
export function createDefaultBoundaryBox(center, targetAcres = 2) {
  if (!Array.isArray(center) || center.length < 2) return [];
  const [lat, lng] = center;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];

  const safeAcres = Number.isFinite(Number(targetAcres)) && Number(targetAcres) > 0
    ? Math.min(Math.max(Number(targetAcres), 0.25), 500)
    : 2;
  const areaSqM = safeAcres * SQUARE_METERS_PER_ACRE;
  const sideM = Math.sqrt(areaSqM);
  const halfLatDeg = (sideM / 2) / 111320;
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.2);
  const halfLngDeg = (sideM / 2) / (111320 * cosLat);

  return [
    [Number((lat + halfLatDeg).toFixed(6)), Number((lng - halfLngDeg).toFixed(6))],
    [Number((lat + halfLatDeg).toFixed(6)), Number((lng + halfLngDeg).toFixed(6))],
    [Number((lat - halfLatDeg).toFixed(6)), Number((lng + halfLngDeg).toFixed(6))],
    [Number((lat - halfLatDeg).toFixed(6)), Number((lng - halfLngDeg).toFixed(6))]
  ];
}

/**
 * Checks if candidate [lat, lng] is essentially identical to an existing point (< ~1m).
 */
export function isDuplicatePoint(points, candidate, thresholdDeg = 0.00001) {
  if (!Array.isArray(points) || !candidate) return false;
  return points.some(
    ([lat, lng]) => Math.abs(lat - candidate[0]) < thresholdDeg && Math.abs(lng - candidate[1]) < thresholdDeg
  );
}
