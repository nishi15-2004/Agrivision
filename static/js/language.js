(function () {
    "use strict";

    const LANGUAGE_STORAGE_KEY = "agrivision_language";
    const RTL_LANGUAGES = new Set(["ks", "sd", "ur"]);
    const ATTRIBUTE_KEYS = {
        placeholder: "data-i18n-placeholder",
        title: "data-i18n-title",
        "aria-label": "data-i18n-aria-label",
        alt: "data-i18n-alt"
    };

    let activeLanguage = "en";
    let languageCatalog = {};
    let translations = {};

    function readSavedLanguage() {
        try {
            return localStorage.getItem(LANGUAGE_STORAGE_KEY) || "";
        } catch (error) {
            console.error("Unable to read the saved language:", error);
            return "";
        }
    }

    function saveLanguage(language) {
        try {
            localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
        } catch (error) {
            console.error("Unable to save the selected language:", error);
        }

        document.cookie =
            LANGUAGE_STORAGE_KEY + "=" + encodeURIComponent(language) +
            "; Max-Age=31536000; Path=/; SameSite=Lax";
    }

    function interpolate(value, parameters) {
        return String(value).replace(/\{(\w+)\}/g, function (match, name) {
            return Object.prototype.hasOwnProperty.call(parameters, name)
                ? String(parameters[name])
                : match;
        });
    }

    function translate(key, defaultText, parameters) {
        const fallback = defaultText === undefined ? key : defaultText;
        const value = Object.prototype.hasOwnProperty.call(translations, key)
            ? translations[key]
            : fallback;
        return interpolate(value, parameters || {});
    }

    function applyToElement(element) {
        const textKey = element.getAttribute("data-i18n");
        if (textKey) {
            if (!Object.prototype.hasOwnProperty.call(element.dataset, "i18nOriginal")) {
                element.dataset.i18nOriginal = element.textContent;
            }

            const text = translate(textKey, element.dataset.i18nOriginal);
            if (element.textContent !== text) {
                element.textContent = text;
            }
        }

        Object.keys(ATTRIBUTE_KEYS).forEach(function (attribute) {
            const key = element.getAttribute(ATTRIBUTE_KEYS[attribute]);
            if (!key) {
                return;
            }

            const originalKey = "i18nOriginal" +
                attribute.replace(/(^|-)(\w)/g, function (_, separator, letter) {
                    return letter.toUpperCase();
                });
            if (!Object.prototype.hasOwnProperty.call(element.dataset, originalKey)) {
                element.dataset[originalKey] = element.getAttribute(attribute) || "";
            }

            const value = translate(key, element.dataset[originalKey]);
            if (element.getAttribute(attribute) !== value) {
                element.setAttribute(attribute, value);
            }
        });
    }

    function applyTranslations(root) {
        if (root instanceof Element) {
            applyToElement(root);
        }

        const selector = [
            "[data-i18n]",
            "[data-i18n-placeholder]",
            "[data-i18n-title]",
            "[data-i18n-aria-label]",
            "[data-i18n-alt]"
        ].join(", ");
        root.querySelectorAll(selector).forEach(applyToElement);
    }

    async function setLanguage(language) {
        const selected = languageCatalog.find(function (item) {
            return item.code === language;
        });
        if (!selected) {
            throw new Error("Unsupported language code: " + language);
        }

        const response = await fetch(
            "/api/translations/" + encodeURIComponent(selected.code)
        );
        if (!response.ok) {
            throw new Error("Translation API error: " + response.status);
        }

        const data = await response.json();
        activeLanguage = selected.code;
        translations = data.translations || {};

        document.documentElement.lang = activeLanguage;
        document.documentElement.dir = RTL_LANGUAGES.has(activeLanguage)
            ? "rtl"
            : "ltr";
        document.documentElement.dataset.i18nMissing =
            String((data.missing_keys || []).length);

        applyTranslations(document);
        saveLanguage(activeLanguage);

        const select = document.getElementById("languageSelect");
        if (select && select.value !== activeLanguage) {
            select.value = activeLanguage;
        }

        window.dispatchEvent(new CustomEvent("agrivision:languagechange", {
            detail: {
                language: activeLanguage,
                missingKeys: data.missing_keys || [],
                translatedKeys: data.translated_keys || 0,
                totalKeys: data.total_keys || 0
            }
        }));
    }

    async function loadLanguages() {
        const response = await fetch("/api/languages");
        if (!response.ok) {
            throw new Error("Language API error: " + response.status);
        }

        const data = await response.json();
        languageCatalog = Array.isArray(data.languages) ? data.languages : [];

        const select = document.getElementById("languageSelect");
        if (select) {
            select.replaceChildren();
            languageCatalog.forEach(function (language) {
                const option = document.createElement("option");
                option.value = language.code;
                option.textContent =
                    language.native_name || language.name || language.code;
                select.appendChild(option);
            });
        }

        if (!languageCatalog.some(function (language) {
            return language.code === "en";
        })) {
            throw new Error("The active language catalog has no English entry.");
        }

        const savedLanguage = readSavedLanguage();
        const initialLanguage = languageCatalog.some(function (language) {
            return language.code === savedLanguage;
        }) ? savedLanguage : "en";

        await setLanguage(initialLanguage);

        if (select) {
            select.addEventListener("change", function () {
                setLanguage(select.value).catch(function (error) {
                    console.error("Unable to change the language:", error);
                    select.value = activeLanguage;
                });
            });
        }
    }

    window.AgriVisionI18n = {
        t: translate,
        apply: applyTranslations,
        setLanguage: setLanguage,
        get language() {
            return activeLanguage;
        }
    };

    document.addEventListener("DOMContentLoaded", function () {
        const observer = new MutationObserver(function (mutations) {
            mutations.forEach(function (mutation) {
                mutation.addedNodes.forEach(function (node) {
                    if (node instanceof Element) {
                        applyTranslations(node);
                    }
                });
            });
        });
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });

        loadLanguages().catch(function (error) {
            console.error("Unable to initialize the language system:", error);
        });
    });
})();
