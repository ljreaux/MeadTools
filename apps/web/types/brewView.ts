import type { PublicBrewDetailResponse } from "@meadtools/api-contract/contracts";
import type {
  BrewViewCapabilities as SharedBrewViewCapabilities,
  BrewViewEntry as SharedBrewViewEntry,
  BrewViewListItem as SharedBrewViewListItem,
  BrewViewLog as SharedBrewViewLog,
  BrewViewOwner as SharedBrewViewOwner
} from "@meadtools/brew-domain/projection";
export { READ_ONLY_BREW_CAPABILITIES } from "@meadtools/brew-domain/projection";

export type BrewViewCapabilities = SharedBrewViewCapabilities;
export type BrewViewEntry = SharedBrewViewEntry<Record<string, unknown>>;
export type BrewViewListItem = SharedBrewViewListItem;
export type BrewViewLog = SharedBrewViewLog;
export type BrewViewOwner = SharedBrewViewOwner;
/** A shared brew, in the shape public and admin replies send it. */
export type BrewViewDetail = PublicBrewDetailResponse;
