import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { BN_EXACT, BN_PATTERNS, translateUiText } from './bnDictionary';

const LanguageContext = createContext(null);
const STORAGE_KEY = 'msp_language';
const ORIGINAL_TITLE =
  typeof document !== 'undefined' ? document.title : 'My Smart Print — Personal Print Desk';
const SKIP_SELECTOR =
  'script, style, noscript, code, pre, kbd, samp, [translate="no"], [data-no-translate], .notranslate';
const TRANSLATE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function initialLanguage() {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'bn' || saved === 'en') return saved;
  } catch {
    // Private browsing can block localStorage; fall back to browser language.
  }
  const browser = String(navigator.language || '').toLowerCase();
  return browser.startsWith('bn') ? 'bn' : 'en';
}

function normalizeKey(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

// Case-insensitive lookup map built once from the exact dictionary.
const EXACT_LOWER = new Map();
for (const [key, value] of Object.entries(BN_EXACT)) {
  EXACT_LOWER.set(normalizeKey(key).toLowerCase(), value);
}

export function lookupBangla(raw) {
  if (!raw) return raw;
  const match = String(raw).match(/^(\s*)([\s\S]*?)(\s*)$/);
  const lead = match ? match[1] : '';
  const core = match ? match[2] : String(raw);
  const trail = match ? match[3] : '';
  const normalized = normalizeKey(core);
  if (!normalized) return raw;
  // Leave numbers, currency symbols, URLs and punctuation-only strings alone.
  if (!/[A-Za-z]{2,}/.test(normalized)) return raw;
  if (/^(https?:\/\/|www\.)/i.test(normalized)) return raw;

  const exact =
    BN_EXACT[normalized] ??
    EXACT_LOWER.get(normalized.toLowerCase()) ??
    translateUiText(normalized);
  let translated = exact;
  if (translated === undefined) {
    for (const [pattern, replacement] of BN_PATTERNS) {
      pattern.lastIndex = 0;
      if (pattern.test(normalized)) {
        translated = normalized.replace(pattern, replacement);
        break;
      }
    }
  }
  if (translated === undefined || translated === normalized) return raw;
  return `${lead}${translated}${trail}`;
}

function skipElement(element) {
  if (!element) return true;
  if (element.closest?.(SKIP_SELECTOR)) return true;
  const tag = element.tagName;
  return tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'PRE';
}

function translateTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const parent = node.parentElement;
  if (!parent) return;
  if (skipElement(parent)) return;
  const current = node.nodeValue;
  if (!current || !current.trim()) return;
  if (node.__i18nRendered !== undefined && current === node.__i18nRendered) return;
  const source = current;
  const next = lookupBangla(source);
  node.__i18nSource = source;
  node.__i18nRendered = next;
  if (next !== source) {
    node.nodeValue = next;
  }
}

function translateAttributes(element, onlyAttrs = null) {
  if (!element || element.nodeType !== 1) return;
  if (skipElement(element)) return;
  const attrs = onlyAttrs || TRANSLATE_ATTRS;
  for (const attr of attrs) {
    if (!TRANSLATE_ATTRS.includes(attr)) continue;
    const current = element.getAttribute(attr);
    if (!current || !current.trim()) continue;
    const rendered = element.__i18nRenderedAttrs?.[attr];
    if (rendered !== undefined && current === rendered) continue;
    const source = current;
    const next = lookupBangla(source);
    if (!element.__i18nSourceAttrs) element.__i18nSourceAttrs = {};
    if (!element.__i18nRenderedAttrs) element.__i18nRenderedAttrs = {};
    element.__i18nSourceAttrs[attr] = source;
    element.__i18nRenderedAttrs[attr] = next;
    if (next !== source) element.setAttribute(attr, next);
  }
}

function walkSubtree(root, visitNode, visitElement) {
  if (!root) return;
  if (root.nodeType === 3) {
    visitNode(root);
    return;
  }
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode();
  while (textNode) {
    visitNode(textNode);
    textNode = walker.nextNode();
  }
  if (root.nodeType === 1) {
    visitElement(root);
    root.querySelectorAll('*').forEach(visitElement);
  } else if (root.querySelectorAll) {
    root.querySelectorAll('*').forEach(visitElement);
  }
}

function applyBangla(root) {
  if (!root) return;
  walkSubtree(root, translateTextNode, (element) => translateAttributes(element));
}

function restoreEnglish(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.__i18nSource !== undefined && node.nodeValue === node.__i18nRendered) {
      node.nodeValue = node.__i18nSource;
    }
    delete node.__i18nSource;
    delete node.__i18nRendered;
    node = walker.nextNode();
  }
  if (root.nodeType === 1) {
    [root, ...root.querySelectorAll('*')].forEach((element) => {
      if (!element.__i18nSourceAttrs) return;
      for (const [attr, source] of Object.entries(element.__i18nSourceAttrs)) {
        if (element.getAttribute(attr) === element.__i18nRenderedAttrs?.[attr]) {
          element.setAttribute(attr, source);
        }
      }
      delete element.__i18nSourceAttrs;
      delete element.__i18nRenderedAttrs;
    });
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(initialLanguage);

  const setLanguage = useCallback((next) => {
    const safe = next === 'bn' ? 'bn' : 'en';
    try {
      window.localStorage.setItem(STORAGE_KEY, safe);
    } catch {
      // Storage is optional; state still switches for this tab.
    }
    setLanguageState(safe);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((current) => {
      const next = current === 'bn' ? 'en' : 'bn';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  // DOM-level localisation keeps every screen bilingual, including dynamically
  // generated validation messages, printer lists, toasts and stored orders.
  useEffect(() => {
    const root = document.getElementById('root');
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
    document.documentElement.classList.toggle('lang-bn', language === 'bn');
    if (!root) return undefined;

    if (language !== 'bn') {
      restoreEnglish(root);
      document.title = ORIGINAL_TITLE;
      return undefined;
    }

    document.title = lookupBangla(ORIGINAL_TITLE);

    let observer = null;
    const start = () => {
      applyBangla(root);
      document.title = lookupBangla(ORIGINAL_TITLE);
      observer = new MutationObserver((mutations) => {
        if (!observer) return;
        observer.disconnect();
        try {
          for (const mutation of mutations) {
            if (mutation.type === 'characterData') {
              translateTextNode(mutation.target);
            } else if (mutation.type === 'attributes') {
              if (mutation.target.nodeType === 1) {
                translateAttributes(mutation.target, [mutation.attributeName]);
              }
            } else if (mutation.type === 'childList') {
              for (const added of mutation.addedNodes) {
                if (added.nodeType === 3) translateTextNode(added);
                else if (added.nodeType === 1) applyBangla(added);
              }
            }
          }
        } finally {
          if (observer) {
            observer.observe(root, {
              subtree: true,
              childList: true,
              characterData: true,
              attributes: true,
              attributeFilter: TRANSLATE_ATTRS,
            });
          }
        }
      });
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: TRANSLATE_ATTRS,
      });
    };

    // Translate immediately so background tabs and fast route changes do not
    // wait for an animation frame; the observer handles later React updates.
    start();
    return () => {
      if (observer) observer.disconnect();
      observer = null;
    };
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      isBangla: language === 'bn',
      setLanguage,
      toggleLanguage,
    }),
    [language, setLanguage, toggleLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    return {
      language: 'en',
      isBangla: false,
      setLanguage: () => {},
      toggleLanguage: () => {},
    };
  }
  return context;
}
