import { svgToStaticImageData } from "@/modules/common/utils/svgToStaticImageData";
import candleFlames from "../../assets/halloween/candle-flames.svg";
import candles from "../../assets/halloween/candles.svg";
import waxDrips from "../../assets/halloween/wax-drips.svg";
import { SeasonalImage } from "../SeasonalImage";

/**
 * The three drawings share one box: it starts 56 pixels above the edge of the
 * tile and goes 48 pixels down into the tile, thus the edge lies at y 56 in
 * each drawing. The long drip runs down in the padding of the tile, and the
 * other drips end above the name.
 */
export const HalloweenProfileTileDecoration = () => (
  <div className="absolute -top-14 right-0 h-26 w-16">
    <SeasonalImage
      src={svgToStaticImageData(candles)}
      className="absolute inset-0 size-full"
    />

    <SeasonalImage
      src={svgToStaticImageData(waxDrips)}
      className="absolute inset-0 size-full"
    />

    <div className="absolute inset-0 animate-seasonal-flicker [animation-delay:-1.1s]">
      <SeasonalImage
        src={svgToStaticImageData(candleFlames)}
        className="size-full"
      />
    </div>
  </div>
);
