from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.schemas import WeatherResponse
from app.services.weather_service import WeatherService

router = APIRouter(prefix="/weather", tags=["Weather Integration"])


@router.get("/forecast", response_model=WeatherResponse)
@router.get("/current", response_model=WeatherResponse)
def get_weather_forecast(
    lat: float = Query(15.4589, description="Field latitude (e.g. 15.4589 for Dharwad)"),
    lon: float = Query(75.0078, description="Field longitude (e.g. 75.0078 for Dharwad)"),
    db: Session = Depends(get_db)
):
    """
    Fetch agricultural weather forecasts for a registered field.
    Features:
    - In-memory spatial TTL caching (30 min) to avoid repeated third-party API calls.
    - OpenWeatherMap integration via backend .env configuration.
    - Graceful fallback with localized agricultural simulation if offline.
    """
    return WeatherService.get_weather(lat=lat, lon=lon, db=db)

