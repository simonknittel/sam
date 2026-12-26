import {
  GreetingBanner,
  GreetingBannerMarker,
} from "@/modules/dashboard/components/GreetingBanner";
import { pickRandomWording } from "@/modules/dashboard/utils/greetingWordings";
import { getInGameYear } from "@sam-monorepo/domain";
import { getSeasonalThemeResolution } from "../queries/getSeasonalThemeResolution";

export const SeasonalGreetingBanner = async () => {
  const resolution = await getSeasonalThemeResolution();

  if (!resolution?.isGreetingDay) return null;

  const { theme, localDate } = resolution;

  const wording = pickRandomWording(theme.wordings, {
    inGameYear: getInGameYear(localDate.year),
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
