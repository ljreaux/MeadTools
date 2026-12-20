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
  if (!clientId && (buildProfile === "preview" || buildProfile === "development-simulator")) {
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
export function withSentryUploads(plugins: PluginEntry[], env: SentryUploadEnv): PluginEntry[] {
  const organization = env.SENTRY_ORG?.trim();
  const project = env.SENTRY_PROJECT?.trim();
  if (!organization || !project) return plugins;
  return [
    ...plugins,
    ["@sentry/react-native/expo", { url: "https://sentry.io/", organization, project }]
  ];
}

export default function mobileAppConfig({
  config
}: ConfigContext): ExpoConfig {
  const staticConfig = appJson.expo as ExpoConfig;
  const plugins = withSentryUploads(withSupportedLocales(staticConfig.plugins ?? []), process.env);

  return {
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
  };
}
