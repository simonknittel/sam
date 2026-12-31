import {
  GreetingBanner,
  GreetingBannerMarker,
} from "@/modules/dashboard/components/GreetingBanner";
import { pickRandomWording } from "@/modules/dashboard/utils/greetingWordings";
import { addDaysToLocalDate, getInGameYear } from "@sam-monorepo/domain";
import { getSeasonalThemeResolution } from "../queries/getSeasonalThemeResolution";
import { getSeasonalDayTexts } from "../utils/getSeasonalDayTexts";

export const SeasonalGreetingBanner = async () => {
  const resolution = await getSeasonalThemeResolution();

  if (!resolution?.isGreetingDay) return null;

  const { event, theme, localDate } = resolution;

  const { wordings } = getSeasonalDayTexts(event, localDate);
  const wording = pickRandomWording(wordings, {
    // The next day, because the banner of December 31 names the new year
    inGameYear: getInGameYear(addDaysToLocalDate(localDate, 1).year),
  });
  if (!wording) return null;

  const { BannerDecoration, HeroOrnament } = theme;

  return (
    <GreetingBanner
      marker={GreetingBannerMarker.Seasonal}
      surfaceClassName={theme.bannerSurfaceClassName}
      hasConfetti={theme.hasConfetti}
      surfaceDecoration={BannerDecoration && <BannerDecoration />}
      ornament={<HeroOrnament className="size-full" />}
      title={wording.title}
      body={wording.body}
    />
  );
};
