import os
import json
import logging
from datetime import datetime, timedelta
from typing import Dict, Any, Tuple, Optional, List
import pandas as pd
import numpy as np
import joblib

from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from xgboost import XGBClassifier, XGBRegressor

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
    "last_irrigation_liters",
    "hours_since_last_irrigation",
    "water_usage_7d_liters",
    "moisture_trend_delta",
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

        # Augment with chronological field sequences (~750 samples across 15 virtual fields)
        np.random.seed(42)
        n_fields = 15
        steps_per_field = 50

        crops = ["Bt Cotton", "Groundnut", "Sugarcane", "Maize", "Wheat"]
        stages = ["Vegetative Stage", "Flowering & Boll Formation", "Pod Development Stage", "Maturity", "Seedling Stage"]
        soils = ["Black Cotton Soil (Deep Clay)", "Red Sandy Loam", "Alluvial Loam", "Clay Loam"]

        base_start = datetime(2026, 1, 1, 6, 0, 0)
        synthetic_records = []
        for f_idx in range(n_fields):
            field_tag = f"SYNTH_FIELD_{f_idx + 1:02d}"
            crop = crops[f_idx % len(crops)]
            soil = soils[f_idx % len(soils)]
            area = float(np.random.choice([1.5, 2.0, 2.5, 3.0, 4.5, 6.0]))
            optimal_moisture = 40.0 if "Clay" in soil else 35.0
            soil_moisture = float(np.random.uniform(24.0, 46.0))
            last_irr_liters = 0.0
            last_irr_ts: Optional[datetime] = None
            recent_execs: List[Tuple[datetime, float]] = []

            for step in range(steps_per_field):
                cur_ts = base_start + timedelta(days=step * 7, hours=(step * 3) % 24)
                month = cur_ts.month
                hour = cur_ts.hour
                stage = stages[min(len(stages) - 1, step // 10)]

                if month in [6, 7, 8, 9]:
                    air_temp = float(np.random.uniform(22.0, 32.0))
                    air_hum = float(np.random.uniform(65.0, 95.0))
                    rain_prob = float(np.random.uniform(30.0, 95.0))
                    expected_rain = float(np.random.exponential(12.0) if rain_prob > 50 else 0.0)
                elif month in [3, 4, 5]:
                    air_temp = float(np.random.uniform(32.0, 43.0))
                    air_hum = float(np.random.uniform(20.0, 50.0))
                    rain_prob = float(np.random.uniform(0.0, 20.0))
                    expected_rain = 0.0
                else:
                    air_temp = float(np.random.uniform(18.0, 30.0))
                    air_hum = float(np.random.uniform(40.0, 70.0))
                    rain_prob = float(np.random.uniform(0.0, 30.0))
                    expected_rain = float(np.random.uniform(0.0, 3.0) if rain_prob > 25 else 0.0)

                prev_moisture = soil_moisture
                # Natural depletion + rain recharge
                depletion = np.random.uniform(1.5, 5.5) if expected_rain < 2.0 else -min(15.0, expected_rain * 0.8)
                soil_moisture = float(np.clip(soil_moisture - depletion + np.random.normal(0, 1.5), 12.0, 65.0))
                moisture_delta = round(soil_moisture - prev_moisture, 2)

                soil_temp = float(air_temp - np.random.uniform(1.0, 4.0))
                soil_hum = float(np.clip(soil_moisture * 1.5 + np.random.normal(0, 5), 20.0, 98.0))
                wind = float(np.random.uniform(1.0, 15.0))
                deficit = float(max(0.0, round(optimal_moisture - soil_moisture, 2)))

                hours_since = (
                    round((cur_ts - last_irr_ts).total_seconds() / 3600.0, 1)
                    if last_irr_ts is not None
                    else 72.0
                )
                week_ago = cur_ts - timedelta(days=7)
                water_7d = round(sum(w for t, w in recent_execs if t >= week_ago), 1)

                if soil_moisture < 22.0 and expected_rain < 2.0:
                    irr_req = 1
                    urgency = 3
                    water = round(area * 4000.0 * (deficit / 20.0), 1)
                elif soil_moisture < 30.0 and rain_prob < 50.0 and expected_rain < 3.0:
                    irr_req = 1
                    urgency = 2
                    water = round(area * 2600.0 * (deficit / 15.0), 1)
                elif rain_prob >= 60.0 or expected_rain >= 5.0:
                    irr_req = 0
                    urgency = 1
                    water = 0.0
                else:
                    irr_req = 0
                    urgency = 0
                    water = 0.0

                # Simulate realistic IoT probe & weather forecast observation noise
                # so the model is trained/evaluated on noisy telemetry rather than
                # noiseless copies of the agronomic threshold variables.
                obs_moisture = float(np.clip(soil_moisture + np.random.normal(0.0, 1.4), 10.0, 68.0))
                obs_deficit = float(max(0.0, round(optimal_moisture - obs_moisture, 2)))
                obs_rain_prob = float(np.clip(rain_prob + np.random.normal(0.0, 5.0), 0.0, 100.0))
                obs_expected_rain = float(max(0.0, expected_rain + np.random.normal(0.0, 0.5)))

                synthetic_records.append({
                    "timestamp": cur_ts.isoformat(),
                    "field_id": field_tag,
                    "crop_type": crop,
                    "growth_stage": stage,
                    "soil_type": soil,
                    "soil_moisture": round(obs_moisture, 2),
                    "soil_temperature": round(soil_temp, 2),
                    "soil_humidity": round(soil_hum, 2),
                    "air_temperature": round(air_temp, 2),
                    "air_humidity": round(air_hum, 2),
                    "wind_speed": round(wind, 2),
                    "rain_probability": round(obs_rain_prob, 2),
                    "expected_rainfall": round(obs_expected_rain, 2),
                    "hour_of_day": hour,
                    "month": month,
                    "moisture_deficit": obs_deficit,
                    "last_irrigation_liters": last_irr_liters,
                    "hours_since_last_irrigation": hours_since,
                    "water_usage_7d_liters": water_7d,
                    "moisture_trend_delta": moisture_delta,
                    "irrigation_required": irr_req,
                    "urgency_level": urgency,
                    "recommended_water_liters": water,
                })

                # Simulate irrigation replenishment for next step when irrigated
                if irr_req == 1 and water > 0:
                    last_irr_liters = water
                    last_irr_ts = cur_ts
                    recent_execs.append((cur_ts, water))
                    soil_moisture = float(np.clip(soil_moisture + 14.0, 12.0, 50.0))

        synth_df = pd.DataFrame(synthetic_records)

        if base_df is not None:
            for col, default_val in [
                ("timestamp", datetime(2026, 1, 1).isoformat()),
                ("field_id", "CSV_FIELD"),
                ("last_irrigation_liters", 0.0),
                ("hours_since_last_irrigation", 72.0),
                ("water_usage_7d_liters", 0.0),
                ("moisture_trend_delta", 0.0),
            ]:
                if col not in base_df.columns:
                    base_df[col] = default_val
            req_cols = ["timestamp", "field_id"] + ALL_FEATURES + [
                "irrigation_required",
                "urgency_level",
                "recommended_water_liters",
            ]
            common_cols = [c for c in req_cols if c in base_df.columns]
            combined_df = pd.concat([base_df[common_cols], synth_df[common_cols]], ignore_index=True)
            return combined_df

        return synth_df

    @classmethod
    def train_models(cls) -> Dict[str, Any]:
        """Trains Classification and Regression pipelines and saves artifacts."""
        logger.info("Starting ML model training pipeline...")
        df = cls.generate_augmented_training_data()
        if "timestamp" in df.columns:
            df = df.sort_values(["field_id", "timestamp"] if "field_id" in df.columns else ["timestamp"]).reset_index(drop=True)

        # Per-field chronological split (first 80% -> train, last 20% -> test)
        train_indices: List[int] = []
        test_indices: List[int] = []
        if "field_id" in df.columns:
            for _, grp in df.groupby("field_id", sort=False):
                idxs = grp.index.tolist()
                split_pt = max(1, int(len(idxs) * 0.8))
                train_indices.extend(idxs[:split_pt])
                test_indices.extend(idxs[split_pt:])
        else:
            split_pt = max(1, int(len(df) * 0.8))
            train_indices = list(range(split_pt))
            test_indices = list(range(split_pt, len(df)))

        train_df = df.loc[train_indices].reset_index(drop=True)
        test_df = df.loc[test_indices].reset_index(drop=True)

        X_train = train_df[ALL_FEATURES]
        X_test = test_df[ALL_FEATURES]
        y_train_cls = train_df["irrigation_required"].astype(int)
        y_test_cls = test_df["irrigation_required"].astype(int)
        y_train_urg = train_df["urgency_level"].astype(int)
        y_test_urg = test_df["urgency_level"].astype(int)
        y_train_reg = train_df["recommended_water_liters"].astype(float)
        y_test_reg = test_df["recommended_water_liters"].astype(float)
        train_groups = train_df["field_id"].astype(str).tolist() if "field_id" in train_df.columns else ["default"] * len(train_df)
        test_groups = test_df["field_id"].astype(str).tolist() if "field_id" in test_df.columns else ["default"] * len(test_df)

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
        rf_cls_prec = float(precision_score(y_test_cls, rf_cls_preds, average="weighted", zero_division=0))
        rf_cls_rec = float(recall_score(y_test_cls, rf_cls_preds, average="weighted", zero_division=0))
        rf_cls_f1 = float(f1_score(y_test_cls, rf_cls_preds, average="weighted", zero_division=0))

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
        rf_rmse = float(np.sqrt(mean_squared_error(y_test_reg, rf_reg_preds)))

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
        xgb_cls_prec = float(precision_score(y_test_cls, xgb_cls_preds, average="weighted", zero_division=0))
        xgb_cls_rec = float(recall_score(y_test_cls, xgb_cls_preds, average="weighted", zero_division=0))
        xgb_cls_f1 = float(f1_score(y_test_cls, xgb_cls_preds, average="weighted", zero_division=0))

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
        xgb_rmse = float(np.sqrt(mean_squared_error(y_test_reg, xgb_reg_preds)))

        # ==========================================
        # 3. TRAIN PYTORCH LSTM NEURAL NETWORK
        # ==========================================
        logger.info("Phase 3: Training PyTorch LSTM Neural Network (seq_len=7)...")
        from app.services.lstm_model import LSTMTrainer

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
            seq_len=7,
            train_groups=train_groups,
            test_groups=test_groups,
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
            "version": "2.2.0",
            "active_model": active_algorithm,
            "champion_model": champion_name,
            "evaluation_type": "synthetic_and_augmented",
            "evaluation_note": (
                "Evaluated with chronological split on augmented/synthetic threshold-labeled sequences; "
                "high synthetic accuracy reflects deterministic agronomic rules, not real-world field ground truth."
            ),
            "trained_at": datetime.utcnow().isoformat(),
            "total_samples": len(df),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "feature_count": len(ALL_FEATURES),
            "models_trained": ["Random Forest", "XGBoost", "LSTM (PyTorch)"],
            "random_forest": {
                "algorithm": "RandomForest (n_estimators=100, max_depth=8)",
                "classifier_accuracy": round(rf_cls_acc, 4),
                "classifier_precision": round(rf_cls_prec, 4),
                "classifier_recall": round(rf_cls_rec, 4),
                "classifier_f1": round(rf_cls_f1, 4),
                "urgency_accuracy": round(rf_urg_acc, 4),
                "regressor_r2": round(rf_r2, 4),
                "regressor_mae_liters": round(rf_mae, 1),
                "regressor_rmse_liters": round(rf_rmse, 1),
            },
            "xgboost": {
                "algorithm": "XGBoost (n_estimators=100, max_depth=5, lr=0.08)",
                "classifier_accuracy": round(xgb_cls_acc, 4),
                "classifier_precision": round(xgb_cls_prec, 4),
                "classifier_recall": round(xgb_cls_rec, 4),
                "classifier_f1": round(xgb_cls_f1, 4),
                "urgency_accuracy": round(xgb_urg_acc, 4),
                "regressor_r2": round(xgb_r2, 4),
                "regressor_mae_liters": round(xgb_mae, 1),
                "regressor_rmse_liters": round(xgb_rmse, 1),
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
                "rmse_liters": {
                    "random_forest": f"{rf_rmse:.1f} L",
                    "xgboost": f"{xgb_rmse:.1f} L",
                    "lstm": f"{lstm_metrics['regressor_rmse_liters']:.1f} L",
                },
            },
            "classifier_metrics": {
                "algorithm": active_algorithm,
                "accuracy": round(xgb_cls_acc, 4),
                "precision": round(xgb_cls_prec, 4),
                "recall": round(xgb_cls_rec, 4),
                "f1_score": round(xgb_cls_f1, 4),
                "urgency_accuracy": round(xgb_urg_acc, 4),
            },
            "regressor_metrics": {
                "algorithm": active_algorithm,
                "r2_score": round(xgb_r2, 4),
                "mae_liters": round(xgb_mae, 1),
                "rmse_liters": round(xgb_rmse, 1),
            },
            "top_features": feature_ranking,
            "mlflow_tracking": "enabled",
            "status": "Ready & Serving",
        }

        with open(METADATA_PATH, "w") as f:
            json.dump(metadata, f, indent=2)

        # Log experiment, parameters, metrics & artifacts to MLflow
        try:
            import mlflow

            backend_root = os.path.abspath(os.path.join(os.path.dirname(MODEL_DIR), ".."))
            mlflow_db = os.path.join(backend_root, "mlflow.db")
            mlruns_dir = os.path.join(backend_root, "mlruns")
            os.makedirs(mlruns_dir, exist_ok=True)
            artifact_uri = "file:///" + mlruns_dir.replace(os.sep, "/")

            mlflow.set_tracking_uri(f"sqlite:///{mlflow_db.replace(os.sep, '/')}")
            exp_name = "E-Kisaan-Irrigation"
            existing_exp = mlflow.get_experiment_by_name(exp_name)
            if existing_exp and ("OneDrive" in (existing_exp.artifact_location or "") or not os.path.exists(mlruns_dir)):
                exp_name = "E-Kisaan-Irrigation-Local"
                if not mlflow.get_experiment_by_name(exp_name):
                    mlflow.create_experiment(exp_name, artifact_location=artifact_uri)
            elif not existing_exp:
                mlflow.create_experiment(exp_name, artifact_location=artifact_uri)

            mlflow.set_experiment(exp_name)
            with mlflow.start_run(run_name=f"tri-model-{metadata['version']}") as run:
                mlflow.log_params({
                    "version": metadata["version"],
                    "evaluation_type": metadata["evaluation_type"],
                    "total_samples": len(df),
                    "train_samples": len(X_train),
                    "test_samples": len(X_test),
                    "lstm_seq_len": lstm_metrics.get("seq_len", 7),
                    "champion_model": champion_name,
                })
                mlflow.log_metrics({
                    "rf_accuracy": rf_cls_acc,
                    "rf_precision": rf_cls_prec,
                    "rf_recall": rf_cls_rec,
                    "rf_f1": rf_cls_f1,
                    "rf_mae": rf_mae,
                    "rf_rmse": rf_rmse,
                    "rf_r2": rf_r2,
                    "xgb_accuracy": xgb_cls_acc,
                    "xgb_precision": xgb_cls_prec,
                    "xgb_recall": xgb_cls_rec,
                    "xgb_f1": xgb_cls_f1,
                    "xgb_mae": xgb_mae,
                    "xgb_rmse": xgb_rmse,
                    "xgb_r2": xgb_r2,
                    "lstm_accuracy": lstm_metrics["classifier_accuracy"],
                    "lstm_precision": lstm_metrics["classifier_precision"],
                    "lstm_recall": lstm_metrics["classifier_recall"],
                    "lstm_f1": lstm_metrics["classifier_f1"],
                    "lstm_mae": lstm_metrics["regressor_mae_liters"],
                    "lstm_rmse": lstm_metrics["regressor_rmse_liters"],
                    "lstm_r2": lstm_metrics["regressor_r2"],
                })
                mlflow.log_artifact(METADATA_PATH)
                metadata["mlflow_run_id"] = run.info.run_id
                with open(METADATA_PATH, "w") as f:
                    json.dump(metadata, f, indent=2)
        except Exception as mlf_exc:
            logger.warning(f"MLflow tracking skipped: {mlf_exc}")
            metadata["mlflow_tracking"] = f"skipped ({mlf_exc})"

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
        meta = dict(cls._metadata or {})
        meta.setdefault("feature_count", len(ALL_FEATURES))
        return meta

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
            "last_irrigation_liters": float(features.get("last_irrigation_liters", 0.0)),
            "hours_since_last_irrigation": float(features.get("hours_since_last_irrigation", 72.0)),
            "water_usage_7d_liters": float(features.get("water_usage_7d_liters", 0.0)),
            "moisture_trend_delta": float(features.get("moisture_trend_delta", 0.0)),
        }

        input_df = pd.DataFrame([row])

        # Inference (supports optional model="lstm" selection, plus returns lstm_prediction)
        requested_model = str(features.get("model", "xgboost")).lower()
        try:
            from app.services.lstm_model import LSTMTrainer

            lstm_out = LSTMTrainer.predict_sequence(MODEL_DIR, input_df)
        except Exception as exc:
            logger.debug(f"LSTM sequence prediction skipped: {exc}")
            lstm_out = None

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
