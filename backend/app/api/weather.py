from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farmer
from app.schemas.schemas import WeatherResponse
from app.services.weather_service import WeatherService
from app.api.auth import get_current_farmer
from app.api.deps import verify_field_ownership

router = APIRouter(prefix="/weather", tags=["Weather Integration"])


@router.get("/forecast", response_model=WeatherResponse)
@router.get("/current", response_model=WeatherResponse)
def get_weather_forecast(
    lat: Optional[float] = Query(default=None, description="Field latitude (e.g. 15.4589 for Dharwad)"),
    lon: Optional[float] = Query(default=None, description="Field longitude (e.g. 75.0078 for Dharwad)"),
    field_id: Optional[str] = Query(default=None, description="Optional Field ID to retrieve exact registered area weather"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Fetch agricultural weather forecasts for a registered field or area.
    Features:
    - Automatically resolves exact coordinates for the selected field_id if provided (verifying ownership).
    - Queries OpenWeatherMap using the field's precise geographic location (lat/lon).
    - In-memory spatial TTL caching (30 min) to minimize third-party API consumption.
    - Graceful fallback with localized agricultural simulation if network is offline.
    """
    target_lat = lat if isinstance(lat, (int, float)) else None
    target_lon = lon if isinstance(lon, (int, float)) else None
    target_field = field_id if isinstance(field_id, str) and field_id.strip() else None

    if target_field:
        f = verify_field_ownership(db, target_field, current_farmer.id)
        target_lat = f.latitude
        target_lon = f.longitude

    if target_lat is None:
        target_lat = 15.4589
    if target_lon is None:
        target_lon = 75.0078

    return WeatherService.get_weather(lat=float(target_lat), lon=float(target_lon), db=db)


@router.get("/{field_id}", response_model=WeatherResponse)
def get_weather_by_field(
    field_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Fetch agricultural weather forecast for a specific registered field ID owned by the farmer.
    """
    f = verify_field_ownership(db, field_id, current_farmer.id)
    return WeatherService.get_weather(lat=float(f.latitude), lon=float(f.longitude), db=db)
