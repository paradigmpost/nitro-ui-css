/**
 * Connects nitro-ui-css's window size and color scheme to the NitroUI root. Call it once, in the
 * component `registerApp` renders.
 *
 * On React Native, react-native-css reads `Dimensions` and `Appearance` at module load. On NitroUI
 * no window exists until the root renders, so the runtime's window store starts at 0×0 (`vw`, `vh`
 * and width/height media queries see 0), and iOS can't report its color scheme before a window
 * exists. This hook fills both from the root view controller: once during its first render, so
 * styles in the same pass see the real size, and again on every resize (rotation, split view).
 *
 * After a resize it also re-reads the frames of views with `onLayout` (container queries), which
 * NitroUI moves without a React commit.
 *
 * It is one call per app, not per component: every className component shares the store.
 */
import { useLayoutEffect, useState } from "react";

import { scheduleLayoutCheck } from "@nitro-ui-native-components/pressable";
import { useRootContext } from "nitro-ui-renderer";

import { setWindowSize, syncColorScheme } from "../../native/reactivity";

export function useNitroUICSSRoot(): void {
  const viewController = useRootContext();
  // During the first render, before any child has rendered or subscribed to the store
  useState(() => {
    const frame = viewController.view.getFrame();
    setWindowSize(frame.width, frame.height);
    syncColorScheme();
    return null;
  });
  useLayoutEffect(() => {
    const subscription = viewController.addOnSizeChangedListener((size) => {
      setWindowSize(size.width, size.height);
      // NitroUI re-solves the resized root in a microtask queued before this one
      scheduleLayoutCheck();
    });
    return () => {
      subscription.remove();
    };
  }, [viewController]);
}
