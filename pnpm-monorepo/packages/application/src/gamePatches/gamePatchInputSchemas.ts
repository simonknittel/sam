import {
  GAME_PATCH_NAME_MAXIMUM_LENGTH,
  GAME_PATCH_VERSION_MAXIMUM_LENGTH,
  GAME_PATCH_VERSION_PATTERN,
} from "@sam-monorepo/domain";
import * as z from "zod";

export const gamePatchVersionSchema = z
  .string()
  .trim()
  .max(GAME_PATCH_VERSION_MAXIMUM_LENGTH)
  .regex(GAME_PATCH_VERSION_PATTERN)
  .describe(
    "The version without the prefix Alpha, for example 4.10.3. Each patch has a different version.",
  );

export const gamePatchNameSchema = z
  .string()
  .trim()
  .max(GAME_PATCH_NAME_MAXIMUM_LENGTH);
