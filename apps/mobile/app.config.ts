import type { ConfigContext, ExpoConfig } from "expo/config";

import { supportedLocales } from "@meadtools/i18n";

import appJson from "./app.json";

type GoogleIosSchemeOptions = {
  clientId?: string;
  buildProfile?: string;
};

export function getGoogleIosUrlScheme({
  clientId,
  buildProfile
}: GoogleIosSchemeOptions) {
  if (
    !clientId &&
    (buildProfile === "preview" || buildProfile === "development-simulator")
  ) {
    // Preview and simulator development can use password sign-in while config loads.
    return "com.googleusercontent.apps.000000000000-ci";
  }

  if (!clientId?.endsWith(".apps.googleusercontent.com")) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must be set to the iOS OAuth client ID"
    );
  }

  return `com.googleusercontent.apps.${clientId.slice(
    0,
    -".apps.googleusercontent.com".length
  )}`;
}

type PluginEntry = NonNullable<ExpoConfig["plugins"]>[number];

/**
 * Declares the app's languages to iOS (CFBundleLocalizations, so system
 * controls such as date pickers follow German) and Android 13+ (the per-app
 * language setting). The list comes from @meadtools/i18n, so a new language
 * is added in one place.
 */
export function withSupportedLocales(plugins: PluginEntry[]): PluginEntry[] {
  return plugins.map((plugin) =>
    plugin === "expo-localization"
      ? ["expo-localization", { supportedLocales: [...supportedLocales] }]
      : plugin
  );
}

type SentryUploadEnv = Record<string, string | undefined>;

/**
 * Adds Sentry's build-time upload of source maps and native debug symbols
 * when the EAS environment names a Sentry organization and project. Without
 * them the plugin is left out, because its upload step fails the build when
 * Sentry isn't set up. SENTRY_AUTH_TOKEN must be in the same environments.
 */
export function withSentryUploads(
  plugins: PluginEntry[],
  env: SentryUploadEnv
): PluginEntry[] {
  const organization = env.SENTRY_ORG?.trim();
  const project = env.SENTRY_PROJECT?.trim();
  if (!organization || !project) return plugins;
  return [
    ...plugins,
    [
      "@sentry/react-native/expo",
      { url: "https://sentry.io/", organization, project }
    ]
  ];
}

/**
 * The website whose links open this build: the host of the MeadTools server
 * it uses (meadtools.com unless EXPO_PUBLIC_MEADTOOLS_API_URL says otherwise),
 * or none for local servers, which can't serve verified link files.
 */
export function appLinkHost(apiUrl: string | undefined) {
  let url: URL;
  try {
    url = new URL(apiUrl?.trim() || "https://meadtools.com");
  } catch {
    return null;
  }
  const local =
    url.hostname === "localhost" ||
    url.hostname.endsWith(".local") ||
    /^[\d.]+$|:/.test(url.hostname);
  return url.protocol === "https:" && !url.port && !local ? url.hostname : null;
}

const BREW_ID = "........-....-....-....-............";

/**
 * Universal Links (iOS) and verified App Links (Android) for the website's
 * pages the app has screens for. Keep the paths in step with
 * apps/web/lib/app-links.ts and src/linking/app-links.ts. Android path
 * patterns treat "." as any character, so the brew ID pattern only matches
 * IDs and leaves /account/brews/new and its sub-pages to the browser.
 */
export function withAppLinks(
  config: ExpoConfig,
  host: string | null
): ExpoConfig {
  if (!host) return config;
  const paths = ["", ...supportedLocales.map((locale) => `/${locale}`)].flatMap(
    (prefix) => [
      `${prefix}/brews/${BREW_ID}`,
      `${prefix}/account/brews/${BREW_ID}`,
      `${prefix}/recipes/.*`,
      `${prefix}/recipe-draft`
    ]
  );
  return {
    ...config,
    ios: { ...config.ios, associatedDomains: [`applinks:${host}`] },
    android: {
      ...config.android,
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: paths.map((pathPattern) => ({
            scheme: "https",
            host,
            pathPattern
          })),
          category: ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  };
}

export default function mobileAppConfig({ config }: ConfigContext): ExpoConfig {
  const staticConfig = appJson.expo as ExpoConfig;
  const plugins = withSentryUploads(
    withSupportedLocales(staticConfig.plugins ?? []),
    process.env
  );

  return withAppLinks(
    {
      ...config,
      ...staticConfig,
      plugins: [
        ...plugins,
        [
          "react-native-nitro-google-signin",
          {
            iosUrlScheme: getGoogleIosUrlScheme({
              clientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
              buildProfile: process.env.EAS_BUILD_PROFILE
            })
          }
        ]
      ] as ExpoConfig["plugins"]
    },
    appLinkHost(process.env.EXPO_PUBLIC_MEADTOOLS_API_URL)
  );
}
