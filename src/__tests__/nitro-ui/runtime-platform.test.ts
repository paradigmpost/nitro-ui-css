import {
  fontScale,
  getPixelSizeForLayoutSize,
  hairlineWidth,
  pixelRatio,
  platformColor,
  roundToNearestPixel,
} from "../../native/styles/functions/platform-functions";

type SchemeListener = (scheme: "light" | "dark") => void;

const mockState = {
  schemeThrows: false,
  currentScheme: "light" as "light" | "dark",
  platformOS: "ios" as "ios" | "android",
  listeners: new Set<SchemeListener>(),
};

jest.mock("nitro-ui-core", () => ({
  Platform: {
    get OS() {
      return mockState.platformOS;
    },
  },
}));

jest.mock("nitro-ui-renderer", () => ({
  Appearance: {
    getColorScheme: () => {
      if (mockState.schemeThrows) {
        throw new Error("No window yet");
      }
      return mockState.currentScheme;
    },
    addOnColorSchemeChangedListener: (listener: SchemeListener) => {
      mockState.listeners.add(listener);
      return {
        remove: () => {
          mockState.listeners.delete(listener);
        },
      };
    },
  },
}));

beforeEach(() => {
  mockState.schemeThrows = false;
  mockState.currentScheme = "light";
  mockState.platformOS = "ios";
  mockState.listeners.clear();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("NitroUI reactivity handles iOS pre-window Appearance throw, syncColorScheme, setWindowSize, and reactive default color", () => {
  mockState.schemeThrows = true;
  const prevReactivity = globalThis.__react_native_css_reactivity;
  const prevRoots = globalThis.__react_native_css_root_variable_registries;
  globalThis.__react_native_css_reactivity = undefined;
  globalThis.__react_native_css_root_variable_registries = undefined;

  try {
    let reactivity!: typeof import("../../native/reactivity");
    let mediaQuery!: typeof import("../../native/conditions/media-query");
    let root!: typeof import("../../native-internal/root");

    jest.isolateModules(() => {
      reactivity =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("../../native/reactivity") as typeof import("../../native/reactivity");
      mediaQuery =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("../../native/conditions/media-query") as typeof import("../../native/conditions/media-query");
      root =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("../../native-internal/root") as typeof import("../../native-internal/root");
    });

    const read = <T>(obs: { get(): T }) => obs.get();

    // Reduced motion is synchronously "no-preference"
    expect(reactivity.reducedMotion.get()).toBe("no-preference");

    // Window starts at 0x0 and updates via setWindowSize
    expect(reactivity.vw.get()).toBe(0);
    expect(mediaQuery.testMediaQuery([["=", "min-width", 768]], read)).toBe(
      false,
    );

    reactivity.setWindowSize(800, 600);
    expect(reactivity.vw.get()).toBe(800);
    expect(reactivity.vh.get()).toBe(600);
    expect(mediaQuery.testMediaQuery([["=", "min-width", 768]], read)).toBe(
      true,
    );

    // Pre-window iOS throw falls back to null; default currentcolor falls back to #000000
    expect(reactivity.colorScheme.get()).toBeNull();
    expect(root.rootVariables("__rn-css-color").get()).toBe("#000000");

    // Once window exists in dark mode, syncColorScheme updates dark: and currentcolor
    mockState.schemeThrows = false;
    mockState.currentScheme = "dark";
    reactivity.syncColorScheme();
    expect(
      mediaQuery.testMediaQuery([["=", "prefers-color-scheme", "dark"]], read),
    ).toBe(true);
    expect(root.rootVariables("__rn-css-color").get()).toBe("#ffffff");

    // Native scheme toggle updates currentcolor reactively
    for (const listener of mockState.listeners) listener("light");
    expect(root.rootVariables("__rn-css-color").get()).toBe("#000000");

    // Platform.OS and LTR media queries
    mockState.platformOS = "android";
    expect(
      mediaQuery.testMediaQuery([["=", "platform", "android"]], read),
    ).toBe(true);
    expect(mediaQuery.testMediaQuery([["=", "dir", "ltr"]], read)).toBe(true);
    expect(mediaQuery.testMediaQuery([["=", "dir", "rtl"]], read)).toBe(false);
  } finally {
    globalThis.__react_native_css_reactivity = prevReactivity;
    globalThis.__react_native_css_root_variable_registries = prevRoots;
  }
});

test("NitroUI platform style functions return scale-1 values and warn on platformColor", () => {
  const resolveValue = (v: unknown) => v;
  const dummy = [{}, "fn", 12.6] as unknown as Parameters<typeof pixelRatio>[1];
  const get = <T>(obs: { get(): T }) => obs.get();

  expect(hairlineWidth(resolveValue, dummy, get, {})).toBe(1);
  expect(pixelRatio(resolveValue, dummy, get, {})).toBe(1);
  expect(fontScale(resolveValue, dummy, get, {})).toBe(1);
  expect(getPixelSizeForLayoutSize(resolveValue, dummy, get, {})).toBe(13);
  expect(roundToNearestPixel(resolveValue, dummy, get, {})).toBe(13);

  const color: unknown = platformColor(resolveValue, dummy, get, {});
  expect(color).toBeUndefined();
  expect(console.warn).toHaveBeenCalledWith(
    expect.stringContaining("platformColor()"),
  );
});
