import assert from "node:assert/strict";
import test from "node:test";

import { withSentryUploads } from "../app.config";
import { crashReportingOptions } from "../src/crash-reporting/options";
import {
  redactText,
  redactUrl,
  scrubBreadcrumb,
  scrubEvent
} from "../src/crash-reporting/scrub";

const embedded = {
  channel: null,
  updateId: null,
  runtimeVersion: null,
  isEmbeddedLaunch: true
};
const previewUpdate = {
  channel: "preview",
  updateId: "01a29585-a27d-7aa5-b691-d7364348076c",
  runtimeVersion: "81bd72ab",
  isEmbeddedLaunch: false
};

test("crash reporting is off without a DSN and in development unless opted in", () => {
  const base = {
    isDevelopment: false,
    developmentOptIn: undefined,
    update: embedded
  };
  assert.equal(crashReportingOptions({ ...base, dsn: undefined }), null);
  assert.equal(crashReportingOptions({ ...base, dsn: "  " }), null);
  assert.equal(
    crashReportingOptions({
      ...base,
      dsn: "https://key@o1.ingest.sentry.io/2",
      isDevelopment: true
    }),
    null
  );
  const optedIn = crashReportingOptions({
    ...base,
    dsn: "https://key@o1.ingest.sentry.io/2",
    isDevelopment: true,
    developmentOptIn: "1"
  });
  assert.equal(optedIn?.environment, "development");
});

test("reports carry the channel, update and runtime version but no personal data", () => {
  const options = crashReportingOptions({
    dsn: " https://key@o1.ingest.sentry.io/2 ",
    isDevelopment: false,
    developmentOptIn: undefined,
    update: previewUpdate
  });
  assert.ok(options);
  assert.equal(options.dsn, "https://key@o1.ingest.sentry.io/2");
  assert.equal(options.environment, "preview");
  assert.deepEqual(options.initialScope.tags, {
    update_id: previewUpdate.updateId,
    update_channel: "preview",
    runtime_version: "81bd72ab"
  });
  assert.equal(options.sendDefaultPii, false);
  assert.equal(options.attachScreenshot, false);
  assert.equal(options.attachViewHierarchy, false);
  assert.equal(options.tracesSampleRate, 0);
  // Native HTTP breadcrumbs would skip the scrubber.
  assert.equal(options.enableNetworkBreadcrumbs, false);
});

test("the embedded code is tagged as such", () => {
  const options = crashReportingOptions({
    dsn: "https://key@o1.ingest.sentry.io/2",
    isDevelopment: false,
    developmentOptIn: undefined,
    update: { ...embedded, channel: "production", runtimeVersion: "abc" }
  });
  assert.equal(options?.initialScope.tags.update_id, "embedded");
  assert.equal(options?.environment, "production");
});

test("free text loses emails, tokens and query strings", () => {
  assert.equal(
    redactText("Sign-in failed for brewer@example.com with Bearer abc.DEF-123"),
    "Sign-in failed for [email] with Bearer [token]"
  );
  assert.equal(
    redactText("token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig expired"),
    "token [token] expired"
  );
  assert.equal(
    redactText(
      "GET https://meadtools.com/api/brews?search=Key%20Lime&token=x failed"
    ),
    "GET https://meadtools.com/api/brews failed"
  );
});

test("URLs keep their path only", () => {
  assert.equal(
    redactUrl("https://user:pass@meadtools.com/api/recipes/12?draft=1#notes"),
    "https://meadtools.com/api/recipes/12"
  );
});

test("console and touch breadcrumbs are dropped", () => {
  assert.equal(
    scrubBreadcrumb({ category: "console", message: "recipe Key Lime Pie" }),
    null
  );
  assert.equal(
    scrubBreadcrumb({
      category: "touch",
      message: "Touch event within element: Key Lime Pie"
    }),
    null
  );
});

test("HTTP breadcrumbs keep method, status and path only", () => {
  assert.deepEqual(
    scrubBreadcrumb({
      category: "fetch",
      data: {
        method: "POST",
        status_code: 401,
        url: "https://meadtools.com/api/auth/refresh?email=brewer@example.com",
        request_body_size: 120,
        response_body: "secret"
      }
    }),
    {
      category: "fetch",
      data: {
        method: "POST",
        status_code: 401,
        url: "https://meadtools.com/api/auth/refresh"
      }
    }
  );
});

test("events lose the user, request, device name and personal text", () => {
  const event = scrubEvent({
    message: "Failed for brewer@example.com",
    user: { email: "brewer@example.com" },
    request: { url: "https://meadtools.com" },
    server_name: "Alex's iPhone",
    exception: { values: [{ value: "401 for Bearer abc123" }, {}] },
    breadcrumbs: [
      { category: "console", message: "log" },
      { category: "navigation", data: { to: "/brews/1?note=hello" } }
    ],
    contexts: { device: { name: "Alex's iPhone", model: "iPhone18,1" } }
  });
  assert.equal(event.message, "Failed for [email]");
  assert.equal("user" in event, false);
  assert.equal("request" in event, false);
  assert.equal("server_name" in event, false);
  assert.deepEqual(event.exception?.values, [
    { value: "401 for Bearer [token]" },
    {}
  ]);
  assert.deepEqual(event.breadcrumbs, [
    { category: "navigation", data: { to: "/brews/1" } }
  ]);
  assert.deepEqual(event.contexts?.device, { model: "iPhone18,1" });
});

test("Sentry's build-time uploads are added only when Sentry is set up", () => {
  const plugins = ["expo-router"];
  assert.deepEqual(withSentryUploads(plugins, {}), plugins);
  assert.deepEqual(
    withSentryUploads(plugins, { SENTRY_ORG: "meadtools" }),
    plugins
  );
  assert.deepEqual(
    withSentryUploads(plugins, {
      SENTRY_ORG: "meadtools",
      SENTRY_PROJECT: "mobile"
    }),
    [
      "expo-router",
      [
        "@sentry/react-native/expo",
        {
          url: "https://sentry.io/",
          organization: "meadtools",
          project: "mobile"
        }
      ]
    ]
  );
});
