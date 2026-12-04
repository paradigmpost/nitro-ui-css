import type { ComponentType } from "react";

import { createTransitionComponent } from "../nitro-ui/runtime/transitions";
import { weakFamily } from "./reactivity";

// NITRO-UI: Reanimated doesn't run on NitroUI. An animated component's transitions play natively
// with NitroUI's view.animate() instead (nitro-ui/runtime/transitions.tsx); keyframe animations
// aren't played yet, and their styles use their final values.
export const animatedComponentFamily = weakFamily(
  (component: ComponentType) =>
    createTransitionComponent(
      component as ComponentType<Record<string, unknown>>,
    ) as ComponentType,
);
