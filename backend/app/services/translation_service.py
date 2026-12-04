import os
import json
import logging
import requests
from typing import Optional, Dict

logger = logging.getLogger("ekisaan.translation")

# In-memory translation cache to avoid duplicate API calls: {(text, target_lang): translated_text}
_translation_cache: Dict[tuple, str] = {}


class TranslationService:
    """
    Dedicated Translation Service powered by Sarvam AI's Mayura:v1 API.
    Translates English dynamic alerts, schedules, and agricultural advice
    into natural, fluent Kannada (kn-IN) and Hindi (hi-IN).
    """

    @staticmethod
    def get_api_key() -> Optional[str]:
        """Retrieves the Sarvam AI API subscription key from environment or .env file."""
        key = os.getenv("SARVAM_API_KEY", "").strip()
        if key:
            return key

        candidates = [
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), ".env"),
            os.path.join(os.getcwd(), ".env"),
            os.path.join(os.getcwd(), "backend", ".env"),
        ]
        for c in candidates:
            if os.path.exists(c):
                try:
                    with open(c, "r", encoding="utf-8") as f:
                        for line in f:
                            line = line.strip()
                            if line.startswith("SARVAM_API_KEY=") and not line.startswith("#"):
                                return line.split("=", 1)[1].strip()
                except Exception:
                    pass
        return None

    @staticmethod
    def translate_text(
        text: str,
        target_lang: str = "kn",
        source_lang: str = "en"
    ) -> str:
        """
        Translates text using Sarvam AI's official mayura:v1 translation model.
        Maps simple language codes ('kn', 'hi', 'en') to Sarvam ISO tags ('kn-IN', 'hi-IN', 'en-IN').
        """
        if not text or not text.strip():
            return ""

        # Normalize language codes
        lang_map = {
            "kn": "kn-IN",
            "kannada": "kn-IN",
            "hi": "hi-IN",
            "hindi": "hi-IN",
            "en": "en-IN",
            "english": "en-IN",
        }
        target_code = lang_map.get(target_lang.lower(), "kn-IN")
        source_code = lang_map.get(source_lang.lower(), "en-IN")

        # If source and target are the same language, no translation needed
        if target_code == source_code:
            return text

        cache_key = (text.strip(), target_code)
        if cache_key in _translation_cache:
            return _translation_cache[cache_key]

        api_key = TranslationService.get_api_key()
        if not api_key:
            logger.warning("SARVAM_API_KEY not configured. Returning original text.")
            return text

        url = "https://api.sarvam.ai/translate"
        headers = {
            "api-subscription-key": api_key,
            "Content-Type": "application/json",
        }
        payload = {
            "input": text.strip(),
            "source_language_code": source_code,
            "target_language_code": target_code,
            "speaker_gender": "Male",
            "mode": "formal",
            "model": "mayura:v1",
        }

        try:
            resp = requests.post(url, json=payload, headers=headers, timeout=12)
            if resp.status_code == 200:
                data = resp.json()
                translated = data.get("translated_text", "").strip()
                if translated:
                    _translation_cache[cache_key] = translated
                    return translated
            else:
                logger.warning(f"Sarvam Translate returned HTTP {resp.status_code}: {resp.text}")
        except Exception as e:
            logger.error(f"Sarvam Translate API call failed: {e}")

        # Graceful fallback to original text
        return text
