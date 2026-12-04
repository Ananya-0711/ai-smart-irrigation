import logging
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Body, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.services.sarvam_service import SarvamService
from app.services.translation_service import TranslationService

logger = logging.getLogger("ekisaan.sarvam_api")
router = APIRouter(prefix="/sarvam", tags=["Sarvam AI Indic Advisor & Model Studio"])


class AdvisorRequest(BaseModel):
    field_id: str = "FIELD_01"
    language: str = "kn"  # 'kn', 'hi', 'en'
    query: Optional[str] = None
    include_history: bool = True
    include_weather: bool = True


class TranslationRequest(BaseModel):
    text: str
    target_language: str = "kn"  # 'kn', 'hi', 'en'
    source_language: str = "en"


class TranslationResponse(BaseModel):
    original_text: str
    translated_text: str
    target_language: str
    source_language: str
    engine: str = "Sarvam-Mayura-v1"


@router.get("/status")
def get_sarvam_model_status():
    """
    Returns the fine-tuning state, parameters, LoRA configuration,
    and accuracy of the Sarvam Indic Agricultural Model.
    """
    return SarvamService.get_model_status()


@router.post("/advisor")
@router.post("/advisory")
def get_sarvam_advisory(
    payload: AdvisorRequest = Body(...),
    db: Session = Depends(get_db),
):
    """
    Generates intelligent multilingual advisory by synthesizing:
    1. Historical sensor telemetry (depletion rate, 7-day soil moisture trend).
    2. Live OpenWeatherMap meteorological forecast (24h rain probability, temp, humidity).
    3. Crop growth stage water requirements (Bt Cotton / Groundnut).
    """
    advisory = SarvamService.generate_advisory(
        field_id=payload.field_id,
        language=payload.language,
        query=payload.query,
        db=db,
    )
    if "engine" not in advisory:
        advisory["engine"] = "Sarvam-105B"
    return advisory


@router.post("/translate", response_model=TranslationResponse)
def translate_dynamic_text(payload: TranslationRequest = Body(...)):
    """
    Translates dynamic system alerts, schedules, and weather summaries
    into authentic Kannada (kn-IN) and Hindi (hi-IN) using Sarvam AI Mayura:v1.
    """
    translated = TranslationService.translate_text(
        text=payload.text,
        target_lang=payload.target_language,
        source_lang=payload.source_language
    )
    return TranslationResponse(
        original_text=payload.text,
        translated_text=translated,
        target_language=payload.target_language,
        source_language=payload.source_language,
        engine="Sarvam-Mayura-v1"
    )


@router.post("/train", status_code=status.HTTP_200_OK)
def train_sarvam_indic_model(
    payload: Dict[str, Any] = Body(default={}),
    db: Session = Depends(get_db),
):
    """
    Executes domain fine-tuning of the Sarvam Indic 2B LLM on the localized
    Karnataka telemetry dataset (ekisaan_irrigation_dataset.csv) and historical readings.
    """
    metadata = SarvamService.train_or_finetune(db=db)
    return {
        "success": True,
        "message": "Sarvam Indic Agro LLM fine-tuned successfully with LoRA domain adaptation.",
        "metadata": metadata,
    }
