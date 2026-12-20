from datetime import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.models.models import Farm, Field, Sensor, SensorReading
from app.services.knowledge_service import KnowledgeService
from app.services.ml_trainer import MLTrainerService
from app.services.schedule_optimizer import ScheduleOptimizerService
from app.services.translation_service import TranslationService
from app.services.weather_service import WeatherService


def get_crop_moisture_thresholds(crop_type: str = "", growth_stage: str = "") -> Dict[str, float]:
    c = (crop_type or "").lower()
    s = (growth_stage or "").lower()
    if "groundnut" in c:
        if "pod" in s or "pegging" in s or "flower" in s:
            return {"critical_low": 22.0, "warning_low": 30.0, "optimal_min": 36.0, "optimal_max": 46.0}
        return {"critical_low": 22.0, "warning_low": 29.0, "optimal_min": 35.0, "optimal_max": 45.0}
    if "sugarcane" in c:
        return {"critical_low": 25.0, "warning_low": 34.0, "optimal_min": 40.0, "optimal_max": 55.0}
    if "maize" in c:
        return {"critical_low": 22.0, "warning_low": 28.0, "optimal_min": 34.0, "optimal_max": 48.0}
    if "cotton" in c:
        if "flower" in s or "boll" in s:
            return {"critical_low": 20.0, "warning_low": 27.0, "optimal_min": 32.0, "optimal_max": 48.0}
        return {"critical_low": 20.0, "warning_low": 26.0, "optimal_min": 30.0, "optimal_max": 46.0}
    return {"critical_low": 20.0, "warning_low": 27.0, "optimal_min": 32.0, "optimal_max": 46.0}


class CropAdviceService:
    """
    Generates personalized, crop-specific, multilingual (en, hi, kn) irrigation
    recommendations by combining field metadata, sensor telemetry & freshness,
    live weather, ML predictions, and ICAR/KVK facts from agri_knowledge.json.
    """

    @staticmethod
    def _t(lang: str, en: str, hi: str, kn: str) -> str:
        if lang == "hi":
            return TranslationService.translate_text(en, target_lang="hi", fallback_text=hi)
        if lang == "kn":
            return TranslationService.translate_text(en, target_lang="kn", fallback_text=kn)
        return en

    @classmethod
    def generate_field_advice(
        cls,
        db: Session,
        field: Field,
        language: str = "en",
        model_name: str = "xgboost",
    ) -> Dict[str, Any]:
        lang = language if language in ("en", "hi", "kn") else "en"
        farm = db.query(Farm).filter(Farm.id == field.farm_id).first() if field.farm_id else None
        irrigation_type = farm.irrigation_type if farm else "Drip Irrigation"

        sensors = db.query(Sensor).filter(Sensor.field_id == field.id).all()
        latest_reading = (
            db.query(SensorReading)
            .filter(SensorReading.field_id == field.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        weather = WeatherService.get_weather(
            lat=float(field.latitude or 15.4589),
            lon=float(field.longitude or 75.0078),
            db=db,
        )

        # Determine sensor freshness/connectivity
        online_sensors = [s for s in sensors if s.status == "Online"]
        sensor_offline = len(sensors) == 0 or len(online_sensors) == 0
        moisture = float(latest_reading.soil_moisture) if latest_reading else None
        soil_temp = float(latest_reading.soil_temperature) if latest_reading else 26.0
        soil_hum = float(latest_reading.soil_humidity) if latest_reading else 72.0

        # Use last known moisture for ML only if available, otherwise conservative 34%
        ml_moisture = moisture if moisture is not None else 34.0
        ml_out = MLTrainerService.predict(
            {
                "soil_moisture": ml_moisture,
                "soil_temperature": soil_temp,
                "soil_humidity": soil_hum,
                "air_temperature": float(weather.temperature),
                "air_humidity": float(weather.air_humidity),
                "wind_speed": float(weather.wind_speed),
                "rain_probability": float(weather.rain_probability),
                "expected_rainfall": float(weather.expected_rainfall),
                "crop_type": field.crop_type or "Bt Cotton",
                "growth_stage": field.growth_stage or "Vegetative Stage",
                "soil_type": field.soil_type or "Black Cotton Soil (Deep Clay)",
                "model": model_name,
            }
        )

        irr_req = int(ml_out.get("irrigation_required", 0))
        urgency = int(ml_out.get("urgency_level", 0))
        water_liters = float(ml_out.get("recommended_water_liters", 0.0)) if irr_req == 1 else 0.0
        optimized_plan = ScheduleOptimizerService.optimize_field_schedule(
            db=db,
            field=field,
            model_name=model_name,
            override_ml_output=ml_out,
        )
        first_slot = (optimized_plan.get("slots") or [{}])[0]
        optimized_window = first_slot.get("time_window")
        optimized_date = first_slot.get("date")

        crop = field.crop_type or "Crop"
        stage = field.growth_stage or "Vegetative Stage"
        soil = field.soil_type or "Soil"
        rain_prob = float(weather.rain_probability)
        temp_c = float(weather.temperature)

        # Query existing RAG knowledge base (agri_knowledge.json)
        rag_query = f"{crop} {stage} {soil} irrigation moisture {'low' if irr_req else 'optimal'} {'drip' if 'drip' in irrigation_type.lower() else ''}"
        rag_facts = KnowledgeService.find_relevant_facts(
            query=rag_query,
            crop=crop,
            language=lang,
            top_k=2,
        )

        sensor_warning = None
        if sensor_offline:
            last_val_txt = f"{moisture}%" if moisture is not None else "N/A"
            sensor_warning = cls._t(
                lang,
                f"Sensor offline or stale. Advice uses last known reading ({last_val_txt}); inspect the field manually before irrigating.",
                f"सेंसर ऑफलाइन या पुराना है। सलाह अंतिम रीडिंग ({last_val_txt}) पर आधारित है; सिंचाई से पहले खेत की जांच करें।",
                f"ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಅಥವಾ ಹಳೆಯದಾಗಿದೆ. ಸಲಹೆಯು ಕೊನೆಯ ರೀಡಿಂಗ್ ({last_val_txt}) ಆಧರಿಸಿದೆ; ನೀರಾವರಿ ಮೊದಲು ಹೊಲವನ್ನು ಪರಿಶೀಲಿಸಿ.",
            )

        thresholds = get_crop_moisture_thresholds(crop, stage)
        target_range = f"{int(thresholds['optimal_min'])}–{int(thresholds['optimal_max'])}%"
        moisture_str = f"{moisture}%" if moisture is not None else cls._t(lang, "Unavailable", "उपलब्ध नहीं", "ಲಭ್ಯವಿಲ್ಲ")
        current_condition = cls._t(
            lang,
            f"Moisture: {moisture_str} (Target: {target_range}) • {soil} • {temp_c}°C, {rain_prob}% rain chance",
            f"नमी: {moisture_str} (लक्ष्य: {target_range}) • {soil} • {temp_c}°C, बारिश {rain_prob}%",
            f"ತೇವಾಂಶ: {moisture_str} (ಗುರಿ: {target_range}) • {soil} • {temp_c}°C, ಮಳೆ {rain_prob}%",
        )

        water_qty_str = (
            f"{water_liters:,.0f} L ({irrigation_type})"
            if irr_req == 1 and water_liters > 0
            else cls._t(lang, "0 L (Not required)", "0 लीटर (आवश्यक नहीं)", "0 ಲೀ (ಅಗತ್ಯವಿಲ್ಲ)")
        )

        crop_lower = crop.lower()
        cards: List[Dict[str, str]] = []

        # Card 1: Primary Irrigation & Crop-Stage Action
        if irr_req == 1:
            if "cotton" in crop_lower:
                action_1 = cls._t(
                    lang,
                    "Check moisture around the active root zone, apply the recommended water quantity if confirmed, and inspect for water stress and bollworm symptoms. Avoid excessive watering.",
                    "जड़ क्षेत्र में नमी जांचें, पुष्टि होने पर निर्धारित पानी दें, और पानी के तनाव व बॉलवर्म के लक्षण देखें। अधिक सिंचाई से बचें।",
                    "ಬೇರು ವಲಯದ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ, ಖಚಿತವಾದರೆ ಶಿಫಾರಸು ಮಾಡಿದ ನೀರು ನೀಡಿ, ಮತ್ತು ಬಾಡಿಕೆ ಹಾಗೂ ಕಾಯಿಕೊರಕ ಲಕ್ಷಣಗಳನ್ನು ಗಮನಿಸಿ. ಅತಿಯಾದ ನೀರು ಬೇಡ.",
                )
            elif "groundnut" in crop_lower:
                action_1 = cls._t(
                    lang,
                    "Maintain suitable root-zone moisture and avoid prolonged dry conditions during pod development. Apply the recommended water gently.",
                    "जड़ क्षेत्र में उचित नमी बनाए रखें और फली विकास के दौरान सूखे से बचाएं। निर्धारित पानी हल्के से दें।",
                    "ಬೇರು ವಲಯದಲ್ಲಿ ಸೂಕ್ತ ತೇವಾಂಶ ಕಾಪಾಡಿ ಮತ್ತು ಕಾಯಿ ಬೆಳವಣಿಗೆಯ ಹಂತದಲ್ಲಿ ಒಣಗದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.",
                )
            else:
                action_1 = cls._t(
                    lang,
                    f"Apply {water_liters:,.0f} L via {irrigation_type} in cool hours to restore root-zone moisture.",
                    f"जड़ क्षेत्र की नमी बहाल करने के लिए ठंडे समय में {irrigation_type} से {water_liters:,.0f} लीटर पानी दें।",
                    f"ತೇವಾಂಶ ಮರುಸ್ಥಾಪಿಸಲು ತಂಪಾದ ಸಮಯದಲ್ಲಿ {irrigation_type} ಮೂಲಕ {water_liters:,.0f} ಲೀ ನೀರು ನೀಡಿ.",
                )
            when_1 = cls._t(
                lang,
                f"Optimized slot: {optimized_window}" if optimized_window else ("Immediately (Critical)" if urgency == 3 else "05:30 AM – 07:30 AM or 05:30 PM onwards"),
                f"निर्धारित समय: {optimized_window}" if optimized_window else ("तुरंत (अत्यावश्यक)" if urgency == 3 else "सुबह 05:30–07:30 या शाम 05:30 के बाद"),
                f"ನಿಗದಿತ ಸಮಯ: {optimized_window}" if optimized_window else ("ತಕ್ಷಣ (ತುರ್ತು)" if urgency == 3 else "ಬೆಳಿಗ್ಗೆ 05:30–07:30 ಅಥವಾ ಸಂಜೆ 05:30 ನಂತರ"),
            )
        elif urgency == 1:
            action_1 = cls._t(
                lang,
                "Hold irrigation temporarily. Rain is expected; inspect field drainage channels and wait for the next reading.",
                "सिंचाई अस्थायी रूप से रोकें। बारिश की संभावना है; जल निकासी की जांच करें और अगली रीडिंग की प्रतीक्षा करें।",
                "ನೀರಾವರಿಯನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಿ. ಮಳೆ ಸಾಧ್ಯತೆ ಇದೆ; ನೀರು ಹರಿದುಹೋಗುವ ವ್ಯವಸ್ಥೆ ಪರಿಶೀಲಿಸಿ.",
            )
            when_1 = cls._t(lang, "Reassess after 12 hours", "12 घंटे बाद पुनः जांचें", "12 ಗಂಟೆಗಳ ನಂತರ ಪರಿಶೀಲಿಸಿ")
        else:
            if "sugarcane" in crop_lower:
                action_1 = cls._t(
                    lang,
                    "Irrigation is not required immediately. Keep checking soil moisture, inspect drip emitters for blockages, and reassess at the next cycle.",
                    "तुरंत सिंचाई की आवश्यकता नहीं है। मिट्टी की नमी जांचते रहें, ड्रिप एमिटर में रुकावट देखें और अगले चक्र में समीक्षा करें।",
                    "ತಕ್ಷಣ ನೀರಾವರಿ ಅಗತ್ಯವಿಲ್ಲ. ಮಣ್ಣಿನ ತೇವಾಂಶ ಗಮನಿಸಿ, ಡ್ರಿಪ್ ಎಮಿಟರ್‌ಗಳು ಕಟ್ಟಿಕೊಂಡಿವೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.",
                )
            else:
                action_1 = cls._t(
                    lang,
                    "Irrigation is not required immediately. Continue monitoring soil moisture and check again before the next scheduled cycle.",
                    "तुरंत सिंचाई की आवश्यकता नहीं है। नमी की निगरानी जारी रखें और अगले चक्र से पहले पुनः जांचें।",
                    "ತಕ್ಷಣ ನೀರಾವರಿ ಅಗತ್ಯವಿಲ್ಲ. ಮಣ್ಣಿನ ತೇವಾಂಶ ಗಮನಿಸುತ್ತಿರಿ ಮತ್ತು ಮುಂದಿನ ಚಕ್ರದ ಮೊದಲು ಪರಿಶೀಲಿಸಿ.",
                )
            when_1 = cls._t(lang, "Next scheduled sensor check (6 hrs)", "अगली सेंसर जांच पर (6 घंटे)", "ಮುಂದಿನ ಸೆನ್ಸಾರ್ ಪರಿಶೀಲನೆ (6 ಗಂಟೆ)")

        reason_1 = rag_facts[0] if rag_facts else ml_out.get("action", "")

        cards.append({
            "id": "ADV_PRIMARY",
            "crop_and_stage": f"{crop} • {stage}",
            "current_condition": current_condition,
            "recommended_action": action_1,
            "water_quantity": water_qty_str,
            "when_to_act": when_1,
            "reason": reason_1,
        })

        # Card 2: Equipment / Soil / Weather Follow-up Card
        action_2 = (
            rag_facts[1]
            if len(rag_facts) > 1
            else cls._t(
                lang,
                f"Inspect {irrigation_type} lines/valves and verify root-zone moisture by hand before starting the next cycle.",
                f"अगले चक्र से पहले {irrigation_type} पाइप/वाल्व जांचें और हाथ से मिट्टी की नमी की पुष्टि करें।",
                f"ಮುಂದಿನ ಚಕ್ರದ ಮೊದಲು {irrigation_type} ಪೈಪ್/ವಾಲ್ವ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಕೈಯಿಂದ ತೇವಾಂಶ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
            )
        )
        cards.append({
            "id": "ADV_FIELD_CHECK",
            "crop_and_stage": f"{crop} • {soil}",
            "current_condition": cls._t(
                lang,
                f"Method: {irrigation_type} • Weather: {weather.condition}",
                f"विधि: {irrigation_type} • मौसम: {weather.condition}",
                f"ವಿಧಾನ: {irrigation_type} • ಹವಾಮಾನ: {weather.condition}",
            ),
            "recommended_action": action_2,
            "water_quantity": water_qty_str,
            "when_to_act": cls._t(lang, "Before next irrigation cycle", "अगले सिंचाई चक्र से पहले", "ಮುಂದಿನ ನೀರಾವರಿ ಚಕ್ರದ ಮೊದಲು"),
            "reason": cls._t(
                lang,
                "Uniform emitter flow and soil absorption prevent waterlogging and root stress.",
                "समान जल प्रवाह और मिट्टी अवशोषण से जलभराव और जड़ तनाव रुकता है।",
                "ಸಮಾನ ನೀರು ಹರಿವು ಮತ್ತು ಮಣ್ಣಿನ ಹೀರಿಕೊಳ್ಳುವಿಕೆ ನೀರು ನಿಲ್ಲುವುದನ್ನು ತಡೆಯುತ್ತದೆ.",
            ),
        })

        return {
            "field_id": field.id,
            "field_name": field.name,
            "crop_type": crop,
            "growth_stage": stage,
            "soil_type": soil,
            "irrigation_type": irrigation_type,
            "language": lang,
            "model_used": ml_out.get("model_used", model_name),
            "irrigation_required": irr_req,
            "urgency_level": urgency,
            "recommended_water_liters": round(water_liters, 0),
            "optimized_time_window": optimized_window,
            "optimized_date": optimized_date,
            "target_moisture_range": target_range,
            "sensor_offline": sensor_offline,
            "sensor_warning": sensor_warning,
            "last_reading_at": latest_reading.timestamp.isoformat() if latest_reading and latest_reading.timestamp else None,
            "recommendations": cards,
            "generated_at": datetime.utcnow().isoformat(),
        }
