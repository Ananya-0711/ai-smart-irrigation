import pytest
from app.services import ml_trainer


@pytest.fixture(autouse=True)
def _protect_production_ml_artifacts(tmp_path, monkeypatch):
    """
    Ensures no test that triggers ML training can overwrite production
    model artifacts or model_metadata.json in app/ml_models/.
    """
    orig_train = ml_trainer.MLTrainerService.train_models

    def _isolated_train(cls):
        iso_dir = tmp_path / "ml_models"
        iso_dir.mkdir(parents=True, exist_ok=True)
        monkeypatch.setattr(ml_trainer, "MODEL_DIR", str(iso_dir))
        monkeypatch.setattr(ml_trainer, "CLASSIFIER_PATH", str(iso_dir / "irrigation_classifier.joblib"))
        monkeypatch.setattr(ml_trainer, "URGENCY_PATH", str(iso_dir / "urgency_classifier.joblib"))
        monkeypatch.setattr(ml_trainer, "REGRESSOR_PATH", str(iso_dir / "irrigation_regressor.joblib"))
        monkeypatch.setattr(ml_trainer, "METADATA_PATH", str(iso_dir / "model_metadata.json"))
        return orig_train.__func__(cls)

    monkeypatch.setattr(ml_trainer.MLTrainerService, "train_models", classmethod(_isolated_train))
