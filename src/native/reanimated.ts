import type { ComponentType } from "react";

import { warnOnce } from "../nitro-ui/runtime/dev";
import { weakFamily } from "./reactivity";

// NITRO-UI: Reanimated doesn't run on NitroUI, so animations and transitions aren't played: the
// component renders as it is and styles land at their final values. The splitter drops the
// animation and transition style keys (nitro-ui/runtime/style.ts). See animations_pre_plan.md in
// nativewindui-nitro-css for the options to animate on NitroUI.
export const animatedComponentFamily = weakFamily(
  (component: ComponentType) => {
    warnOnce(
      "animations",
      "CSS animations and transitions are not supported on NitroUI yet; styles use their final values.",
    );
    return component;
  },
);
