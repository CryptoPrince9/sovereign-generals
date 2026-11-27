/**
 * Pointy-top axial hex grid math and coordinate utilities.
 * Zero DOM dependencies so both browser Canvas and Node tests import cleanly.
 */

/**
 * Six pointy-top axial neighbor offsets matching Equal Earth (y_km increasing north).
 * 0: E, 1: NE, 2: NW, 3: W, 4: SW, 5: SE
 */
export const HEX_DIRS = Object.freeze([
  Object.freeze([1, 0]),
  Object.freeze([0, 1]),
  Object.freeze([-1, 1]),
  Object.freeze([-1, 0]),
  Object.freeze([0, -1]),
  Object.freeze([1, -1]),
]);

const SQRT3 = Math.sqrt(3);
const CORNER_ANGLES = Array.from({ length: 6 }, (_, k) => Math.PI / 6 + (k * Math.PI) / 3);
const CORNER_UNIT = CORNER_ANGLES.map((a) => [Math.cos(a), Math.sin(a)]);

/**
 * Compute the 6 pointy-top corner points [x, y] in km for a hex centered at (xKm, yKm).
 * @param {number} xKm
 * @param {number} yKm
 * @param {number} radiusKm
 * @returns {Array<[number, number]>}
 */
export function hexCorners(xKm, yKm, radiusKm) {
  return CORNER_UNIT.map(([ux, uy]) => [xKm + radiusKm * ux, yKm + radiusKm * uy]);
}

/**
 * Convert world (xKm, yKm) coordinates to rounded axial (q, r) coordinates.
 * @param {number} xKm
 * @param {number} yKm
 * @param {number} radiusKm
 * @returns {[number, number]}
 */
export function worldToAxial(xKm, yKm, radiusKm) {
  const qf = ((SQRT3 / 3) * xKm - (1 / 3) * yKm) / radiusKm;
  const rf = ((2 / 3) * yKm) / radiusKm;
  return axialRound(qf, rf);
}

function axialRound(qf, rf) {
  const sf = -qf - rf;
  let rq = Math.round(qf);
  let rr = Math.round(rf);
  const rs = Math.round(sf);

  const qDiff = Math.abs(rq - qf);
  const rDiff = Math.abs(rr - rf);
  const sDiff = Math.abs(rs - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  return [rq, rr];
}

/**
 * Build a compacted hex grid lookup structure supporting axial queries over sparse ocean gaps.
 * Accepts either (gridMeta, hexes) or a single hexWorld object ({ grid, hexes }).
 * @param {object} gridMeta
 * @param {Array<object>} [hexesArg]
 */
export function makeGrid(gridMeta, hexesArg) {
  const isFullWorld = !hexesArg && gridMeta && Array.isArray(gridMeta.hexes);
  const meta = isFullWorld ? (gridMeta.grid ?? {}) : (gridMeta ?? {});
  const hexes = isFullWorld ? gridMeta.hexes : (hexesArg ?? []);

  const size = hexes.length;
  const radius = Number(meta.radius_km ?? meta.radius ?? 55.0);
  const lon0 = Number(meta.lon0 ?? 0.0);
  const byQR = new Map();
  const byId = new Map();

  for (let i = 0; i < size; i++) {
    const h = hexes[i];
    byQR.set(`${h.q},${h.r}`, i);
    const idKey = h.id !== undefined && h.id !== null ? h.id : i;
    byId.set(idKey, i);
  }

  function at(q, r) {
    const idx = byQR.get(`${q},${r}`);
    return idx === undefined ? -1 : idx;
  }

  function neighbour(idx, dir) {
    if (idx < 0 || idx >= size) return -1;
    const h = hexes[idx];
    const d = HEX_DIRS[((dir % 6) + 6) % 6];
    return at(h.q + d[0], h.r + d[1]);
  }

  function distance(i, j) {
    if (i < 0 || i >= size || j < 0 || j >= size) return Infinity;
    const a = hexes[i];
    const b = hexes[j];
    const dq = a.q - b.q;
    const dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }

  function ring(idx, r) {
    if (idx < 0 || idx >= size || r < 0) return [];
    if (r === 0) return [idx];
    const center = hexes[idx];
    let q = center.q + HEX_DIRS[4][0] * r;
    let rr = center.r + HEX_DIRS[4][1] * r;
    const result = [];
    for (let side = 0; side < 6; side++) {
      const [dq, dr] = HEX_DIRS[side];
      for (let step = 0; step < r; step++) {
        const hit = at(q, rr);
        if (hit >= 0) result.push(hit);
        q += dq;
        rr += dr;
      }
    }
    return result;
  }

  return {
    size,
    radius,
    lon0,
    hexes,
    byId,
    byQR,
    at,
    neighbour,
    ring,
    distance,
  };
}

/**
 * Find the nearest hex index to world coordinates (xKm, yKm).
 * When `opts.preferLand` is set (e.g. panning to a coastal city hub), skips ocean hexes
 * and prioritizes land hexes owned by `opts.preferIso`.
 * @param {object} worldState
 * @param {number} xKm
 * @param {number} yKm
 * @param {{preferLand?: boolean, preferIso?: string|null, maxDistKm?: number}|null} [opts]
 * @returns {number}
 */
export function pickNearestHex(worldState, xKm, yKm, opts = null) {
  if (!worldState?.grid || !worldState?.hexes?.length) return -1;
  const radius = worldState.grid.radius ?? 55;
  const preferLand = Boolean(opts?.preferLand);
  const preferIso = opts?.preferIso ?? null;
  const maxDistKm = Number(opts?.maxDistKm ?? radius * (preferLand ? 3.2 : 1.45));
  const [q, r] = worldToAxial(xKm, yKm, radius);
  const direct = worldState.grid.at(q, r);
  const ownerOf = (idx, h) => worldState.ownerByHex?.[idx] ?? h?.owner_iso3 ?? null;

  if (direct >= 0) {
    const dh = worldState.hexes[direct];
    const directOwner = ownerOf(direct, dh);
    if (!preferLand || (!dh.water && (!preferIso || directOwner === preferIso))) {
      return direct;
    }
  }

  let best = -1;
  let bestScore = Infinity;
  const maxDist2 = maxDistKm ** 2;
  const isoPenalty = (radius * 1.4) ** 2;
  for (let i = 0; i < worldState.hexes.length; i++) {
    const h = worldState.hexes[i];
    if (preferLand && h.water) continue;
    const d2 = (h.x_km - xKm) ** 2 + (h.y_km - yKm) ** 2;
    if (d2 > maxDist2) continue;
    const score = d2 + (preferIso && ownerOf(i, h) !== preferIso ? isoPenalty : 0);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best >= 0 ? best : direct;
}
