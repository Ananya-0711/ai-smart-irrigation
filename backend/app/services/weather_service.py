import os
import logging
import requests
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, Tuple, Optional, List, Any
from sqlalchemy.orm import Session
from app.models.models import WeatherRecord
from app.schemas.schemas import WeatherResponse, DailyForecastItem

logger = logging.getLogger("ekisaan.weather")

# In-memory TTL Cache: {(lat, lon): (cached_at, WeatherResponse)}
_weather_cache: Dict[Tuple[float, float], Tuple[datetime, WeatherResponse]] = {}

CACHE_TTL_MINUTES = int(os.getenv("WEATHER_CACHE_TTL_MINUTES", "30"))


class WeatherService:
    @staticmethod
    def geocode_location(location: str) -> Tuple[float, float]:
        """
        Resolves a human-readable village/city/district name to (latitude, longitude)
        using OpenWeatherMap Geocoding API. Falls back to Dharwad (15.4589, 75.0078) if unavailable.
        """
        default_coords = (15.4589, 75.0078)
        if not location or not location.strip():
            return default_coords
        api_key = WeatherService.get_api_key()
        if not api_key:
            return default_coords
        try:
            resp = requests.get(
                "https://api.openweathermap.org/geo/1.0/direct",
                params={"q": location.strip(), "limit": 1, "appid": api_key},
                headers={"User-Agent": "EKisaanSmartIrrigation/1.0"},
                timeout=4,
            )
            if resp.status_code == 200:
                results = resp.json()
                if results and isinstance(results, list):
                    lat = float(results[0].get("lat", default_coords[0]))
                    lon = float(results[0].get("lon", default_coords[1]))
                    return (round(lat, 4), round(lon, 4))
        except Exception as exc:
            logger.info(f"Geocoding fallback for '{location}': {exc}")
        return default_coords

    @staticmethod
    def get_api_key() -> str:
        key = os.getenv("OPENWEATHER_API_KEY", "").strip()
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
                            if line.startswith("OPENWEATHER_API_KEY=") and not line.startswith("#"):
                                return line.split("=", 1)[1].strip()
                except Exception:
                    pass
        return ""

    @staticmethod
    def get_weather(lat: float, lon: float, db: Optional[Session] = None) -> WeatherResponse:
        """
        Retrieves weather with high-performance in-memory caching and graceful fallback.
        1. Checks TTL cache for rounded coordinates (lat_round, lon_round).
        2. If expired or missing, queries OpenWeatherMap.
        3. If OpenWeatherMap fails (e.g. key activating or network offline), returns localized fallback.
        4. Caches response for CACHE_TTL_MINUTES.
        """
        # Round coordinates to 2 decimals (~1.1 km precision) to maximize cache hits
        key = (round(lat, 2), round(lon, 2))
        now = datetime.utcnow()

        if key in _weather_cache:
            cached_at, cached_res = _weather_cache[key]
            if now - cached_at < timedelta(minutes=CACHE_TTL_MINUTES):
                # Return cached response instantly
                res_dict = cached_res.model_dump()
                res_dict["is_cached"] = True
                res_dict["last_updated"] = f"Cached {int((now - cached_at).total_seconds() // 60)}m ago"
                return WeatherResponse(**res_dict)

        # Attempt to fetch from OpenWeatherMap
        api_key = WeatherService.get_api_key()
        weather_res = None

        if api_key:
            weather_res = WeatherService._fetch_from_openweathermap(lat, lon, api_key)

        # If OpenWeatherMap fetch failed or key not configured, use localized realistic fallback
        if not weather_res:
            weather_res = WeatherService._get_fallback_weather(lat, lon)

        # Store in cache
        _weather_cache[key] = (now, weather_res)

        # Store in database if DB session provided
        if db:
            try:
                db_record = WeatherRecord(
                    location=weather_res.location,
                    latitude=lat,
                    longitude=lon,
                    temperature=weather_res.temperature,
                    air_humidity=weather_res.air_humidity,
                    wind_speed=weather_res.wind_speed,
                    rain_probability=weather_res.rain_probability,
                    expected_rainfall=weather_res.expected_rainfall,
                    condition=weather_res.condition,
                    condition_code=weather_res.condition_code,
                    summary=weather_res.summary,
                    recorded_at=now,
                )
                db.add(db_record)
                db.commit()
            except Exception as e:
                db.rollback()
                logger.warning(f"Failed to persist weather record: {e}")

        return weather_res

    @staticmethod
    def _map_condition_code(
        condition_main: str,
        rain_prob: float,
        expected_rain: float,
        temp: float,
    ) -> str:
        c = (condition_main or "").lower()
        if "thunder" in c or "storm" in c:
            return "THUNDERSTORM"
        if expected_rain > 0.5 or rain_prob >= 50.0 or "rain" in c or "drizzle" in c:
            return "RAIN"
        if "few clouds" in c or "scattered" in c or "partly" in c:
            return "PARTLY_CLOUDY"
        if "cloud" in c or "overcast" in c or "mist" in c or "fog" in c or "haze" in c:
            return "CLOUDY"
        if temp > 35.0:
            return "HOT"
        return "SUNNY"

    @staticmethod
    def _format_local_day(dt_unix: int, tz_offset_sec: int, today_date_str: str) -> Tuple[str, str, str, bool]:
        tz = timezone(timedelta(seconds=int(tz_offset_sec or 0)))
        local_dt = datetime.fromtimestamp(int(dt_unix), tz=timezone.utc).astimezone(tz)
        date_str = local_dt.strftime("%Y-%m-%d")
        is_today = date_str == today_date_str
        day_label = "Today" if is_today else local_dt.strftime("%a")
        date_label = local_dt.strftime("%b %d").replace(" 0", " ")
        return date_str, day_label, date_label, is_today

    @staticmethod
    def _fetch_onecall_30(lat: float, lon: float, api_key: str) -> Tuple[Optional[WeatherResponse], Optional[str]]:
        """
        Attempts OpenWeatherMap One Call API 3.0 for 7-day daily forecasts.
        Returns (WeatherResponse, limitation_reason).
        """
        url = "https://api.openweathermap.org/data/3.0/onecall"
        params = {
            "lat": lat,
            "lon": lon,
            "appid": api_key,
            "units": "metric",
            "exclude": "minutely,alerts",
        }
        try:
            resp = requests.get(
                url,
                params=params,
                headers={"User-Agent": "EKisaanSmartIrrigation/1.0"},
                timeout=6,
            )
            if resp.status_code in (401, 403):
                return None, (
                    "OpenWeatherMap One Call API 3.0 requires a separate 'One Call by Call' subscription. "
                    "Showing available OpenWeatherMap 5-day forecast instead (days 6–7 are not fabricated)."
                )
            if resp.status_code == 429:
                return None, "OpenWeatherMap rate limit reached. Showing cached or fallback status."
            if resp.status_code != 200:
                return None, f"OpenWeatherMap One Call 3.0 unavailable (HTTP {resp.status_code})."

            data = resp.json()
            tz_name = data.get("timezone", "Asia/Kolkata")
            tz_offset = int(data.get("timezone_offset", 19800))
            curr = data.get("current", {})
            daily_raw = data.get("daily", [])[:7]

            tz = timezone(timedelta(seconds=tz_offset))
            today_str = datetime.now(timezone.utc).astimezone(tz).strftime("%Y-%m-%d")

            curr_temp = round(float(curr.get("temp", 28.0)), 1)
            curr_hum = round(float(curr.get("humidity", 55.0)), 1)
            curr_wind = round(float(curr.get("wind_speed", 4.0)), 1)
            curr_w = (curr.get("weather") or [{}])[0]
            curr_main = curr_w.get("main", "Clear")
            curr_desc = curr_w.get("description", "Clear sky").capitalize()

            daily_items: List[DailyForecastItem] = []
            for d in daily_raw:
                dt_val = int(d.get("dt", 0))
                date_str, day_lbl, date_lbl, is_today = WeatherService._format_local_day(
                    dt_val, tz_offset, today_str
                )
                t_obj = d.get("temp") or {}
                t_min = round(float(t_obj.get("min", curr_temp)), 1)
                t_max = round(float(t_obj.get("max", curr_temp)), 1)
                hum = round(float(d.get("humidity", curr_hum)), 1)
                pop_pct = round(float(d.get("pop", 0.0)) * 100.0, 0)
                rain_mm = round(float(d.get("rain", 0.0) or 0.0), 1)
                w_item = (d.get("weather") or [{}])[0]
                w_main = w_item.get("main", "Clear")
                w_desc = w_item.get("description", "Clear sky").capitalize()
                w_icon = w_item.get("icon", "01d")
                cond_code = WeatherService._map_condition_code(
                    f"{w_main} {w_desc}", pop_pct, rain_mm, t_max
                )
                daily_items.append(
                    DailyForecastItem(
                        dt=dt_val,
                        date=date_str,
                        day_label=day_lbl,
                        date_label=date_lbl,
                        temp_min=t_min,
                        temp_max=t_max,
                        humidity=hum,
                        rain_probability=pop_pct,
                        expected_rainfall_mm=rain_mm,
                        condition=w_main,
                        description=w_desc,
                        condition_code=cond_code,
                        icon=w_icon,
                        is_today=is_today,
                    )
                )

            today_fc = daily_items[0] if daily_items else None
            rain_prob = today_fc.rain_probability if today_fc else 0.0
            expected_rain = today_fc.expected_rainfall_mm if today_fc else 0.0
            curr_code = WeatherService._map_condition_code(
                f"{curr_main} {curr_desc}", rain_prob, expected_rain, curr_temp
            )

            # Reverse-resolve city name via 2.5 current weather only for readable label if needed
            city_label = tz_name.split("/")[-1].replace("_", " ")
            summary = (
                f"Live 7-day One Call 3.0 forecast: {curr_desc} at {curr_temp}°C, "
                f"humidity {curr_hum}%, rain probability {rain_prob}%."
            )
            return WeatherResponse(
                location=city_label,
                latitude=lat,
                longitude=lon,
                temperature=curr_temp,
                air_humidity=curr_hum,
                wind_speed=curr_wind,
                rain_probability=rain_prob,
                expected_rainfall=expected_rain,
                condition=curr_desc,
                condition_code=curr_code,
                summary=summary,
                uv_index=f"UV {round(float(curr.get('uvi', 5.0)), 1)}",
                last_updated="Just now (OpenWeatherMap One Call 3.0)",
                is_cached=False,
                timezone=tz_name,
                timezone_offset=tz_offset,
                daily_forecast=daily_items,
                forecast_days_available=len(daily_items),
                seven_day_supported=len(daily_items) >= 7,
                forecast_source="OpenWeatherMap One Call 3.0",
                forecast_limitation=None,
                weather_status="live",
            ), None
        except requests.Timeout:
            return None, "OpenWeatherMap One Call 3.0 request timed out."
        except requests.RequestException as exc:
            return None, f"OpenWeatherMap One Call 3.0 network error: {exc}"
        except Exception as exc:
            logger.warning(f"One Call 3.0 parse error: {exc}")
            return None, "OpenWeatherMap One Call 3.0 parse error."

    @staticmethod
    def _fetch_from_openweathermap(lat: float, lon: float, api_key: str) -> Optional[WeatherResponse]:
        # 1. Try One Call API 3.0 first for true 7-day forecast
        onecall_res, limitation_msg = WeatherService._fetch_onecall_30(lat, lon, api_key)
        if onecall_res is not None:
            return onecall_res

        # 2. Fallback to OpenWeatherMap 2.5 /weather + /forecast (never fabricate days 6-7)
        curr_url = "https://api.openweathermap.org/data/2.5/weather"
        forecast_url = "https://api.openweathermap.org/data/2.5/forecast"
        try:
            resp = requests.get(
                curr_url,
                params={"lat": lat, "lon": lon, "appid": api_key, "units": "metric"},
                headers={"User-Agent": "EKisaanSmartIrrigation/1.0"},
                timeout=5,
            )
            if resp.status_code == 429:
                logger.warning("OpenWeatherMap 2.5 rate limit hit (HTTP 429).")
                return None
            if resp.status_code != 200:
                return None
            data = resp.json()

            main = data.get("main", {})
            weather_desc = data.get("weather", [{}])[0]
            wind = data.get("wind", {})
            curr_rain = data.get("rain", {})
            tz_offset = int(data.get("timezone", 19800))

            temp = round(float(main.get("temp", 28.5)), 1)
            humidity = round(float(main.get("humidity", 55.0)), 1)
            wind_speed = round(float(wind.get("speed", 4.5)), 1)
            condition = weather_desc.get("main", "Clear").title()
            desc = weather_desc.get("description", "Clear sky").capitalize()
            city = data.get("name") or "Dharwad"
            country = (data.get("sys") or {}).get("country", "IN")

            rain_prob = 0.0
            expected_rain = round(float(curr_rain.get("1h", 0.0) or curr_rain.get("3h", 0.0)), 2)
            daily_items: List[DailyForecastItem] = []

            try:
                fc_resp = requests.get(
                    forecast_url,
                    params={"lat": lat, "lon": lon, "appid": api_key, "units": "metric"},
                    headers={"User-Agent": "EKisaanSmartIrrigation/1.0"},
                    timeout=5,
                )
                if fc_resp.status_code == 200:
                    fc_data = fc_resp.json()
                    fc_tz_offset = int((fc_data.get("city") or {}).get("timezone", tz_offset))
                    tz_offset = fc_tz_offset
                    fc_list = fc_data.get("list", [])

                    next_24h = fc_list[:8]
                    if next_24h:
                        pops = [float(item.get("pop", 0) or 0) for item in next_24h]
                        rain_prob = round(max(pops) * 100.0, 1)
                        expected_rain = round(
                            sum(
                                float(item.get("rain", {}).get("3h", 0) or 0)
                                for item in next_24h
                                if isinstance(item.get("rain"), dict)
                            ),
                            2,
                        )

                    # Group 3-hour entries by local calendar date
                    tz = timezone(timedelta(seconds=tz_offset))
                    today_str = datetime.now(timezone.utc).astimezone(tz).strftime("%Y-%m-%d")
                    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
                    for item in fc_list:
                        dt_val = int(item.get("dt", 0))
                        local_dt = datetime.fromtimestamp(dt_val, tz=timezone.utc).astimezone(tz)
                        grouped[local_dt.strftime("%Y-%m-%d")].append(item)

                    for date_str in sorted(grouped.keys())[:7]:
                        items = grouped[date_str]
                        first_dt = int(items[0].get("dt", 0))
                        _, day_lbl, date_lbl, is_today = WeatherService._format_local_day(
                            first_dt, tz_offset, today_str
                        )
                        temps_min = [float((it.get("main") or {}).get("temp_min", temp)) for it in items]
                        temps_max = [float((it.get("main") or {}).get("temp_max", temp)) for it in items]
                        hums = [float((it.get("main") or {}).get("humidity", humidity)) for it in items]
                        pops = [float(it.get("pop", 0) or 0) for it in items]
                        rains = [
                            float((it.get("rain") or {}).get("3h", 0) or 0)
                            for it in items
                            if isinstance(it.get("rain"), dict)
                        ]
                        # Pick midday/representative weather icon
                        mid_item = items[len(items) // 2]
                        w_obj = (mid_item.get("weather") or [{}])[0]
                        w_main = w_obj.get("main", condition)
                        w_desc = w_obj.get("description", desc).capitalize()
                        w_icon = w_obj.get("icon", "01d")
                        day_pop = round(max(pops) * 100.0, 0) if pops else 0.0
                        day_rain = round(sum(rains), 1)
                        day_tmax = round(max(temps_max), 1)
                        day_tmin = round(min(temps_min), 1)
                        cond_code = WeatherService._map_condition_code(
                            f"{w_main} {w_desc}", day_pop, day_rain, day_tmax
                        )
                        daily_items.append(
                            DailyForecastItem(
                                dt=first_dt,
                                date=date_str,
                                day_label=day_lbl,
                                date_label=date_lbl,
                                temp_min=day_tmin,
                                temp_max=day_tmax,
                                humidity=round(sum(hums) / max(1, len(hums)), 1),
                                rain_probability=day_pop,
                                expected_rainfall_mm=day_rain,
                                condition=w_main,
                                description=w_desc,
                                condition_code=cond_code,
                                icon=w_icon,
                                is_today=is_today,
                            )
                        )
            except Exception as fc_err:
                logger.info(f"Forecast enrichment notice: {fc_err}")

            condition_code = WeatherService._map_condition_code(
                f"{condition} {desc}", rain_prob, expected_rain, temp
            )
            summary = (
                f"Live forecast for {city}: {desc} at {temp}°C, humidity {humidity}%, wind {wind_speed} m/s. "
                f"24h rain probability: {rain_prob}%. "
                f"{'Rain expected; delay irrigation cycle.' if condition_code in ('RAIN', 'THUNDERSTORM') else 'Favorable conditions for scheduled drip irrigation.'}"
            )

            return WeatherResponse(
                location=f"{city}, {'India' if country == 'IN' else country}",
                latitude=lat,
                longitude=lon,
                temperature=temp,
                air_humidity=humidity,
                wind_speed=wind_speed,
                rain_probability=rain_prob,
                expected_rainfall=expected_rain,
                condition=desc,
                condition_code=condition_code,
                summary=summary,
                uv_index="Moderate (5.0)",
                last_updated="Just now (Live OpenWeatherMap 2.5)",
                is_cached=False,
                timezone="Asia/Kolkata" if tz_offset == 19800 else f"UTC{tz_offset // 3600:+d}",
                timezone_offset=tz_offset,
                daily_forecast=daily_items,
                forecast_days_available=len(daily_items),
                seven_day_supported=False,
                forecast_source="OpenWeatherMap 5-Day / 3-Hour Forecast",
                forecast_limitation=limitation_msg,
                weather_status="limited" if limitation_msg else "live",
            )
        except requests.RequestException as e:
            logger.warning(f"OpenWeatherMap request failed: {e}")
        except Exception as e:
            logger.warning(f"OpenWeatherMap unexpected error: {e}")

        return None

    @staticmethod
    def _get_fallback_weather(lat: float, lon: float) -> WeatherResponse:
        """
        Honest unavailable/offline response without fabricating multi-day forecasts.
        """
        return WeatherResponse(
            location="Dharwad, Karnataka",
            latitude=lat,
            longitude=lon,
            temperature=29.0,
            air_humidity=45.0,
            wind_speed=4.0,
            rain_probability=0.0,
            expected_rainfall=0.0,
            condition="Weather Service Unavailable",
            condition_code="SUNNY",
            summary="Live OpenWeatherMap forecast is currently unavailable. Check connectivity or API configuration.",
            uv_index="Unavailable",
            last_updated="Offline (Fallback)",
            is_cached=False,
            timezone="Asia/Kolkata",
            timezone_offset=19800,
            daily_forecast=[],
            forecast_days_available=0,
            seven_day_supported=False,
            forecast_source="Offline Fallback",
            forecast_limitation="Live OpenWeatherMap forecast is currently unavailable. Multi-day forecast is not fabricated.",
            weather_status="unavailable",
        )

