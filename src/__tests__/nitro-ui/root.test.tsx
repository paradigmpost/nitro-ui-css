import { act, render } from "@testing-library/react-native";
import { registerCSS } from "nitro-ui-css/jest";
import { styled, useNitroUICSSRoot } from "nitro-ui-css/nitro-ui/runtime";

import { vw } from "../../native/reactivity";

type SizeListener = (size: { width: number; height: number }) => void;

const mockRoot = {
  frame: { width: 390, height: 844 },
  scheme: "light" as "light" | "dark",
  sizeListeners: new Set<SizeListener>(),
};

jest.mock("nitro-ui-renderer", () => ({
  Appearance: {
    getColorScheme: () => mockRoot.scheme,
    addOnColorSchemeChangedListener: () => ({ remove: () => undefined }),
  },
  useRootContext: () => ({
    view: { getFrame: () => mockRoot.frame },
    addOnSizeChangedListener: (listener: SizeListener) => {
      mockRoot.sizeListeners.add(listener);
      return { remove: () => mockRoot.sizeListeners.delete(listener) };
    },
  }),
}));

let received: Record<string, unknown> = {};
function Probe(props: Record<string, unknown>) {
  received = props;
  return null;
}
const View = styled(Probe);

function Root({ children }: { children: React.ReactNode }) {
  useNitroUICSSRoot();
  return children;
}

test("a style reading the window before the root hook warns once", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  // Jest's setup seeds the store directly, as nothing but the hook does in an app
  vw.get();
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining("Call useNitroUICSSRoot()"),
  );
  warn.mockRestore();
});

test("the root hook feeds the window size before its children render, and on resize", () => {
  registerCSS(`
    .box { width: 10vw; }
    @media (min-width: 600px) { .box { opacity: 0.5; } }
  `);

  render(
    <Root>
      <View className="box" />
    </Root>,
  );

  // The first render already sees the root's frame
  expect(received.layout).toStrictEqual({ width: 39 });
  expect(received.style).toBeUndefined();
  expect(mockRoot.sizeListeners.size).toBe(1);

  // Rotation
  act(() => {
    for (const listener of mockRoot.sizeListeners) {
      listener({ width: 844, height: 390 });
    }
  });
  expect(received.layout).toStrictEqual({ width: 84.4 });
  expect(received.style).toStrictEqual({ opacity: 0.5 });
});

test("a root resize re-reads the frames of views with onLayout", async () => {
  const onLayout = jest.fn();
  let width = 390;
  function Sized(props: Record<string, unknown>) {
    (props.ref as ((v: unknown) => void) | undefined)?.({
      getFrame: () => ({ x: 0, y: 0, width, height: 100 }),
    });
    return null;
  }
  const SizedView = styled(Sized);
  render(
    <Root>
      <SizedView onLayout={onLayout} />
    </Root>,
  );
  expect(onLayout).toHaveBeenCalledTimes(1);

  // NitroUI moves the view on resize without a React commit
  width = 844;
  await act(() => {
    for (const listener of mockRoot.sizeListeners) {
      listener({ width: 844, height: 390 });
    }
    return Promise.resolve();
  });
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(onLayout.mock.calls[1][0].nativeEvent.layout.width).toBe(844);
});
