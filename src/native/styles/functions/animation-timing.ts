import { commaListItems } from "nitro-ui-css/utilities";

import type { StyleFunctionResolver } from "../resolve";

// NITRO-UI: cubic-bezier() and steps() built Reanimated easings. On NitroUI they stay data, which
// nitro-ui/runtime/transitions.tsx maps to the nearest of NitroUI's animation curves.
const advancedTimingFunctions: Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  () => (...args: any[]) => unknown
> = {
  cubicBezier:
    () =>
    (...cubicBezier: unknown[]) => ({ cubicBezier }),
  steps:
    () =>
    (...steps: unknown[]) => ({ steps }),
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
