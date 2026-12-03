// NITRO-UI: NitroUI has no PlatformColor and does not yet expose displayScale or fontScale
// (margelo.md #16, #22). Warn once in dev and fall back to scale 1.
import { warnOnce } from "../../../nitro-ui/runtime/dev";
import type { StyleFunctionResolver } from "../resolve";

function displayScale(): number {
  warnOnce(
    "PixelRatio",
    "PixelRatio is 1: NitroUI does not expose the display scale to app code.",
  );
  return 1;
}

export const platformColor: StyleFunctionResolver = () => {
  warnOnce(
    "PlatformColor",
    "platformColor() is not supported on NitroUI and is ignored.",
  );
  return;
};

export const hairlineWidth: StyleFunctionResolver = () => {
  return 1 / displayScale();
};

export const pixelRatio: StyleFunctionResolver = () => {
  return displayScale();
};

export const fontScale: StyleFunctionResolver = () => {
  return 1;
};

export const getPixelSizeForLayoutSize: StyleFunctionResolver = (
  resolveValue,
  value,
) => {
  const size: unknown = resolveValue(value[2]);
  if (typeof size === "number") {
    return Math.round(size * displayScale());
  }

  return;
};

export const roundToNearestPixel: StyleFunctionResolver = (
  resolveValue,
  value,
) => {
  const size: unknown = resolveValue(value[2]);
  if (typeof size === "number") {
    const scale = displayScale();
    return Math.round(size * scale) / scale;
  }

  return;
};
