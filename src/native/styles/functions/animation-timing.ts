import { commaListItems } from "nitro-ui-css/utilities";

import type { StyleFunctionResolver } from "../resolve";

// NITRO-UI: cubic-bezier() and steps() built Reanimated easings. Without Reanimated on NitroUI
// there is nothing to build, and animations aren't played (native/reanimated.ts).
const advancedTimingFunctions: Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  () => (...args: any[]) => unknown
> = {
  cubicBezier: () => () => undefined,
  steps: () => () => undefined,
};

const timingFunctionResolver: StyleFunctionResolver = (resolveValue, value) => {
  const name = value[1];
  const resolver = advancedTimingFunctions[name];

  if (!resolver) {
    return;
  }

  const args = commaListItems(resolveValue(value[2]));

  if (!Array.isArray(args)) {
    return;
  }

  const fn = resolver();

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const result = fn(...args);

  return result;
};

export const cubicBezier = timingFunctionResolver;
export const steps = timingFunctionResolver;
