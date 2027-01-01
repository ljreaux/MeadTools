import {
  createMeadToolsApiClient,
  type MeadToolsApiClientOptions,
  type FetchTransport
} from "@meadtools/api-client";
import { fetch as expoFetch } from "expo/fetch";

import { apiBaseUrl } from "@/config/api";

import { ConnectionError } from "./errors";
import { requestTimeoutMs, withTimeout } from "./request-timeout";

const nativeFetch: FetchTransport = async (url, init) => {
  try {
    // A chat answer streams for as long as it takes; the brewer can stop it.
    if (init.signal) {
      const response = await expoFetch(url, init);
      return {
        ok: response.ok,
        status: response.status,
        json: () => response.json(),
        body: response.body
      };
    }
    // Reading the answer counts too: a connection can stall halfway through.
    return await withTimeout(async (signal) => {
      const response = await expoFetch(url, { ...init, signal });
      const text = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        json: async () => JSON.parse(text) as unknown
      };
    }, requestTimeoutMs(init.body));
  } catch (error) {
    throw new ConnectionError(error);
  }
};

export function createMobileApiClient(
  getAccessToken?: MeadToolsApiClientOptions["getAccessToken"]
) {
  return createMeadToolsApiClient({
    baseUrl: apiBaseUrl,
    fetch: nativeFetch,
    getAccessToken
  });
}
