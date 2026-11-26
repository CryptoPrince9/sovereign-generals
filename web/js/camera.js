/**
 * 2D Tactical Map Camera with North-Up Y-Inversion & Offscreen Cache Viewport Math.
 * Pure ES module with zero DOM/window dependencies.
 */

export const CACHE_MARGIN = 160;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeBounds(boundsKm) {
  if (!boundsKm) return null;
  const minX = boundsKm.minX ?? boundsKm.x0;
  const maxX = boundsKm.maxX ?? boundsKm.x1;
  const minY = boundsKm.minY ?? boundsKm.y0;
  const maxY = boundsKm.maxY ?? boundsKm.y1;
  if (
    typeof minX !== "number" ||
    typeof maxX !== "number" ||
    typeof minY !== "number" ||
    typeof maxY !== "number"
  ) {
    return null;
  }
  return { minX, maxX, minY, maxY };
}

export class Camera {
  /**
   * @param {object} [opts]
   * @param {number} [opts.width=1280]
   * @param {number} [opts.height=720]
   * @param {number} [opts.minZoom=0.03]
   * @param {number} [opts.maxZoom=3.0]
   * @param {object|null} [opts.boundsKm=null]
   * @param {number} [opts.x=0]
   * @param {number} [opts.y=0]
   * @param {number} [opts.zoom=0.1]
   */
  constructor({
    width = 1280,
    height = 720,
    minZoom = 0.03,
    maxZoom = 3.0,
    boundsKm = null,
    x = 0,
    y = 0,
    zoom = 0.1,
  } = {}) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.minZoom = Math.max(1e-4, minZoom);
    this.maxZoom = Math.max(this.minZoom, maxZoom);
    this.boundsKm = normalizeBounds(boundsKm);
    this.x = x;
    this.y = y;
    this.zoom = clamp(zoom, this.minZoom, this.maxZoom);
    this._clampPosition();
  }

  _clampPosition() {
    if (!this.boundsKm) return;
    this.x = clamp(this.x, this.boundsKm.minX, this.boundsKm.maxX);
    this.y = clamp(this.y, this.boundsKm.minY, this.boundsKm.maxY);
  }

  /**
   * Update viewport CSS dimensions.
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /**
   * Project world km (xKm East, yKm North) to CSS pixels (North UP -> y inverted).
   * @param {number} xKm
   * @param {number} yKm
   * @returns {[number, number]}
   */
  worldToScreen(xKm, yKm) {
    return [
      this.width / 2 + (xKm - this.x) * this.zoom,
      this.height / 2 - (yKm - this.y) * this.zoom,
    ];
  }

  /**
   * Convert CSS screen pixel coordinates back to world km (xKm East, yKm North).
   * @param {number} px
   * @param {number} py
   * @returns {[number, number]}
   */
  screenToWorld(px, py) {
    return [
      this.x + (px - this.width / 2) / this.zoom,
      this.y - (py - this.height / 2) / this.zoom,
    ];
  }

  /**
   * Pan camera so world content shifts by (dxPx, dyPx) screen pixels.
   * @param {number} dxPx
   * @param {number} dyPx
   */
  panBy(dxPx, dyPx) {
    this.x -= dxPx / this.zoom;
    this.y += dyPx / this.zoom;
    this._clampPosition();
  }

  /**
   * Zoom by multiplier while keeping the world point beneath (screenX, screenY) fixed.
   * @param {number} factor
   * @param {number} screenX
   * @param {number} screenY
   */
  zoomAt(factor, screenX, screenY) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const [wx, wy] = this.screenToWorld(screenX, screenY);
    this.zoom = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
    this.x = wx - (screenX - this.width / 2) / this.zoom;
    this.y = wy + (screenY - this.height / 2) / this.zoom;
    this._clampPosition();
  }

  /**
   * Fit the camera center and zoom to frame a world-km bounding box inside paddingPx.
   * @param {object} boundsKm
   * @param {number} [paddingPx=40]
   */
  fitBounds(boundsKm, paddingPx = 40) {
    const b = normalizeBounds(boundsKm);
    if (!b) return;
    const spanX = Math.max(1e-6, b.maxX - b.minX);
    const spanY = Math.max(1e-6, b.maxY - b.minY);
    const availW = Math.max(1, this.width - 2 * paddingPx);
    const availH = Math.max(1, this.height - 2 * paddingPx);
    this.zoom = clamp(Math.min(availW / spanX, availH / spanY), this.minZoom, this.maxZoom);
    this.x = (b.minX + b.maxX) / 2;
    this.y = (b.minY + b.maxY) / 2;
    this._clampPosition();
  }

  /**
   * Center and zoom to frame all hexes belonging to iso3.
   * @param {object} worldState
   * @param {string} iso3
   * @param {number} [paddingPx=60]
   * @returns {boolean}
   */
  fitCountry(worldState, iso3, paddingPx = 60) {
    if (!worldState?.hexes || !iso3) return false;
    const hexes = worldState.hexes;
    const ownerByHex = worldState.ownerByHex;
    const originalByHex = worldState.originalByHex;
    const radius = worldState.grid?.radius ?? 55;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;

    for (let i = 0; i < hexes.length; i++) {
      const h = hexes[i];
      if (h.water) continue;
      const owner = ownerByHex ? ownerByHex[i] : h.owner_iso3;
      if (owner !== iso3) continue;
      if (h.x_km < minX) minX = h.x_km;
      if (h.x_km > maxX) maxX = h.x_km;
      if (h.y_km < minY) minY = h.y_km;
      if (h.y_km > maxY) maxY = h.y_km;
      count++;
    }

    if (count === 0 && originalByHex) {
      for (let i = 0; i < hexes.length; i++) {
        const h = hexes[i];
        if (h.water || originalByHex[i] !== iso3) continue;
        if (h.x_km < minX) minX = h.x_km;
        if (h.x_km > maxX) maxX = h.x_km;
        if (h.y_km < minY) minY = h.y_km;
        if (h.y_km > maxY) maxY = h.y_km;
        count++;
      }
    }

    if (count === 0) return false;
    this.fitBounds(
      {
        minX: minX - radius,
        maxX: maxX + radius,
        minY: minY - radius,
        maxY: maxY + radius,
      },
      paddingPx
    );
    return true;
  }

  /**
   * Exact visible screen viewport descriptor for onscreen overlay rendering.
   * @param {number} [dpr=1]
   */
  computeScreenViewport(dpr = 1) {
    const [x0, y1] = this.screenToWorld(0, 0);
    const [x1, y0] = this.screenToWorld(this.width, this.height);
    return {
      x0,
      y0,
      x1,
      y1,
      scale: this.zoom,
      dpr,
      width: this.width,
      height: this.height,
      cssWidth: this.width,
      cssHeight: this.height,
      camX: this.x,
      camY: this.y,
      margin: 0,
    };
  }

  /**
   * Expanded offscreen cache viewport covering screen + CACHE_MARGIN CSS px on each side.
   * @param {number} [dpr=1]
   */
  computeCacheViewport(dpr = 1) {
    const margin = CACHE_MARGIN;
    const [x0, y1] = this.screenToWorld(-margin, -margin);
    const [x1, y0] = this.screenToWorld(this.width + margin, this.height + margin);
    return {
      x0,
      y0,
      x1,
      y1,
      scale: this.zoom,
      dpr,
      width: this.width,
      height: this.height,
      cssWidth: this.width + 2 * margin,
      cssHeight: this.height + 2 * margin,
      camX: this.x,
      camY: this.y,
      margin,
    };
  }

  /**
   * Return true if the camera has zoomed or panned outside the cached CACHE_MARGIN buffer.
   * @param {object|null} cacheVp
   * @param {number|null} [dpr=null]
   * @returns {boolean}
   */
  needsCacheRebuild(cacheVp, dpr = null) {
    if (!cacheVp) return true;
    if (Math.abs(this.zoom - cacheVp.scale) > cacheVp.scale * 1e-6) return true;
    if (dpr !== null && cacheVp.dpr !== undefined && dpr !== cacheVp.dpr) return true;

    const [sx0, sy1] = this.screenToWorld(0, 0);
    const [sx1, sy0] = this.screenToWorld(this.width, this.height);
    const eps = 1e-6 / Math.max(1e-6, this.zoom);

    return (
      sx0 < cacheVp.x0 - eps ||
      sx1 > cacheVp.x1 + eps ||
      sy0 < cacheVp.y0 - eps ||
      sy1 > cacheVp.y1 + eps
    );
  }
}
