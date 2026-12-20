"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "INPUT",
  "SELECT",
  "OPTION",
  "CODE",
  "PRE",
  "SVG",
]);

function shouldTranslateText(trimmed) {
  if (!trimmed || trimmed.length < 2 || trimmed.length > 220) return false;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  if (/^(https?:\/\/|mailto:|\S+@\S+\.\S+$)/i.test(trimmed)) return false;
  if (/^(FIELD|FARM|FARMER|S|SLOT)_[A-Z0-9_]+$/i.test(trimmed)) return false;
  if (/^(E-Kisaan|Sarvam AI|XGBoost|LSTM|Random Forest|OpenWeatherMap|CSV|UTC|ID:|pH)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

function getCache(lang) {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(`ekisaan_sarvam_cache_${lang}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCache(lang, cacheObj) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`ekisaan_sarvam_cache_${lang}`, JSON.stringify(cacheObj));
  } catch {
    // ignore quota errors
  }
}

export default function SarvamAutoTranslator() {
  const { language } = useApp();
  const pathname = usePathname();
  const originalsRef = useRef(new WeakMap());
  const appliedRef = useRef(new WeakMap());
  const timerRef = useRef(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const collectTextNodes = () => {
      const nodes = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
          if (parent.closest(".notranslate, [data-no-translate='true']")) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      let n;
      while ((n = walker.nextNode())) {
        nodes.push(n);
      }
      return nodes;
    };

    const restoreOriginals = (nodesList) => {
      for (const node of nodesList) {
        const orig = originalsRef.current.get(node);
        if (orig !== undefined && node.nodeValue !== orig) {
          node.nodeValue = orig;
        }
        appliedRef.current.delete(node);
      }
    };

    const applyTranslations = async () => {
      if (inFlightRef.current) return;
      const nodes = collectTextNodes();

      if (language === "en") {
        restoreOriginals(nodes);
        return;
      }

      if (!ekisaanApi.getToken()) return;

      const cache = getCache(language);
      const pendingNodes = [];
      const missingSet = new Set();

      for (const node of nodes) {
        const currentVal = node.nodeValue || "";
        const lastApplied = appliedRef.current.get(node);

        // Only update English base if React rendered fresh English text
        if (
          originalsRef.current.get(node) === undefined ||
          (currentVal !== lastApplied && /[A-Za-z]{2,}/.test(currentVal))
        ) {
          originalsRef.current.set(node, currentVal);
        }

        const origVal = originalsRef.current.get(node) || currentVal;
        const trimmed = origVal.trim();
        if (!shouldTranslateText(trimmed)) continue;

        if (cache[trimmed]) {
          const lead = origVal.match(/^\s*/)?.[0] || "";
          const trail = origVal.match(/\s*$/)?.[0] || "";
          const nextVal = `${lead}${cache[trimmed]}${trail}`;
          if (node.nodeValue !== nextVal) {
            node.nodeValue = nextVal;
          }
          appliedRef.current.set(node, nextVal);
        } else {
          pendingNodes.push(node);
          missingSet.add(trimmed);
        }
      }

      const missing = Array.from(missingSet);
      if (missing.length === 0) return;

      inFlightRef.current = true;
      try {
        for (let i = 0; i < missing.length; i += 60) {
          const chunk = missing.slice(i, i + 60);
          const translatedMap = await ekisaanApi.translateBatch(chunk, language, "en");
          Object.assign(cache, translatedMap);
        }
        saveCache(language, cache);

        for (const node of pendingNodes) {
          const origVal = originalsRef.current.get(node);
          if (!origVal) continue;
          const trimmed = origVal.trim();
          const tr = cache[trimmed];
          if (tr) {
            const lead = origVal.match(/^\s*/)?.[0] || "";
            const trail = origVal.match(/\s*$/)?.[0] || "";
            const nextVal = `${lead}${tr}${trail}`;
            node.nodeValue = nextVal;
            appliedRef.current.set(node, nextVal);
          }
        }
      } catch (err) {
        console.warn("[SarvamAutoTranslator] Batch translation notice:", err?.message);
      } finally {
        inFlightRef.current = false;
      }
    };

    const scheduleApply = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(applyTranslations, 180);
    };

    scheduleApply();

    const observer = new MutationObserver(() => {
      if (language !== "en") {
        scheduleApply();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      observer.disconnect();
      restoreOriginals(collectTextNodes());
    };
  }, [language, pathname]);

  return null;
}
