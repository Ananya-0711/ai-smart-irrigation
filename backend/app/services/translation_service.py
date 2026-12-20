import hashlib
import json
import logging
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

logger = logging.getLogger("ekisaan.translation")

MODEL_VERSION = "mayura:v1"
DEFAULT_MODE = "formal"
FALLBACK_MODE = "classic-colloquial"
MAX_TEXT_LENGTH = 1000
MAX_BATCH_SIZE = 80

_CACHE_FILE = Path(__file__).resolve().parent.parent / "data" / "translation_cache.json"
_cache_lock = threading.Lock()
_disk_loaded = False
_translation_cache: Dict[str, str] = {}
_in_flight_lock = threading.Lock()
_in_flight: Dict[str, threading.Event] = {}

_PROTECTED_PATTERN = re.compile(
    r"(\{[a-zA-Z0-9_]+\}|"
    r"(?:FIELD|FARM|FARMER|SLOT|ADV)_[A-Z0-9_]+|"
    r"\b(?:E-Kisaan|Sarvam AI|OpenWeatherMap|XGBoost|LSTM|Random Forest|MLflow|Telegram|Web Push|Twilio|SendGrid|SMTP|Mosquitto|MQTT|TimescaleDB|FastAPI|Next\.js|PWA|IoT|CSV|PDF|UTC|pH)\b)"
)

_LANG_MAP = {
    "kn": "kn-IN",
    "kannada": "kn-IN",
    "hi": "hi-IN",
    "hindi": "hi-IN",
    "en": "en-IN",
    "english": "en-IN",
}


def _ensure_disk_cache_loaded() -> None:
    global _disk_loaded
    if _disk_loaded:
        return
    with _cache_lock:
        if _disk_loaded:
            return
        try:
            if _CACHE_FILE.exists():
                raw = json.loads(_CACHE_FILE.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    _translation_cache.update({str(k): str(v) for k, v in raw.items() if isinstance(v, str)})
        except Exception as exc:
            logger.warning(f"Could not load persistent translation cache: {exc}")
        finally:
            _disk_loaded = True


def _persist_cache_entry(key: str, value: str) -> None:
    try:
        _CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        with _cache_lock:
            _translation_cache[key] = value
            snapshot = dict(_translation_cache)
        _CACHE_FILE.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        logger.debug(f"Could not persist translation cache: {exc}")


def _make_cache_key(text: str, source_code: str, target_code: str, mode: str = DEFAULT_MODE) -> str:
    digest = hashlib.sha256(
        f"{MODEL_VERSION}|{mode}|{source_code}|{target_code}|{text.strip()}".encode("utf-8")
    ).hexdigest()
    return digest


def _mask_protected(text: str) -> Tuple[str, List[Tuple[str, str]]]:
    tokens: List[Tuple[str, str]] = []

    def _repl(match: re.Match) -> str:
        idx = len(tokens)
        marker = f"[[{idx}]]"
        tokens.append((marker, match.group(0)))
        return marker

    masked = _PROTECTED_PATTERN.sub(_repl, text)
    return masked, tokens


def _unmask_protected(translated: str, tokens: List[Tuple[str, str]]) -> str:
    out = translated
    for idx, (_, orig) in enumerate(tokens):
        out = re.sub(rf"\[+\s*{idx}\s*\]+", lambda _: orig, out)
    return out


def _is_valid_native_script(translated: str, target_code: str) -> bool:
    if not translated or not translated.strip():
        return False
    has_devanagari = bool(re.search(r"[\u0900-\u097F]", translated))
    has_kannada = bool(re.search(r"[\u0C80-\u0CFF]", translated))
    if target_code == "kn-IN" and has_devanagari and not has_kannada:
        return False
    if target_code == "hi-IN" and has_kannada and not has_devanagari:
        return False
    return True


def _placeholders_preserved(source: str, translated: str) -> bool:
    src_placeholders = set(re.findall(r"\{[a-zA-Z0-9_]+\}", source))
    if not src_placeholders:
        return True
    return all(ph in translated for ph in src_placeholders)


class TranslationService:
    """
    Dedicated Translation Service powered by Sarvam AI's Mayura:v1 API.
    Translates English UI strings, dynamic alerts, schedules, Smart Advice,
    and notifications into native-script Kannada (kn-IN) and Hindi (hi-IN)
    with persistent disk caching, request deduplication, and fallback safety.
    """

    @staticmethod
    def get_api_key() -> Optional[str]:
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
    def cache_stats() -> Dict[str, Any]:
        _ensure_disk_cache_loaded()
        return {
            "model": MODEL_VERSION,
            "entries": len(_translation_cache),
            "cache_file": str(_CACHE_FILE),
        }

    @staticmethod
    def translate_text(
        text: str,
        target_lang: str = "kn",
        source_lang: str = "en",
        fallback_text: Optional[str] = None,
    ) -> str:
        if not text or not str(text).strip():
            return ""

        clean_input = str(text).strip()[:MAX_TEXT_LENGTH]
        target_code = _LANG_MAP.get((target_lang or "kn").lower(), "kn-IN")
        source_code = _LANG_MAP.get((source_lang or "en").lower(), "en-IN")

        if target_code == source_code:
            return clean_input

        _ensure_disk_cache_loaded()
        cache_key = _make_cache_key(clean_input, source_code, target_code, DEFAULT_MODE)

        with _cache_lock:
            cached = _translation_cache.get(cache_key)
        if cached:
            return cached

        # Request deduplication for concurrent identical calls
        event: Optional[threading.Event] = None
        is_owner = False
        with _in_flight_lock:
            if cache_key in _in_flight:
                event = _in_flight[cache_key]
            else:
                event = threading.Event()
                _in_flight[cache_key] = event
                is_owner = True

        if not is_owner and event is not None:
            event.wait(timeout=15)
            with _cache_lock:
                cached = _translation_cache.get(cache_key)
            if cached:
                return cached
            return fallback_text or clean_input

        try:
            api_key = TranslationService.get_api_key()
            if not api_key:
                logger.warning("SARVAM_API_KEY not configured. Using fallback text.")
                return fallback_text or clean_input

            masked_input, tokens = _mask_protected(clean_input)
            url = "https://api.sarvam.ai/translate"
            headers = {
                "api-subscription-key": api_key,
                "Content-Type": "application/json",
            }

            for mode in (DEFAULT_MODE, FALLBACK_MODE):
                payload = {
                    "input": masked_input,
                    "source_language_code": source_code,
                    "target_language_code": target_code,
                    "speaker_gender": "Male",
                    "mode": mode,
                    "model": MODEL_VERSION,
                }
                try:
                    resp = requests.post(url, json=payload, headers=headers, timeout=12)
                    if resp.status_code == 429:
                        for attempt_delay in (1.5, 3.0):
                            time.sleep(attempt_delay)
                            resp = requests.post(url, json=payload, headers=headers, timeout=12)
                            if resp.status_code != 429:
                                break

                    if resp.status_code == 200:
                        data = resp.json()
                        raw_translated = (data.get("translated_text") or "").strip()
                        if not raw_translated:
                            continue
                        unmasked = _unmask_protected(raw_translated, tokens).strip()
                        if not _is_valid_native_script(unmasked, target_code):
                            logger.warning(f"Sarvam returned mismatched script for {target_code} ({mode}), retrying...")
                            continue
                        if not _placeholders_preserved(clean_input, unmasked):
                            logger.warning("Sarvam translation dropped placeholders; retrying or falling back.")
                            continue
                        _persist_cache_entry(cache_key, unmasked)
                        return unmasked
                    else:
                        logger.warning(f"Sarvam Translate returned HTTP {resp.status_code}: {resp.text[:200]}")
                except Exception as exc:
                    logger.warning(f"Sarvam Translate API call failed ({mode}): {exc}")

            return fallback_text or clean_input
        finally:
            if is_owner:
                with _in_flight_lock:
                    ev = _in_flight.pop(cache_key, None)
                    if ev:
                        ev.set()

    @staticmethod
    def translate_batch(
        texts: List[str],
        target_lang: str = "kn",
        source_lang: str = "en",
    ) -> Dict[str, str]:
        unique: List[str] = []
        seen = set()
        for t in (texts or [])[:MAX_BATCH_SIZE]:
            s = (t or "").strip()[:MAX_TEXT_LENGTH]
            if s and s not in seen:
                seen.add(s)
                unique.append(s)

        if not unique or (target_lang or "").lower() == (source_lang or "").lower():
            return {s: s for s in unique}

        _ensure_disk_cache_loaded()
        target_code = _LANG_MAP.get((target_lang or "kn").lower(), "kn-IN")
        source_code = _LANG_MAP.get((source_lang or "en").lower(), "en-IN")

        results: Dict[str, str] = {}
        to_fetch: List[str] = []

        with _cache_lock:
            for s in unique:
                ck = _make_cache_key(s, source_code, target_code, DEFAULT_MODE)
                cached = _translation_cache.get(ck)
                if cached:
                    results[s] = cached
                else:
                    to_fetch.append(s)

        if to_fetch:
            with ThreadPoolExecutor(max_workers=2) as pool:
                def _fetch_one(item: str) -> str:
                    time.sleep(0.35)
                    return TranslationService.translate_text(item, target_lang, source_lang)
                translated_list = list(pool.map(_fetch_one, to_fetch))
            for orig, tr in zip(to_fetch, translated_list):
                results[orig] = tr

        return results
