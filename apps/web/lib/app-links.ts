import { supportedLocales } from "@meadtools/i18n";

// Public by design: iOS and Android fetch both files anonymously.
const APPLE_TEAM_ID = "2587K5SRC6";
const APP_ID = "com.meadtools.mobile";

type AppLinkComponent = { "/": string; exclude?: true; comment?: string };

/**
 * The website paths MeadTools Mobile opens, as iOS link components. Keep
 * them in step with apps/mobile/src/linking/app-links.ts (which maps them to
 * app screens) and the Android intent filters in apps/mobile/app.config.ts.
 * Every path also works under a language prefix such as /de.
 */
export function appLinkComponents(): AppLinkComponent[] {
  const prefixes = ["", ...supportedLocales.map((locale) => `/${locale}`)];
  return prefixes.flatMap((prefix) => [
    // Exclusions come first: iOS uses the first component that matches.
    {
      "/": `${prefix}/account/brews/new`,
      exclude: true,
      comment: "New brew form"
    },
    {
      "/": `${prefix}/account/brews/*/link`,
      exclude: true,
      comment: "Hydrometer linking"
    },
    { "/": `${prefix}/brews/*`, comment: "Brew QR codes" },
    { "/": `${prefix}/account/brews/*`, comment: "Own brews" },
    { "/": `${prefix}/recipes/*/brews/*`, comment: "Public brews" },
    { "/": `${prefix}/recipes/*`, comment: "Recipes" },
    {
      "/": `${prefix}/recipe-draft`,
      comment: "Recipe drafts from chat and MCP"
    }
  ]);
}

const jsonHeaders = {
  "Content-Type": "application/json",
  "Cache-Control": "public, max-age=3600",
  "X-Content-Type-Options": "nosniff"
};

/** /.well-known/apple-app-site-association: Universal Links for the iOS app. */
export function appleAppSiteAssociation() {
  return Response.json(
    {
      applinks: {
        details: [
          {
            appIDs: [`${APPLE_TEAM_ID}.${APP_ID}`],
            components: appLinkComponents()
          }
        ]
      }
    },
    { headers: jsonHeaders }
  );
}

const SHA256_FINGERPRINT = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/**
 * The SHA-256 fingerprints of the Android signing certificates, from
 * ANDROID_APP_LINK_CERT_FINGERPRINTS (comma or space separated). Each
 * deployment lists the keys of the builds that use it: Preview the EAS
 * upload key of preview builds, Production every Play App Signing key.
 * Malformed entries are dropped.
 */
export function androidCertFingerprints(
  value = process.env.ANDROID_APP_LINK_CERT_FINGERPRINTS
) {
  return [
    ...new Set(
      (value ?? "")
        .split(/[\s,]+/)
        .map((entry) => entry.trim().toUpperCase())
        .filter((entry) => SHA256_FINGERPRINT.test(entry))
    )
  ];
}

/**
 * /.well-known/assetlinks.json: verified App Links for the Android app. With
 * no fingerprint configured the file is 404, so Android opens links in the
 * browser.
 */
export function androidAssetLinks(
  value = process.env.ANDROID_APP_LINK_CERT_FINGERPRINTS
) {
  const fingerprints = androidCertFingerprints(value);
  if (fingerprints.length === 0) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" }
    });
  }
  return Response.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: APP_ID,
          sha256_cert_fingerprints: fingerprints
        }
      }
    ],
    { headers: jsonHeaders }
  );
}
