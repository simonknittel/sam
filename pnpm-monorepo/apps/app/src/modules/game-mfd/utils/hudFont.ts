import { Saira } from "next/font/google";

/** The widths (`wdth`) give narrow labels and wide numbers */
const saira = Saira({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-hud",
});

export const HUD_FONT_CLASS_NAME = saira.variable;
