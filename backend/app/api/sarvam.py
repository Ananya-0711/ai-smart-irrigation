import logging
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Body, UploadFile, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.models import Farmer
from app.services.sarvam_service import SarvamService
from app.services.translation_service import TranslationService
from app.api.auth import get_current_farmer
from app.api.deps import verify_field_ownership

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


class BatchTranslationRequest(BaseModel):
    texts: List[str] = Field(..., max_length=100)
    target_language: str = "kn"
    source_language: str = "en"


class TTSRequest(BaseModel):
    text: str
    language: str = "kn"


@router.get("/status")
def get_sarvam_model_status(current_farmer: Farmer = Depends(get_current_farmer)):
    """
    Returns the fine-tuning state, parameters, LoRA configuration,
    and accuracy of the Sarvam Indic Agricultural Model.
    """
    return SarvamService.get_model_status()


@router.post("/advisor")
@router.post("/advisory")
def get_sarvam_advisory(
    payload: AdvisorRequest = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Generates intelligent multilingual advisory by synthesizing:
    1. Historical sensor telemetry (depletion rate, 7-day soil moisture trend).
    2. Live OpenWeatherMap meteorological forecast (24h rain probability, temp, humidity).
    3. Crop growth stage water requirements (Bt Cotton / Groundnut).
    """
    verify_field_ownership(db, payload.field_id, current_farmer.id)
    advisory = SarvamService.generate_advisory(
        field_id=payload.field_id,
        language=payload.language,
        query=payload.query,
        db=db,
    )
    if "engine" not in advisory:
        advisory["engine"] = "Sarvam-105B"
    return advisory


@router.post("/tts")
def synthesize_sarvam_tts(
    payload: TTSRequest = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
):
    """
    Generates regional speech audio via Sarvam AI Bulbul TTS for authenticated farmers.
    Returns audio_base64 or fallback=true when offline.
    """
    result = SarvamService.synthesize_speech(text=payload.text, language=payload.language)
    if not result:
        return {"fallback": True, "engine": "browser-speech-synthesis"}
    return {"fallback": False, **result}


@router.post("/translate", response_model=TranslationResponse)
def translate_dynamic_text(
    payload: TranslationRequest = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
):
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


@router.post("/translate-batch")
def translate_batch_text(
    payload: BatchTranslationRequest = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
):
    """
    Batch-translates UI and dynamic strings into Kannada (kn-IN) or Hindi (hi-IN)
    using Sarvam AI Mayura:v1.
    """
    translations_map = TranslationService.translate_batch(
        texts=payload.texts[:80],
        target_lang=payload.target_language,
        source_lang=payload.source_language,
    )
    return {
        "target_language": payload.target_language,
        "source_language": payload.source_language,
        "engine": "Sarvam-Mayura-v1",
        "translations": translations_map,
    }


@router.post("/voice-ask")
async def voice_ask_sarvam(
    audio: UploadFile = File(...),
    field_id: str = Form("FIELD_01"),
    fallback_language: str = Form("en"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    End-to-end multilingual voice Q&A:
    1. Transcribes audio and auto-detects Hindi / Kannada / English via Sarvam STT (saarika:v2.5).
    2. Generates farm-aware advisory in that detected language.
    3. Synthesizes voice reply via Sarvam TTS (bulbul:v3).
    """
    verify_field_ownership(db, field_id, current_farmer.id)
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording received.")

    stt = SarvamService.transcribe_and_detect(
        audio_bytes=audio_bytes,
        filename=audio.filename or "voice.webm",
        content_type=audio.content_type or "audio/webm",
    )
    if not stt or not stt.get("transcript"):
        raise HTTPException(
            status_code=422,
            detail="Could not understand audio clearly. Please speak clearly and try again.",
        )

    detected_lang = stt.get("language") or fallback_language or "en"
    transcript = stt["transcript"]
    advisory = SarvamService.generate_advisory(
        field_id=field_id,
        language=detected_lang,
        query=transcript,
        db=db,
    )
    reply_text = advisory.get("advisory_text", "")
    tts = SarvamService.synthesize_speech(text=reply_text, language=detected_lang)
    return {
        "transcript": transcript,
        "detected_language": detected_lang,
        "detected_language_code": stt.get("language_code", "en-IN"),
        "advisory_text": reply_text,
        "audio_base64": tts.get("audio_base64") if tts else None,
        "audio_format": tts.get("format", "wav") if tts else None,
        "tts_engine": tts.get("engine") if tts else "browser-speech-synthesis",
    }


@router.post("/train", status_code=status.HTTP_200_OK)
def train_sarvam_indic_model(
    payload: Dict[str, Any] = Body(default={}),
    current_farmer: Farmer = Depends(get_current_farmer),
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
