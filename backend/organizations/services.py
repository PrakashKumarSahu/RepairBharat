import logging
import math
import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two WGS84 coordinates in kilometers."""
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def discover_external_shops(city: str = "Mumbai", specialty: str = "electronics", lat: float = 19.0760, lng: float = 72.8777):
    """
    Discover nearby repair workshops using Google Places (if GOOGLE_PLACES_API_KEY is set),
    or cached OpenStreetMap Nominatim/Overpass fallback (free, no key required).
    Returns a list of normalized read-only external merchant dictionaries.
    """
    cache_key = f"ext_shops:{city.lower()}:{specialty.lower()}:{round(lat, 2)}:{round(lng, 2)}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    api_key = getattr(settings, "GOOGLE_PLACES_API_KEY", "")
    results_out = []

    if api_key:
        try:
            resp = requests.get(
                "https://maps.googleapis.com/maps/api/place/textsearch/json",
                params={"query": f"{specialty} repair in {city}", "key": api_key},
                timeout=4,
            )
            if resp.status_code == 200:
                for idx, place in enumerate(resp.json().get("results", [])[:10]):
                    name = (place.get("name") or "").strip()
                    if not name:
                        continue
                    loc = place.get("geometry", {}).get("location", {})
                    p_lat = float(loc.get("lat", lat))
                    p_lng = float(loc.get("lng", lng))
                    results_out.append({
                        "id": f"google_place_{place.get('place_id', idx)}",
                        "name": name,
                        "address": place.get("formatted_address", f"{city}, India"),
                        "city": city,
                        "phone": "",
                        "specialties": specialty,
                        "rating": float(place.get("rating", 4.2)),
                        "reviews_count": int(place.get("user_ratings_total", 0)),
                        "latitude": p_lat,
                        "longitude": p_lng,
                        "distance": haversine_km(lat, lng, p_lat, p_lng),
                        "is_local_db": False,
                        "organization_name": "Google Maps Directory",
                    })
        except Exception as exc:
            logger.warning("Google Places lookup failed: %s", exc)
    else:
        # Free OpenStreetMap Nominatim search fallback (polite timeout + User-Agent)
        try:
            resp = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "q": f"mobile laptop electronics repair {city} India",
                    "format": "json",
                    "limit": 8,
                    "addressdetails": 1,
                },
                headers={"User-Agent": "RepairBharat/2.0 (workshop-discovery)"},
                timeout=4,
            )
            if resp.status_code == 200:
                for idx, place in enumerate(resp.json()):
                    display_name = (place.get("display_name") or "").strip()
                    name = (place.get("name") or display_name.split(",")[0] or "").strip()
                    if not name:
                        continue
                    p_lat = float(place.get("lat", lat))
                    p_lng = float(place.get("lon", lng))
                    results_out.append({
                        "id": f"osm_place_{place.get('place_id', idx)}",
                        "name": name,
                        "address": display_name,
                        "city": city,
                        "phone": "",
                        "specialties": specialty,
                        "rating": 4.2,
                        "reviews_count": 0,
                        "latitude": p_lat,
                        "longitude": p_lng,
                        "distance": haversine_km(lat, lng, p_lat, p_lng),
                        "is_local_db": False,
                        "organization_name": "OpenStreetMap Directory",
                    })
        except Exception as exc:
            logger.debug("OSM Nominatim discovery skipped/failed: %s", exc)

    cache.set(cache_key, results_out, timeout=900)  # 15-minute cache
    return results_out
