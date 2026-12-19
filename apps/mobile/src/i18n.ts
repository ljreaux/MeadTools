import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";

import {
  defaultLocale,
  supportedLocales as sharedSupportedLocales,
  translationNamespaces,
  type AvailableLocale,
  type SupportedLocale,
  type TranslationNamespace,
  type TranslationResources
} from "@meadtools/i18n";

import { loadTranslationResource } from "@meadtools/i18n/resources";

// A dedicated instance; `use(initReactI18next)` below makes it the one
// react-i18next hooks read.
const i18n = createInstance();

const supportedLocales = sharedSupportedLocales;
const fallbackLocale = defaultLocale;
const namespaces = translationNamespaces;
const defaultNamespace = "default" satisfies TranslationNamespace;

function isSupportedLocale(locale: string): locale is SupportedLocale {
  return supportedLocales.includes(locale as SupportedLocale);
}

/** The app language for a device language; unsupported languages use English. */
function resolveAppLocale(
  deviceLanguageCode: string | null | undefined
): SupportedLocale {
  if (deviceLanguageCode && isSupportedLocale(deviceLanguageCode)) {
    return deviceLanguageCode;
  }

  return fallbackLocale;
}

function getInitialLocale(): SupportedLocale {
  return resolveAppLocale(Localization.getLocales()[0]?.languageCode);
}

async function loadResourcesForLocale(
  locale: AvailableLocale
): Promise<Record<TranslationNamespace, unknown>> {
  const resourceEntries = await Promise.all(
    namespaces.map(async (namespace) => {
      const resource = await loadTranslationResource(locale, namespace);

      return [namespace, resource] as const;
    })
  );

  return Object.fromEntries(resourceEntries) as Record<
    TranslationNamespace,
    unknown
  >;
}

export async function initI18n() {
  const lng = getInitialLocale();
  const localesToLoad = Array.from(new Set([fallbackLocale, lng]));

  const resources = Object.fromEntries(
    await Promise.all(
      localesToLoad.map(async (locale) => {
        const localeResources = await loadResourcesForLocale(locale);

        return [locale, localeResources] as const;
      })
    )
  ) as TranslationResources;

  await i18n.use(initReactI18next).init({
    lng,
    fallbackLng: fallbackLocale,
    ns: namespaces,
    defaultNS: defaultNamespace,
    resources,
    interpolation: {
      escapeValue: false
    },
    compatibilityJSON: "v4"
  });

  return i18n;
}

/**
 * Follows a language change made while the app runs. On Android the
 * activity stays alive when the language changes (expo-localization's
 * allowDynamicLocaleChangesAndroid), so the app switches itself; iOS
 * restarts the app instead.
 */
export async function changeToDeviceLanguage(
  deviceLanguageCode: string | null | undefined
) {
  const locale = resolveAppLocale(deviceLanguageCode);

  if (i18n.language === locale) {
    return;
  }

  if (!i18n.hasResourceBundle(locale, defaultNamespace)) {
    const resources = await loadResourcesForLocale(locale);

    for (const [namespace, resource] of Object.entries(resources)) {
      i18n.addResourceBundle(locale, namespace, resource, true, true);
    }
  }

  await i18n.changeLanguage(locale);
}

export default i18n;
