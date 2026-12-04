from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Response, Body
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farmer
from app.services.ml_dataset_service import MLDatasetService
from app.services.ml_trainer import MLTrainerService
from app.api.auth import get_current_farmer

router = APIRouter(prefix="/ml", tags=["Machine Learning Dataset & Prediction"])


@router.get("/model-info")
def get_ml_model_info(current_farmer: Farmer = Depends(get_current_farmer)):
    """
    Returns the metadata, status, accuracy, and feature importances
    of the trained Random Forest Smart Irrigation Ensemble.
    """
    return MLTrainerService.get_metadata()


@router.post("/train")
def train_ml_models(current_farmer: Farmer = Depends(get_current_farmer)):
    """
    Triggers on-demand training of the Dual Machine Learning Models
    (Irrigation Classifier + Water Volume Regressor).
    """
    metadata = MLTrainerService.train_models()
    return {
        "success": True,
        "message": "ML models trained and deployed successfully.",
        "metadata": metadata,
    }


@router.post("/predict")
def predict_irrigation(
    payload: Dict[str, Any] = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
):
    """
    Runs real-time ML inference using the trained Random Forest pipelines.
    Inputs: soil moisture, soil temperature, air temperature, air humidity,
            wind speed, rain probability, crop type, growth stage, soil type.
    Outputs: irrigation_required (0/1), urgency_level (0-3), recommended_water_liters,
             confidence score, and agronomic action explanation.
    """
    return MLTrainerService.predict(payload)


@router.get("/dataset")
def get_ml_dataset(
    limit: int = Query(200, ge=1, le=2000, description="Max training samples to return"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Returns structured agricultural training dataset joining sensor telemetry,
    crop stages, soil types, and weather forecasts with calculated ground truth targets,
    scoped to the authenticated farmer.
    """
    return MLDatasetService.get_dataset(db=db, limit=limit, farmer_id=current_farmer.id)


@router.get("/dataset/export")
def export_ml_dataset_csv(
    limit: int = Query(1000, ge=1, le=5000, description="Max samples to export in CSV"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Directly download training dataset as CSV for pandas / Scikit-learn / XGBoost training,
    scoped to the authenticated farmer.
    """
    csv_content = MLDatasetService.export_csv(db=db, limit=limit, farmer_id=current_farmer.id)
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=ekisaan_irrigation_dataset.csv"
        },
    )


@router.get("/schema")
def get_ml_feature_schema():
    """
    Returns feature definitions, normalization bounds, and target specs for ML model training.
    """
    return {
        "features": {
            "soil_moisture": {"type": "float", "range": [0.0, 100.0], "unit": "%"},
            "soil_temperature": {"type": "float", "range": [-5.0, 50.0], "unit": "°C"},
            "soil_humidity": {"type": "float", "range": [0.0, 100.0], "unit": "%"},
            "air_temperature": {"type": "float", "range": [10.0, 48.0], "unit": "°C"},
            "air_humidity": {"type": "float", "range": [10.0, 100.0], "unit": "%"},
            "wind_speed": {"type": "float", "range": [0.0, 30.0], "unit": "m/s"},
            "rain_probability": {"type": "float", "range": [0.0, 100.0], "unit": "%"},
            "expected_rainfall": {"type": "float", "range": [0.0, 150.0], "unit": "mm"},
            "crop_type": {"type": "categorical", "values": ["Bt Cotton", "Groundnut", "Sugarcane", "Maize"]},
            "growth_stage": {"type": "categorical", "values": ["Vegetative Stage", "Flowering & Boll Formation", "Pod Development Stage", "Maturity"]},
            "soil_type": {"type": "categorical", "values": ["Black Cotton Soil (Deep Clay)", "Red Sandy Loam", "Alluvial Loam"]},
            "hour_of_day": {"type": "integer", "range": [0, 23]},
            "month": {"type": "integer", "range": [1, 12]},
            "moisture_deficit": {"type": "float", "description": "optimal_target_40% - current_moisture"},
        },
        "target_variables": {
            "irrigation_required": {
                "type": "binary_classification",
                "values": [0, 1],
                "description": "0 = Soil has adequate moisture or rain imminent; 1 = Irrigation needed",
            },
            "urgency_level": {
                "type": "multiclass_classification",
                "classes": {
                    "0": "Optimal (No action)",
                    "1": "Standby (Rain expected, wait)",
                    "2": "Advisable (Routine cycle)",
                    "3": "Critical (Permanent wilting risk, immediate cycle)",
                },
            },
            "recommended_water_liters": {
                "type": "regression",
                "unit": "Liters",
                "description": "Recommended volume of water to replenish root zone",
            },
        },
    }
