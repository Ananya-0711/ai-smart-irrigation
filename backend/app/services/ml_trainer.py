import os
import json
import logging
from datetime import datetime
from typing import Dict, Any, Tuple, Optional
import pandas as pd
import numpy as np
import joblib

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import accuracy_score, f1_score, r2_score, mean_absolute_error

logger = logging.getLogger("ekisaan.ml")

MODEL_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "ml_models")
os.makedirs(MODEL_DIR, exist_ok=True)

CLASSIFIER_PATH = os.path.join(MODEL_DIR, "irrigation_classifier.joblib")
URGENCY_PATH = os.path.join(MODEL_DIR, "urgency_classifier.joblib")
REGRESSOR_PATH = os.path.join(MODEL_DIR, "irrigation_regressor.joblib")
METADATA_PATH = os.path.join(MODEL_DIR, "model_metadata.json")

NUMERIC_FEATURES = [
    "soil_moisture",
    "soil_temperature",
    "soil_humidity",
    "air_temperature",
    "air_humidity",
    "wind_speed",
    "rain_probability",
    "expected_rainfall",
    "hour_of_day",
    "month",
    "moisture_deficit",
]

CATEGORICAL_FEATURES = [
    "crop_type",
    "growth_stage",
    "soil_type",
]

ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES


class MLTrainerService:
    _classifier_pipeline: Optional[Pipeline] = None
    _urgency_pipeline: Optional[Pipeline] = None
    _regressor_pipeline: Optional[Pipeline] = None
    _metadata: Optional[Dict[str, Any]] = None

    @classmethod
    def load_or_train_models(cls) -> Dict[str, Any]:
        """Loads models from disk if present; otherwise trains new models."""
        if (
            os.path.exists(CLASSIFIER_PATH)
            and os.path.exists(REGRESSOR_PATH)
            and os.path.exists(METADATA_PATH)
        ):
            try:
                cls._classifier_pipeline = joblib.load(CLASSIFIER_PATH)
                cls._urgency_pipeline = joblib.load(URGENCY_PATH)
                cls._regressor_pipeline = joblib.load(REGRESSOR_PATH)
                with open(METADATA_PATH, "r") as f:
                    cls._metadata = json.load(f)
                logger.info("Loaded pre-trained ML models from disk.")
                return cls._metadata
            except Exception as e:
                logger.warning(f"Failed to load cached models: {e}. Retraining...")

        return cls.train_models()

    @classmethod
    def generate_augmented_training_data(cls) -> pd.DataFrame:
        """
        Creates a high-variance, agronomy-sound dataset covering diverse
        crops, soil profiles, and weather conditions (dry spell, monsoon, heatwave).
        """
        csv_candidates = [
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "ekisaan_irrigation_dataset.csv"),
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "ekisaan_irrigation_dataset.csv"),
        ]

        base_df = None
        for p in csv_candidates:
            if os.path.exists(p):
                try:
                    base_df = pd.read_csv(p)
                    logger.info(f"Loaded {len(base_df)} base rows from {p}")
                    break
                except Exception:
                    pass

        # Augment with synthetic agricultural scenarios to reach ~800 high-quality samples
        np.random.seed(42)
        n_synthetic = 750

        crops = ["Bt Cotton", "Groundnut", "Sugarcane", "Maize", "Wheat"]
        stages = ["Vegetative Stage", "Flowering & Boll Formation", "Pod Development Stage", "Maturity", "Seedling Stage"]
        soils = ["Black Cotton Soil (Deep Clay)", "Red Sandy Loam", "Alluvial Loam", "Clay Loam"]

        synthetic_records = []
        for _ in range(n_synthetic):
            crop = np.random.choice(crops)
            stage = np.random.choice(stages)
            soil = np.random.choice(soils)
            month = int(np.random.randint(1, 13))
            hour = int(np.random.randint(0, 24))

            # Simulate climatic conditions based on month (Indian monsoon Jun-Sep, Summer Mar-May)
            if month in [6, 7, 8, 9]:
                # Monsoon
                air_temp = float(np.random.uniform(22.0, 32.0))
                air_hum = float(np.random.uniform(65.0, 95.0))
                rain_prob = float(np.random.uniform(30.0, 95.0))
                expected_rain = float(np.random.exponential(12.0) if rain_prob > 50 else 0.0)
                soil_moisture = float(np.random.uniform(28.0, 65.0))
            elif month in [3, 4, 5]:
                # Summer / Pre-monsoon dry heat
                air_temp = float(np.random.uniform(32.0, 43.0))
                air_hum = float(np.random.uniform(20.0, 50.0))
                rain_prob = float(np.random.uniform(0.0, 20.0))
                expected_rain = 0.0
                soil_moisture = float(np.random.uniform(12.0, 35.0))
            else:
                # Winter / Post-monsoon
                air_temp = float(np.random.uniform(18.0, 30.0))
                air_hum = float(np.random.uniform(40.0, 70.0))
                rain_prob = float(np.random.uniform(0.0, 30.0))
                expected_rain = float(np.random.uniform(0.0, 3.0) if rain_prob > 25 else 0.0)
                soil_moisture = float(np.random.uniform(20.0, 45.0))

            soil_temp = float(air_temp - np.random.uniform(1.0, 4.0))
            soil_hum = float(np.clip(soil_moisture * 1.5 + np.random.normal(0, 5), 20.0, 98.0))
            wind = float(np.random.uniform(1.0, 15.0))

            # Soil target thresholds
            optimal_moisture = 40.0 if "Clay" in soil else 35.0
            deficit = float(max(0.0, round(optimal_moisture - soil_moisture, 2)))

            # Crop area in acres
            area = float(np.random.choice([1.5, 2.0, 2.5, 3.0, 4.5, 6.0]))

            # Determine ground truth targets
            if soil_moisture < 22.0 and expected_rain < 2.0:
                irr_req = 1
                urgency = 3  # Critical
                water = round(area * 4000.0 * (deficit / 20.0), 1)
            elif soil_moisture < 30.0 and rain_prob < 50.0 and expected_rain < 3.0:
                irr_req = 1
                urgency = 2  # Advisable
                water = round(area * 2600.0 * (deficit / 15.0), 1)
            elif rain_prob >= 60.0 or expected_rain >= 5.0:
                irr_req = 0
                urgency = 1  # Standby (Rain imminent)
                water = 0.0
            else:
                irr_req = 0
                urgency = 0  # Optimal
                water = 0.0

            synthetic_records.append({
                "crop_type": crop,
                "growth_stage": stage,
                "soil_type": soil,
                "soil_moisture": round(soil_moisture, 2),
                "soil_temperature": round(soil_temp, 2),
                "soil_humidity": round(soil_hum, 2),
                "air_temperature": round(air_temp, 2),
                "air_humidity": round(air_hum, 2),
                "wind_speed": round(wind, 2),
                "rain_probability": round(rain_prob, 2),
                "expected_rainfall": round(expected_rain, 2),
                "hour_of_day": hour,
                "month": month,
                "moisture_deficit": deficit,
                "irrigation_required": irr_req,
                "urgency_level": urgency,
                "recommended_water_liters": water,
            })

        synth_df = pd.DataFrame(synthetic_records)

        if base_df is not None:
            # Combine real base samples with augmented distribution
            common_cols = [c for c in ALL_FEATURES + ["irrigation_required", "urgency_level", "recommended_water_liters"] if c in base_df.columns]
            combined_df = pd.concat([base_df[common_cols], synth_df[common_cols]], ignore_index=True)
            return combined_df

        return synth_df

    @classmethod
    def train_models(cls) -> Dict[str, Any]:
        """Trains Classification and Regression pipelines and saves artifacts."""
        logger.info("Starting ML model training pipeline...")
        df = cls.generate_augmented_training_data()

        X = df[ALL_FEATURES]
        y_class = df["irrigation_required"].astype(int)
        y_urgency = df["urgency_level"].astype(int)
        y_reg = df["recommended_water_liters"].astype(float)

        # Train/Test Split
        X_train, X_test, y_train_cls, y_test_cls, y_train_urg, y_test_urg, y_train_reg, y_test_reg = train_test_split(
            X, y_class, y_urgency, y_reg, test_size=0.2, random_state=42
        )

        # Feature Preprocessing Pipeline
        preprocessor = ColumnTransformer(
            transformers=[
                ("num", StandardScaler(), NUMERIC_FEATURES),
                ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_FEATURES),
            ]
        )

        # 1. Irrigation Classifier (Binary: 0 or 1)
        classifier = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        classifier.fit(X_train, y_train_cls)
        cls_preds = classifier.predict(X_test)
        cls_acc = float(accuracy_score(y_test_cls, cls_preds))
        cls_f1 = float(f1_score(y_test_cls, cls_preds, average="weighted"))

        # 2. Urgency Classifier (Multiclass: 0, 1, 2, 3)
        urgency_clf = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        urgency_clf.fit(X_train, y_train_urg)
        urg_preds = urgency_clf.predict(X_test)
        urg_acc = float(accuracy_score(y_test_urg, urg_preds))

        # 3. Water Volume Regressor (Continuous: Liters)
        regressor = Pipeline([
            ("preprocessor", preprocessor),
            ("reg", RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        regressor.fit(X_train, y_train_reg)
        reg_preds = regressor.predict(X_test)
        reg_r2 = float(r2_score(y_test_reg, reg_preds))
        reg_mae = float(mean_absolute_error(y_test_reg, reg_preds))

        # Extract Feature Importances from Classifier
        fitted_preprocessor = classifier.named_steps["preprocessor"]
        cat_encoder = fitted_preprocessor.named_transformers_["cat"]
        encoded_cat_names = cat_encoder.get_feature_names_out(CATEGORICAL_FEATURES).tolist()
        all_encoded_names = NUMERIC_FEATURES + encoded_cat_names

        importances = classifier.named_steps["clf"].feature_importances_
        feature_ranking = sorted(
            [{"feature": name, "importance": round(float(imp), 4)} for name, imp in zip(all_encoded_names, importances)],
            key=lambda x: x["importance"],
            reverse=True,
        )[:8]

        # Save artifacts
        joblib.dump(classifier, CLASSIFIER_PATH)
        joblib.dump(urgency_clf, URGENCY_PATH)
        joblib.dump(regressor, REGRESSOR_PATH)

        metadata = {
            "model_name": "E-Kisaan Smart Irrigation Ensemble (Random Forest)",
            "version": "1.0.0",
            "trained_at": datetime.utcnow().isoformat(),
            "total_samples": len(df),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "classifier_metrics": {
                "algorithm": "RandomForestClassifier",
                "accuracy": round(cls_acc, 4),
                "f1_score": round(cls_f1, 4),
                "urgency_accuracy": round(urg_acc, 4),
            },
            "regressor_metrics": {
                "algorithm": "RandomForestRegressor",
                "r2_score": round(reg_r2, 4),
                "mae_liters": round(reg_mae, 1),
            },
            "top_features": feature_ranking,
            "status": "Ready & Serving",
        }

        with open(METADATA_PATH, "w") as f:
            json.dump(metadata, f, indent=2)

        cls._classifier_pipeline = classifier
        cls._urgency_pipeline = urgency_clf
        cls._regressor_pipeline = regressor
        cls._metadata = metadata

        logger.info(
            f"Model training complete! Accuracy: {cls_acc*100:.2f}%, R2: {reg_r2:.4f}, Samples: {len(df)}"
        )
        return metadata

    @classmethod
    def get_metadata(cls) -> Dict[str, Any]:
        if cls._metadata is None:
            cls.load_or_train_models()
        return cls._metadata or {}

    @classmethod
    def predict(cls, features: Dict[str, Any]) -> Dict[str, Any]:
        """Runs trained ML pipelines on input payload."""
        if cls._classifier_pipeline is None or cls._regressor_pipeline is None:
            cls.load_or_train_models()

        moisture = float(features.get("soil_moisture", 30.0))
        optimal_target = 40.0
        deficit = float(features.get("moisture_deficit", max(0.0, round(optimal_target - moisture, 2))))

        row = {
            "crop_type": str(features.get("crop_type", "Bt Cotton")),
            "growth_stage": str(features.get("growth_stage", "Vegetative Stage")),
            "soil_type": str(features.get("soil_type", "Black Cotton Soil (Deep Clay)")),
            "soil_moisture": moisture,
            "soil_temperature": float(features.get("soil_temperature", 25.0)),
            "soil_humidity": float(features.get("soil_humidity", 70.0)),
            "air_temperature": float(features.get("air_temperature", 27.5)),
            "air_humidity": float(features.get("air_humidity", 55.0)),
            "wind_speed": float(features.get("wind_speed", 3.0)),
            "rain_probability": float(features.get("rain_probability", 20.0)),
            "expected_rainfall": float(features.get("expected_rainfall", 0.0)),
            "hour_of_day": int(features.get("hour_of_day", datetime.utcnow().hour)),
            "month": int(features.get("month", datetime.utcnow().month)),
            "moisture_deficit": deficit,
        }

        input_df = pd.DataFrame([row])

        # Inference
        irr_pred = int(cls._classifier_pipeline.predict(input_df)[0])
        prob = cls._classifier_pipeline.predict_proba(input_df)[0]
        confidence = float(max(prob))

        urg_pred = int(cls._urgency_pipeline.predict(input_df)[0])
        water_pred = float(max(0.0, round(float(cls._regressor_pipeline.predict(input_df)[0]), 1)))

        urgency_labels = {
            0: "Optimal (No action)",
            1: "Standby (Rain expected, wait)",
            2: "Advisable (Routine cycle)",
            3: "Critical (Wilting risk, cycle now)",
        }
        urg_label = urgency_labels.get(urg_pred, "Advisable")

        # Dynamic advice message for farmers
        if irr_pred == 1:
            if urg_pred == 3:
                action = f"Immediate Irrigation Required! Root moisture ({moisture}%) is in critical depletion zone. Dispense {water_pred:,.0f} L."
            else:
                action = f"Irrigation Advisable. Root moisture ({moisture}%) below optimal. Dispense {water_pred:,.0f} L via drip."
        elif urg_pred == 1:
            action = f"Irrigation Suspended. Rain probability is {row['rain_probability']}%. Conserve water and monitor precipitation."
        else:
            action = f"No Irrigation Needed. Soil moisture ({moisture}%) is in the optimal range for {row['crop_type']}."

        return {
            "irrigation_required": irr_pred,
            "confidence": round(confidence, 3),
            "urgency_level": urg_pred,
            "urgency_label": urg_label,
            "recommended_water_liters": water_pred,
            "action": action,
            "model_version": cls._metadata.get("version", "1.0.0") if cls._metadata else "1.0.0",
            "features_used": row,
        }
