#!/usr/bin/env python3
"""
E-Kisaan Smart Irrigation - Machine Learning Training Script
Usage:
    python train_ml_model.py
"""

import sys
import os

if os.path.dirname(__file__) not in sys.path:
    sys.path.insert(0, os.path.dirname(__file__))

from app.services.ml_trainer import MLTrainerService

def main():
    print("=" * 70)
    print("  E-KISAAN: AI SMART IRRIGATION MODEL TRAINING PIPELINE")
    print("  Sequential Training: [1] Random Forest Ensemble -> [2] XGBoost")
    print("=" * 70)
    print("Step 1: Loading agronomic dataset & building feature preprocessor...")

    metadata = MLTrainerService.train_models()

    rf = metadata.get("random_forest", {})
    xgb = metadata.get("xgboost", {})
    lstm = metadata.get("lstm", {})
    comp = metadata.get("comparison", {})

    print("\n" + "=" * 70)
    print("  [PHASE 1] RANDOM FOREST ENSEMBLE EVALUATION")
    print("-" * 70)
    print(f"  • Classifier Algorithm   : {rf.get('algorithm')}")
    print(f"  • Classification Accuracy: {rf.get('classifier_accuracy', 0) * 100:.2f}%")
    print(f"  • Weighted F1-Score      : {rf.get('classifier_f1')}")
    print(f"  • Urgency Accuracy       : {rf.get('urgency_accuracy', 0) * 100:.2f}%")
    print(f"  • Regressor R² Score     : {rf.get('regressor_r2')}")
    print(f"  • Regressor MAE          : {rf.get('regressor_mae_liters')} Liters")

    print("\n" + "=" * 70)
    print("  [PHASE 2] XGBOOST GRADIENT BOOSTING EVALUATION")
    print("-" * 70)
    print(f"  • Classifier Algorithm   : {xgb.get('algorithm')}")
    print(f"  • Classification Accuracy: {xgb.get('classifier_accuracy', 0) * 100:.2f}%")
    print(f"  • Weighted F1-Score      : {xgb.get('classifier_f1')}")
    print(f"  • Urgency Accuracy       : {xgb.get('urgency_accuracy', 0) * 100:.2f}%")
    print(f"  • Regressor R² Score     : {xgb.get('regressor_r2')}")
    print(f"  • Regressor MAE          : {xgb.get('regressor_mae_liters')} Liters")

    print("\n" + "=" * 70)
    print("  [PHASE 3] PYTORCH LSTM NEURAL NETWORK EVALUATION")
    print("-" * 70)
    print(f"  • Network Architecture   : {lstm.get('algorithm')}")
    print(f"  • Classification Accuracy: {lstm.get('classifier_accuracy', 0) * 100:.2f}%")
    print(f"  • Weighted F1-Score      : {lstm.get('classifier_f1')}")
    print(f"  • Urgency Accuracy       : {lstm.get('urgency_accuracy', 0) * 100:.2f}%")
    print(f"  • Regressor R² Score     : {lstm.get('regressor_r2')}")
    print(f"  • Regressor MAE          : {lstm.get('regressor_mae_liters')} Liters")

    print("\n" + "=" * 70)
    print("  MODEL COMPARISON & TOURNAMENT RESULTS")
    print("-" * 70)
    print(f"  Metric              Random Forest       XGBoost            LSTM (PyTorch)")
    print(f"  -------------------------------------------------------------------------")
    print(f"  Accuracy            {comp.get('accuracy', {}).get('random_forest', 'N/A'):<20}{comp.get('accuracy', {}).get('xgboost', 'N/A'):<20}{comp.get('accuracy', {}).get('lstm', 'N/A')}")
    print(f"  F1-Score            {comp.get('f1_score', {}).get('random_forest', 'N/A'):<20}{comp.get('f1_score', {}).get('xgboost', 'N/A'):<20}{comp.get('f1_score', {}).get('lstm', 'N/A')}")
    print(f"  R² Score            {comp.get('r2_score', {}).get('random_forest', 'N/A'):<20}{comp.get('r2_score', {}).get('xgboost', 'N/A'):<20}{comp.get('r2_score', {}).get('lstm', 'N/A')}")
    print(f"  MAE (Liters)        {comp.get('mae_liters', {}).get('random_forest', 'N/A'):<20}{comp.get('mae_liters', {}).get('xgboost', 'N/A'):<20}{comp.get('mae_liters', {}).get('lstm', 'N/A')}")
    print("-" * 70)
    print(f"  🏆 CHAMPION MODEL SELECTED FOR SERVING: {metadata.get('champion_model')}")
    print(f"  Active Serving Model: {metadata.get('active_model')}")

    print("\n[Top Driving Features for Precision Irrigation]")
    for i, feat in enumerate(metadata.get("top_features", [])[:6], 1):
        print(f"  {i}. {feat['feature']:<25} : {feat['importance'] * 100:.2f}% importance")
    print("=" * 70)
    print("Artifacts successfully generated and saved in app/ml_models/:")
    print("  • irrigation_classifier.joblib (Active Serving)")
    print("  • urgency_classifier.joblib")
    print("  • irrigation_regressor.joblib")
    print("  • random_forest_classifier.joblib (RF Backup)")
    print("  • xgboost_classifier.joblib (XGB Backup)")
    print("  • model_metadata.json")
    print("=" * 70)

if __name__ == "__main__":
    main()
