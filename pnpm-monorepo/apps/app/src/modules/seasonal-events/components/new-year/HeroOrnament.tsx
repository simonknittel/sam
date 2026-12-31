import { svgToStaticImageData } from "@/modules/common/utils/svgToStaticImageData";
import champagne from "../../assets/new-year/champagne.svg";
import type { SeasonalDecorationProps } from "../../utils/types";
import { SeasonalImage } from "../SeasonalImage";

export const NewYearHeroOrnament = ({ className }: SeasonalDecorationProps) => (
  <SeasonalImage src={svgToStaticImageData(champagne)} className={className} />
);
