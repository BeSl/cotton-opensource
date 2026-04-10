import brandLight from "../../../SVG/image.png";
import brandDark from "../../../SVG/image_black.png";
import type { AppTheme } from "../types/models";

export function getBrandAsset(theme: AppTheme) {
  return theme === "paper" ? brandLight : brandDark;
}
