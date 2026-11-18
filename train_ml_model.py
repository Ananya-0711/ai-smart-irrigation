#!/usr/bin/env python3
"""
E-Kisaan Smart Irrigation - Machine Learning Training Script
Trains Dual Random Forest Models (Classifier + Regressor) on Agronomic Sensor Data.
Usage:
    python train_ml_model.py
"""

import sys
import os

# Add backend directory to path
backend_path = os.path.join(os.path.dirname(__file__), "backend")
if os.path.exists(backend_path) and backend_path not in sys.path:
    sys.path.insert(0, backend_path)
elif os.path.dirname(__file__) not in sys.path:
    sys.path.insert(0, os.path.dirname(__file__))

from app.services.ml_trainer import MLTrainerService

def main():
    print("=" * 65)
    print("  E-KISAAN: AI SMART IRRIGATION MODEL TRAINING PIPELINE")
    print("=" * 65)
    print("Initializing dataset, feature preprocessing & Random Forest ensemble...")

    metadata = MLTrainerService.train_models()

    print("\n" + "-" * 65)
    print("TRAINING EVALUATION REPORT:")
    print("-" * 65)
    print(f"Model Name           : {metadata['model_name']}")
    print(f"Total Training Data  : {metadata['total_samples']} samples (Train: {metadata['train_samples']}, Test: {metadata['test_samples']})")
    print(f"Timestamp            : {metadata['trained_at']}")
    print(f"Status               : {metadata['status']}")
    print("\n[Classification Metrics - Irrigation Decision]")
    print(f"  • Accuracy         : {metadata['classifier_metrics']['accuracy'] * 100:.2f}%")
    print(f"  • F1-Score         : {metadata['classifier_metrics']['f1_score']:.4f}")
    print(f"  • Urgency Accuracy : {metadata['classifier_metrics']['urgency_accuracy'] * 100:.2f}%")
    print("\n[Regression Metrics - Water Volume Estimation]")
    print(f"  • R² Score         : {metadata['regressor_metrics']['r2_score']:.4f}")
    print(f"  • Mean Absolute Err: {metadata['regressor_metrics']['mae_liters']} Liters")
    print("\n[Top Driving Features]")
    for i, feat in enumerate(metadata['top_features'][:6], 1):
        print(f"  {i}. {feat['feature']:<20} : {feat['importance'] * 100:.2f}% importance")
    print("=" * 65)
    print("Artifacts saved successfully in backend/app/ml_models/")
    print("Ready for live inference via POST /api/ml/predict")
    print("=" * 65)

if __name__ == "__main__":
    main()
