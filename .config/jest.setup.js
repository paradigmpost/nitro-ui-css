import { setUpTests } from "react-native-reanimated";

/* global jest */

// Worklets 0.10 requires its native implementation to be mocked in Jest.
jest.mock("react-native-worklets", () =>
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- Jest returns the untyped Worklets mock module.
  jest.requireActual("react-native-worklets/src/mock"),
);

// NITRO-UI: Mock NitroUI native hybrids in Jest so the NitroUI-backed runtime can load.
jest.mock("nitro-ui-core", () => ({
  Platform: {
    OS: "ios",
    /** @param {{ ios?: unknown }} values */
    select: (values) => values.ios,
  },
}));

jest.mock("nitro-ui-renderer", () => {
  let scheme = "light";
  /** @type {Set<(scheme: string) => void>} */
  const listeners = new Set();
  return {
    AnimationCurve: { Linear: 0, EaseIn: 1, EaseOut: 2, EaseInOut: 3 },
    // Applies the style props the tests read (opacity, background) to a fake view
    viewPropsSetters: {
      /** @param {Record<string, unknown>} view @param {Record<string, unknown>} style */
      style: (view, style) => {
        view.opacity = style.opacity ?? 1;
        view.background = style.background;
      },
    },
    Appearance: {
      getColorScheme: () => scheme,
      setColorScheme: (next) => {
        scheme = next === "dark" ? "dark" : "light";
        for (const listener of [...listeners]) listener(scheme);
      },
      /** @param {(scheme: string) => void} listener */
      addOnColorSchemeChangedListener: (listener) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
    },
  };
});

setUpTests();
