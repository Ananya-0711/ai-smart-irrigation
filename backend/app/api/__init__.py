from app.api.auth import router as auth_router
from app.api.farms import router as farms_router
from app.api.fields import router as fields_router
from app.api.sensors import router as sensors_router
from app.api.readings import router as readings_router
from app.api.weather import router as weather_router
from app.api.dashboard import router as dashboard_router
from app.api.ml import router as ml_router
from app.api.sarvam import router as sarvam_router
from app.api.irrigation import router as irrigation_router
from app.api.alerts import router as alerts_router

__all__ = [
    "auth_router",
    "farms_router",
    "fields_router",
    "sensors_router",
    "readings_router",
    "weather_router",
    "dashboard_router",
    "ml_router",
    "sarvam_router",
    "irrigation_router",
    "alerts_router",
]
