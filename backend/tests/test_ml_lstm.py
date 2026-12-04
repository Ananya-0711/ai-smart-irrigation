import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.ml_trainer import MLTrainerService


def test_lstm_and_xgboost_predict():
    payload = {
        "soil_moisture": 21.0,
        "soil_temperature": 27.0,
        "air_temperature": 33.0,
        "air_humidity": 42.0,
        "rain_probability": 5.0,
        "expected_rainfall": 0.0,
        "crop_type": "Bt Cotton",
        "growth_stage": "Flowering & Boll Formation",
        "soil_type": "Black Cotton Soil (Deep Clay)",
        "model": "lstm",
    }
    res = MLTrainerService.predict(payload)
    assert res["model_used"] == "LSTM (PyTorch)"
    assert res["irrigation_required"] in (0, 1)
    assert res["urgency_level"] in (0, 1, 2, 3)
    assert res["recommended_water_liters"] >= 0.0
    assert res["lstm_prediction"] is not None
