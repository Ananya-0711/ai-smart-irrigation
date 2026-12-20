import os
import json
import logging
from functools import lru_cache
from typing import List, Dict, Optional, Tuple

logger = logging.getLogger("ekisaan.knowledge")

KNOWLEDGE_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "data", "agri_knowledge.json"
)


class KnowledgeService:
    """
    Lightweight, high-performance in-memory agricultural knowledge retrieval engine.
    Matches farmer queries against verified ICAR & KVK agronomic cards.
    """

    _knowledge_cache: Optional[List[Dict]] = None

    @classmethod
    def _load_knowledge_base(cls) -> List[Dict]:
        if cls._knowledge_cache is not None:
            return cls._knowledge_cache

        if os.path.exists(KNOWLEDGE_FILE_PATH):
            try:
                with open(KNOWLEDGE_FILE_PATH, "r", encoding="utf-8") as f:
                    cls._knowledge_cache = json.load(f)
                    logger.info(f"Loaded {len(cls._knowledge_cache)} curated agronomic facts.")
                    return cls._knowledge_cache
            except Exception as e:
                logger.error(f"Error loading agri_knowledge.json: {e}")
        cls._knowledge_cache = []
        return cls._knowledge_cache

    @classmethod
    def find_relevant_facts(
        cls,
        query: str,
        crop: Optional[str] = None,
        language: str = "kn",
        top_k: int = 2,
    ) -> List[str]:
        """
        Finds the top-k most relevant verified agricultural facts for a farmer's question.
        Uses an LRU cache for fast repeated lookups.
        """
        if not query or not query.strip():
            return []
        return list(cls._cached_lookup(query.strip(), crop or "", language or "kn", top_k))

    @classmethod
    @lru_cache(maxsize=256)
    def _cached_lookup(
        cls,
        query: str,
        crop: str,
        language: str,
        top_k: int,
    ) -> Tuple[str, ...]:
        knowledge_items = cls._load_knowledge_base()
        if not knowledge_items:
            return tuple()

        q_lower = query.lower()
        scored_items = []

        lang_field = "fact_en"
        if language in ["kn", "kn-IN", "kannada"]:
            lang_field = "fact_kn"
        elif language in ["hi", "hi-IN", "hindi"]:
            lang_field = "fact_hi"

        for item in knowledge_items:
            score = 0
            keywords = item.get("keywords", [])
            item_crop = (item.get("crop") or "").lower()
            crop_lower = crop.lower() if crop else ""

            # Enforce crop relevance: skip crop-specific cards that don't match
            # the field's crop unless the user explicitly mentioned that crop.
            crop_matches = bool(
                crop_lower and item_crop and (crop_lower in item_crop or item_crop in crop_lower)
            )
            explicit_crop_in_query = bool(item_crop and item_crop != "general" and item_crop in q_lower)
            if item_crop and item_crop != "general" and not crop_matches and not explicit_crop_in_query:
                continue

            # Crop matching boost
            if crop_matches:
                score += 3

            # Keyword matching (require keyword match; crop boost alone should not return a card)
            kw_score = 0
            for kw in keywords:
                kw_lower = kw.lower()
                if kw_lower in q_lower:
                    kw_score += 2 if len(kw_lower) > 3 else 1

            if kw_score > 0:
                score += kw_score
                fact_text = item.get(lang_field) or item.get("fact_en", "")
                if fact_text:
                    scored_items.append((score, fact_text))

        # Sort descending by relevance score
        scored_items.sort(key=lambda x: x[0], reverse=True)
        return tuple(text for _, text in scored_items[:top_k])
