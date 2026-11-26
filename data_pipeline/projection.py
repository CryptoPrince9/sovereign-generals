"""Equal Earth projection (Savric et al. 2018) and pointy-top axial hex grid generator."""

import math

R_EARTH_KM = 6371.0088

# Equal Earth polynomial constants (Savric, Patterson & Jenny 2018)
_A1 = 1.340264
_A2 = -0.081106
_A3 = 0.000893
_A4 = 0.003796
_M = math.sqrt(3.0) / 2.0


def equal_earth_km(lat: float, lon: float, lon0: float = 52.0) -> tuple[float, float]:
    """Project geographic (lat, lon) in degrees to Equal Earth (x_km, y_km)."""
    phi = math.radians(lat)
    lam = math.radians(lon - lon0)
    sin_theta = max(-1.0, min(1.0, _M * math.sin(phi)))
    theta = math.asin(sin_theta)
    t2 = theta * theta
    t6 = t2 * t2 * t2

    poly = _A1 + _A2 * t2 + t6 * (_A3 + _A4 * t2)
    dpoly = _A1 + 3.0 * _A2 * t2 + t6 * (7.0 * _A3 + 9.0 * _A4 * t2)

    x_km = R_EARTH_KM * (2.0 * _M * lam * math.cos(theta)) / (1.5 * dpoly)
    y_km = R_EARTH_KM * theta * poly
    return (x_km, y_km)


def inv_equal_earth(x_km: float, y_km: float, lon0: float = 52.0) -> tuple[float, float]:
    """Invert Equal Earth (x_km, y_km) back to geographic (lat, lon) in degrees."""
    xn = x_km / R_EARTH_KM
    yn = y_km / R_EARTH_KM

    theta = yn / _A1
    for _ in range(12):
        t2 = theta * theta
        t6 = t2 * t2 * t2
        f = theta * (_A1 + _A2 * t2 + t6 * (_A3 + _A4 * t2)) - yn
        df = _A1 + 3.0 * _A2 * t2 + t6 * (7.0 * _A3 + 9.0 * _A4 * t2)
        if abs(df) < 1e-12:
            break
        delta = f / df
        theta -= delta
        if abs(delta) < 1e-12:
            break

    t2 = theta * theta
    t6 = t2 * t2 * t2
    df = _A1 + 3.0 * _A2 * t2 + t6 * (7.0 * _A3 + 9.0 * _A4 * t2)

    sin_phi = max(-1.0, min(1.0, math.sin(theta) / _M))
    phi = math.asin(sin_phi)
    cos_theta = math.cos(theta)
    lam = (1.5 * xn * df) / (2.0 * _M * cos_theta) if abs(cos_theta) > 1e-12 else 0.0

    lat = math.degrees(phi)
    lon = lon0 + math.degrees(lam)
    return (lat, lon)


def generate_hex_grid(
    lat_min: float = -36.0,
    lat_max: float = 56.0,
    lon_min: float = -26.0,
    lon_max: float = 142.0,
    radius_km: float = 55.0,
    lon0: float = 52.0,
) -> list[dict]:
    """Generate pointy-top axial hex centers covering the geographic bounding box."""
    # Sample bounding box perimeter to cover curved Equal Earth extents accurately
    sample_pts: list[tuple[float, float]] = []
    n_steps = 40
    for i in range(n_steps + 1):
        t = i / n_steps
        lat_s = lat_min + t * (lat_max - lat_min)
        lon_s = lon_min + t * (lon_max - lon_min)
        sample_pts.append((lat_min, lon_s))
        sample_pts.append((lat_max, lon_s))
        sample_pts.append((lat_s, lon_min))
        sample_pts.append((lat_s, lon_max))

    xs, ys = zip(*(equal_earth_km(la, lo, lon0=lon0) for la, lo in sample_pts))
    x_min, x_max = min(xs), max(xs)
    y_min, y_max = min(ys), max(ys)

    w_km = math.sqrt(3.0) * radius_km
    h_km = 1.5 * radius_km

    r_min = math.floor(y_min / h_km) - 2
    r_max = math.ceil(y_max / h_km) + 2

    hexes: list[dict] = []
    for r in range(r_min, r_max + 1):
        y_km = h_km * r
        q_offset = r / 2.0
        q_min = math.floor(x_min / w_km - q_offset) - 2
        q_max = math.ceil(x_max / w_km - q_offset) + 2
        for q in range(q_min, q_max + 1):
            x_km = w_km * (q + q_offset)
            lat, lon = inv_equal_earth(x_km, y_km, lon0=lon0)
            if lat_min <= lat <= lat_max and lon_min <= lon <= lon_max:
                hexes.append(
                    {
                        "id": f"h_{q}_{r}",
                        "q": q,
                        "r": r,
                        "x_km": round(x_km, 8),
                        "y_km": round(y_km, 8),
                        "lat": round(lat, 6),
                        "lon": round(lon, 6),
                    }
                )
    return hexes
