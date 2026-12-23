import { useCallback, useSyncExternalStore } from "react";
import { UMRAH_SEASON_KEY, subscribeSession } from "@/lib/session";
import { isSeason, proposedSeason } from "./season";

/** The season shown on the Umrah page; "" for all of them. */
export type SeasonChoice = number | "";

/** How "every season" is written in the address and in the browser. */
const ALL_SEASONS = "all";

export const seasonParam = (season: SeasonChoice) => (season === "" ? ALL_SEASONS : String(season));

/** A season as written in the address; null when it is missing or is not one. */
function read(text: string | null): SeasonChoice | null {
  if (text === ALL_SEASONS) return "";
  return text && isSeason(Number(text)) ? Number(text) : null;
}

const getRemembered = () => localStorage.getItem(UMRAH_SEASON_KEY);

/**
 * The season to show: the address's (a shared link shows the same list), else
 * the last one chosen on this browser, else the current one. `remember` keeps
 * a choice for the next visit; the current season is not stored, so the page
 * moves to the next one by itself when it opens.
 */
export function useSeason(inUrl: string | null) {
  const remembered = useSyncExternalStore(subscribeSession, getRemembered, () => null);
  const current = proposedSeason(null);
  const remember = useCallback(
    (season: SeasonChoice) => {
      if (season === current) localStorage.removeItem(UMRAH_SEASON_KEY);
      else localStorage.setItem(UMRAH_SEASON_KEY, seasonParam(season));
    },
    [current],
  );
  return { season: read(inUrl) ?? read(remembered) ?? current, current, remember };
}
