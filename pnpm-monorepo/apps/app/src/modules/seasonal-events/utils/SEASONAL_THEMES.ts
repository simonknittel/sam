import "server-only";

import { SeasonalEventKey } from "@sam-monorepo/domain";
import { ChristmasHeroOrnament } from "../components/christmas/HeroOrnament";
import { ChristmasProfileTileDecoration } from "../components/christmas/ProfileTileDecoration";
import { ChristmasTopBarDecoration } from "../components/christmas/TopBarDecoration";
import { ChristmasViewportDecoration } from "../components/christmas/ViewportDecoration";
import { HalloweenHeroOrnament } from "../components/halloween/HeroOrnament";
import { HalloweenProfileTileDecoration } from "../components/halloween/ProfileTileDecoration";
import { HalloweenTopBarDecoration } from "../components/halloween/TopBarDecoration";
import { HalloweenViewportDecoration } from "../components/halloween/ViewportDecoration";
import { NewYearBannerDecoration } from "../components/new-year/BannerDecoration";
import { NewYearHeroOrnament } from "../components/new-year/HeroOrnament";
import { NewYearProfileTileDecoration } from "../components/new-year/ProfileTileDecoration";
import { NewYearTopBarDecoration } from "../components/new-year/TopBarDecoration";
import { NewYearViewportDecoration } from "../components/new-year/ViewportDecoration";
import { CHRISTMAS_WORDINGS } from "../wordings/christmas";
import { HALLOWEEN_WORDINGS } from "../wordings/halloween";
import { NEW_YEAR_WORDINGS, NEW_YEARS_EVE_WORDINGS } from "../wordings/newYear";
import { CHRISTMAS_FONT, HALLOWEEN_FONT, NEW_YEAR_FONT } from "./fonts";
import type { SeasonalTheme } from "./types";

/**
 * A further event needs one entry here with its own assets and one entry in the
 * calendar of the domain package.
 *
 * Server-only: the entries hold server components and the fonts of
 * `next/font/google`, and none of them belongs into the payload of a page.
 */
export const SEASONAL_THEMES: Record<SeasonalEventKey, SeasonalTheme> = {
  [SeasonalEventKey.Halloween]: {
    title: "Halloween",
    isEnabled: true,
    font: HALLOWEEN_FONT,
    wordings: HALLOWEEN_WORDINGS,
    bannerSurfaceClassName: "background-halloween",
    hasConfetti: false,
    TopBarDecoration: HalloweenTopBarDecoration,
    ViewportDecoration: HalloweenViewportDecoration,
    ProfileTileDecoration: HalloweenProfileTileDecoration,
    HeroOrnament: HalloweenHeroOrnament,
  },
  [SeasonalEventKey.Christmas]: {
    title: "Weihnachten",
    isEnabled: false,
    font: CHRISTMAS_FONT,
    wordings: CHRISTMAS_WORDINGS,
    bannerSurfaceClassName: "background-christmas",
    hasConfetti: false,
    TopBarDecoration: ChristmasTopBarDecoration,
    ViewportDecoration: ChristmasViewportDecoration,
    ProfileTileDecoration: ChristmasProfileTileDecoration,
    HeroOrnament: ChristmasHeroOrnament,
  },
  [SeasonalEventKey.NewYear]: {
    title: "Neujahr",
    isEnabled: false,
    font: NEW_YEAR_FONT,
    wordings: NEW_YEAR_WORDINGS,
    eve: { title: "Silvester", wordings: NEW_YEARS_EVE_WORDINGS },
    bannerSurfaceClassName: "background-new-year",
    hasConfetti: true,
    BannerDecoration: NewYearBannerDecoration,
    TopBarDecoration: NewYearTopBarDecoration,
    ViewportDecoration: NewYearViewportDecoration,
    ProfileTileDecoration: NewYearProfileTileDecoration,
    HeroOrnament: NewYearHeroOrnament,
  },
};
