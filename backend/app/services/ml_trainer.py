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
from xgboost import XGBClassifier, XGBRegressor
from app.services.lstm_model import LSTMTrainer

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

        # ==========================================
        # 1. TRAIN RANDOM FOREST ENSEMBLE
        # ==========================================
        logger.info("Phase 1: Training Random Forest Ensemble...")
        rf_classifier = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        rf_classifier.fit(X_train, y_train_cls)
        rf_cls_preds = rf_classifier.predict(X_test)
        rf_cls_acc = float(accuracy_score(y_test_cls, rf_cls_preds))
        rf_cls_f1 = float(f1_score(y_test_cls, rf_cls_preds, average="weighted"))

        rf_urgency = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        rf_urgency.fit(X_train, y_train_urg)
        rf_urg_preds = rf_urgency.predict(X_test)
        rf_urg_acc = float(accuracy_score(y_test_urg, rf_urg_preds))

        rf_regressor = Pipeline([
            ("preprocessor", preprocessor),
            ("reg", RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)),
        ])
        rf_regressor.fit(X_train, y_train_reg)
        rf_reg_preds = rf_regressor.predict(X_test)
        rf_r2 = float(r2_score(y_test_reg, rf_reg_preds))
        rf_mae = float(mean_absolute_error(y_test_reg, rf_reg_preds))

        # ==========================================
        # 2. TRAIN XGBOOST GRADIENT BOOSTING
        # ==========================================
        logger.info("Phase 2: Training XGBoost Gradient Boosting Models...")
        xgb_classifier = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.08, random_state=42, eval_metric="logloss")),
        ])
        xgb_classifier.fit(X_train, y_train_cls)
        xgb_cls_preds = xgb_classifier.predict(X_test)
        xgb_cls_acc = float(accuracy_score(y_test_cls, xgb_cls_preds))
        xgb_cls_f1 = float(f1_score(y_test_cls, xgb_cls_preds, average="weighted"))

        xgb_urgency = Pipeline([
            ("preprocessor", preprocessor),
            ("clf", XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.08, random_state=42, eval_metric="mlogloss")),
        ])
        xgb_urgency.fit(X_train, y_train_urg)
        xgb_urg_preds = xgb_urgency.predict(X_test)
        xgb_urg_acc = float(accuracy_score(y_test_urg, xgb_urg_preds))

        xgb_regressor = Pipeline([
            ("preprocessor", preprocessor),
            ("reg", XGBRegressor(n_estimators=100, max_depth=5, learning_rate=0.08, random_state=42)),
        ])
        xgb_regressor.fit(X_train, y_train_reg)
        xgb_reg_preds = xgb_regressor.predict(X_test)
        xgb_r2 = float(r2_score(y_test_reg, xgb_reg_preds))
        xgb_mae = float(mean_absolute_error(y_test_reg, xgb_reg_preds))

        # ==========================================
        # 3. TRAIN PYTORCH LSTM NEURAL NETWORK
        # ==========================================
        logger.info("Phase 3: Training PyTorch LSTM Neural Network...")
        lstm_metrics = LSTMTrainer.train_and_evaluate(
            preprocessor=preprocessor,
            X_train=X_train,
            X_test=X_test,
            y_train_cls=y_train_cls,
            y_test_cls=y_test_cls,
            y_train_urg=y_train_urg,
            y_test_urg=y_test_urg,
            y_train_reg=y_train_reg,
            y_test_reg=y_test_reg,
            model_dir=MODEL_DIR,
            epochs=60,
        )

        # Champion Selection (compare accuracy and R²)
        xgb_score = (xgb_cls_acc * 0.5) + (max(0.0, xgb_r2) * 0.5)
        rf_score = (rf_cls_acc * 0.5) + (max(0.0, rf_r2) * 0.5)
        lstm_score = (lstm_metrics["classifier_accuracy"] * 0.5) + (max(0.0, lstm_metrics["regressor_r2"]) * 0.5)
        champion_name = max(
            [("XGBoost", xgb_score), ("Random Forest", rf_score), ("LSTM (PyTorch)", lstm_score)],
            key=lambda x: x[1],
        )[0]

        # Active pipeline to serve (XGBoost is prioritized)
        active_classifier = xgb_classifier
        active_urgency = xgb_urgency
        active_regressor = xgb_regressor
        active_algorithm = "XGBoost (Extreme Gradient Boosting)"

        # Extract Feature Importances from XGBoost / Random Forest
        fitted_preprocessor = active_classifier.named_steps["preprocessor"]
        cat_encoder = fitted_preprocessor.named_transformers_["cat"]
        encoded_cat_names = cat_encoder.get_feature_names_out(CATEGORICAL_FEATURES).tolist()
        all_encoded_names = NUMERIC_FEATURES + encoded_cat_names

        importances = active_classifier.named_steps["clf"].feature_importances_
        feature_ranking = sorted(
            [{"feature": name, "importance": round(float(imp), 4)} for name, imp in zip(all_encoded_names, importances)],
            key=lambda x: x["importance"],
            reverse=True,
        )[:8]

        # Save active serving artifacts
        joblib.dump(active_classifier, CLASSIFIER_PATH)
        joblib.dump(active_urgency, URGENCY_PATH)
        joblib.dump(active_regressor, REGRESSOR_PATH)

        # Save individual model backups
        rf_path = os.path.join(MODEL_DIR, "random_forest_classifier.joblib")
        xgb_path = os.path.join(MODEL_DIR, "xgboost_classifier.joblib")
        joblib.dump(rf_classifier, rf_path)
        joblib.dump(xgb_classifier, xgb_path)

        metadata = {
            "model_name": "E-Kisaan Smart Irrigation Tri-Model Pipeline (Random Forest, XGBoost & PyTorch LSTM)",
            "version": "2.1.0",
            "active_model": active_algorithm,
            "champion_model": champion_name,
            "trained_at": datetime.utcnow().isoformat(),
            "total_samples": len(df),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "models_trained": ["Random Forest", "XGBoost", "LSTM (PyTorch)"],
            "random_forest": {
                "algorithm": "RandomForest (n_estimators=100, max_depth=8)",
                "classifier_accuracy": round(rf_cls_acc, 4),
                "classifier_f1": round(rf_cls_f1, 4),
                "urgency_accuracy": round(rf_urg_acc, 4),
                "regressor_r2": round(rf_r2, 4),
                "regressor_mae_liters": round(rf_mae, 1),
            },
            "xgboost": {
                "algorithm": "XGBoost (n_estimators=100, max_depth=5, lr=0.08)",
                "classifier_accuracy": round(xgb_cls_acc, 4),
                "classifier_f1": round(xgb_cls_f1, 4),
                "urgency_accuracy": round(xgb_urg_acc, 4),
                "regressor_r2": round(xgb_r2, 4),
                "regressor_mae_liters": round(xgb_mae, 1),
            },
            "lstm": lstm_metrics,
            "comparison": {
                "accuracy": {
                    "random_forest": f"{rf_cls_acc * 100:.2f}%",
                    "xgboost": f"{xgb_cls_acc * 100:.2f}%",
                    "lstm": f"{lstm_metrics['classifier_accuracy'] * 100:.2f}%",
                    "delta": f"{(xgb_cls_acc - rf_cls_acc) * 100:+.2f}%",
                },
                "f1_score": {
                    "random_forest": round(rf_cls_f1, 4),
                    "xgboost": round(xgb_cls_f1, 4),
                    "lstm": lstm_metrics["classifier_f1"],
                },
                "r2_score": {
                    "random_forest": round(rf_r2, 4),
                    "xgboost": round(xgb_r2, 4),
                    "lstm": lstm_metrics["regressor_r2"],
                    "delta": f"{(xgb_r2 - rf_r2):+.4f}",
                },
                "mae_liters": {
                    "random_forest": f"{rf_mae:.1f} L",
                    "xgboost": f"{xgb_mae:.1f} L",
                    "lstm": f"{lstm_metrics['regressor_mae_liters']:.1f} L",
                },
            },
            "classifier_metrics": {
                "algorithm": active_algorithm,
                "accuracy": round(xgb_cls_acc, 4),
                "f1_score": round(xgb_cls_f1, 4),
                "urgency_accuracy": round(xgb_urg_acc, 4),
            },
            "regressor_metrics": {
                "algorithm": active_algorithm,
                "r2_score": round(xgb_r2, 4),
                "mae_liters": round(xgb_mae, 1),
            },
            "top_features": feature_ranking,
            "status": "Ready & Serving",
        }

        with open(METADATA_PATH, "w") as f:
            json.dump(metadata, f, indent=2)

        cls._classifier_pipeline = active_classifier
        cls._urgency_pipeline = active_urgency
        cls._regressor_pipeline = active_regressor
        cls._metadata = metadata

        logger.info(
            f"Dual model training complete! RF Acc: {rf_cls_acc*100:.2f}%, XGB Acc: {xgb_cls_acc*100:.2f}%, Winner: {champion_name}"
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

        # Inference (supports optional model="lstm" selection, plus returns lstm_prediction)
        requested_model = str(features.get("model", "xgboost")).lower()
        lstm_out = LSTMTrainer.predict_sequence(MODEL_DIR, input_df)

        if requested_model == "lstm" and lstm_out is not None:
            irr_pred = lstm_out["irrigation_required"]
            confidence = lstm_out["confidence"]
            urg_pred = lstm_out["urgency_level"]
            water_pred = lstm_out["recommended_water_liters"]
            used_engine = "LSTM (PyTorch)"
        else:
            irr_pred = int(cls._classifier_pipeline.predict(input_df)[0])
            prob = cls._classifier_pipeline.predict_proba(input_df)[0]
            confidence = float(max(prob))
            urg_pred = int(cls._urgency_pipeline.predict(input_df)[0])
            water_pred = float(max(0.0, round(float(cls._regressor_pipeline.predict(input_df)[0]), 1)))
            used_engine = "XGBoost"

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
            "model_used": used_engine,
            "lstm_prediction": lstm_out,
            "model_version": cls._metadata.get("version", "2.1.0") if cls._metadata else "2.1.0",
            "features_used": row,
        }
