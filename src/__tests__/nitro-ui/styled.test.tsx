import { act, render } from "@testing-library/react-native";
import { registerCSS } from "nitro-ui-css/jest";
import { styled } from "nitro-ui-css/nitro-ui/runtime";

// Stands in for a NitroUI component, which can't render under Jest: records the props it gets.
let received: Record<string, unknown> = {};
function Probe(props: Record<string, unknown>) {
  received = props;
  return null;
}

const View = styled(Probe);
const Text = styled(Probe, undefined, { kind: "text" });
const Image = styled(Probe, undefined, { kind: "image" });

beforeEach(() => {
  received = {};
});

test("className becomes NitroUI's layout and style", () => {
  registerCSS(`.box { padding: 8px; background-color: red; opacity: 0.5; }`);
  render(<View className="box" />);

  expect(received.layout).toStrictEqual({ padding: 8 });
  expect(received.style).toStrictEqual({ background: "#f00", opacity: 0.5 });
  expect(received).not.toHaveProperty("className");
  expect(received).not.toHaveProperty("nitroCssStyle");
});

test("layout and style given directly win, and keep NitroUI's meaning", () => {
  registerCSS(`.box { padding: 8px; margin: 2px; opacity: 0.5; }`);
  render(
    <View className="box" layout={{ padding: 4 }} style={{ opacity: 1 }} />,
  );

  expect(received.layout).toStrictEqual({ padding: 4, margin: 2 });
  expect(received.style).toStrictEqual({ opacity: 1 });
});

test("a pressable's layout function is merged per state", () => {
  registerCSS(`.box { padding: 8px; }`);
  render(
    <View
      className="box"
      layout={({ pressed }: { pressed: boolean }) => ({
        margin: pressed ? 2 : 0,
      })}
    />,
  );

  const layout = received.layout as (state: { pressed: boolean }) => unknown;
  expect(layout({ pressed: true })).toStrictEqual({ padding: 8, margin: 2 });
});

test("text components get the text attributes as props", () => {
  registerCSS(`.t { color: red; font-size: 14px; font-weight: 600; }`);
  render(<Text className="t" fontSize={20} />);

  expect(received.color).toBe("#f00");
  expect(received.fontSize).toBe(20);
  expect(received.fontWeight).toBe("semibold");
});

test("views don't get text attributes", () => {
  registerCSS(`.t { color: red; }`);
  render(<View className="t" />);

  expect(received).not.toHaveProperty("color");
});

test("object-fit becomes an image's resizeMode", () => {
  registerCSS(`.fit { object-fit: fill; }`);
  render(<Image className="fit" />);

  expect(received.resizeMode).toBe("stretch");
  expect(received).not.toHaveProperty("contentFit");
});

test("display: none hides the view", () => {
  registerCSS(`.gone { display: none; }`);
  render(<View className="gone" />);

  expect(received.hidden).toBe(true);
});

// Stands in for the Pressable a View becomes: records its props, and lets a test press it.
let pressed: Record<string, unknown> = {};
function PressProbe(props: Record<string, unknown>) {
  pressed = props;
  return null;
}
const PressableView = styled(Probe, undefined, { pressable: PressProbe });

test("a view renders its pressable once it has press handlers", () => {
  pressed = {};
  render(<PressableView onPress={() => undefined} />);

  expect(pressed.onPress).toBeInstanceOf(Function);
  expect(received).toStrictEqual({});
});

test("active: makes a view pressable, and applies while pressed", () => {
  registerCSS(`.box { opacity: 1; } .box:active { opacity: 0.5; }`);
  pressed = {};
  const view = render(<PressableView className="box" />);

  expect(pressed.style).toStrictEqual({ opacity: 1 });
  act(() => {
    (pressed.onPressIn as (event: unknown) => void)({});
  });
  view.rerender(<PressableView className="box" />);
  expect(pressed.style).toStrictEqual({ opacity: 0.5 });
});

test("NitroUI's host components, which are plain strings, take className", () => {
  // nitro-ui-renderer's View, Text, Image and ScrollViewContent are the strings react-reconciler
  // takes for host components
  const HostView = styled("NitroHostView" as unknown as typeof Probe);
  registerCSS(`.box { padding: 8px; }`);
  const { toJSON } = render(<HostView className="box" />);

  expect(HostView.displayName).toBe("CssInterop.NitroHostView");
  expect(toJSON()).toMatchObject({
    type: "NitroHostView",
    props: { layout: { padding: 8 } },
  });
});

test("keyframe animations aren't played: final values, one warning, no per-key warnings", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  registerCSS(`
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    .spin { animation: spin 1s linear infinite; }
    .fade { opacity: 0.5; transition: opacity 200ms cubic-bezier(0.4, 0, 0.2, 1); }
  `);
  render(<View className="fade spin" />);

  // The component renders with the final value, not through Reanimated
  expect(received.style).toStrictEqual({ opacity: 0.5 });
  expect(Object.keys(received)).not.toContain("animationName");

  const messages = warn.mock.calls.map(([message]) => String(message));
  expect(
    messages.filter((m) => m.includes("not supported on NitroUI yet")),
  ).toHaveLength(1);
  expect(
    messages.filter((m) => /style\.(animation|transition)/.test(m)),
  ).toHaveLength(0);
  warn.mockRestore();
});

// A NitroUI view as the transition wrapper sees it through the ref
function fakeView() {
  const view = {
    opacity: 1,
    background: undefined as unknown,
    animations: [] as {
      seconds: number;
      curve: number;
      delay?: number;
      to: number;
    }[],
    animate(seconds: number, curve: number, changes: () => void) {
      return {
        startAnimation: (delay?: number) => {
          changes();
          view.animations.push({ seconds, curve, delay, to: view.opacity });
        },
      };
    },
  };
  return view;
}

test("a transitioned style prop animates natively from its previous value", () => {
  registerCSS(`
    .fade { transition: opacity 200ms cubic-bezier(0.4, 0, 0.2, 1) 50ms; }
    .shown { opacity: 1; }
    .hidden { opacity: 0.2; }
  `);
  const view = fakeView();
  function Native(props: Record<string, unknown>) {
    received = props;
    const ref = props.ref as ((v: unknown) => void) | undefined;
    ref?.(view);
    return null;
  }
  const Animated = styled(Native);

  const { rerender } = render(<Animated className="fade shown" />);
  expect(view.animations).toHaveLength(0);

  rerender(<Animated className="fade hidden" />);
  expect(received.style).toStrictEqual({ opacity: 0.2 });
  // Tailwind's default curve, cubic-bezier(0.4, 0, 0.2, 1), is nearest NitroUI's ease-in-out (3)
  expect(view.animations).toStrictEqual([
    { seconds: 0.2, curve: 3, delay: 0.05, to: 0.2 },
  ]);
  expect(view.opacity).toBe(0.2);
});

test("untransitioned changes don't animate", () => {
  registerCSS(`
    .fade { transition: opacity 200ms linear; }
    .red { background-color: red; }
    .blue { background-color: blue; }
  `);
  const view = fakeView();
  function Native(props: Record<string, unknown>) {
    (props.ref as ((v: unknown) => void) | undefined)?.(view);
    return null;
  }
  const Animated = styled(Native);
  const { rerender } = render(<Animated className="fade red" />);
  rerender(<Animated className="fade blue" />);
  expect(view.animations).toHaveLength(0);
});

test("a style prop animates once, with the last transition naming it", () => {
  registerCSS(`
    .move { transition: transform 200ms linear, rotate 400ms linear; }
    .turned { rotate: 45deg; }
  `);
  const view = fakeView();
  function Native(props: Record<string, unknown>) {
    (props.ref as ((v: unknown) => void) | undefined)?.(view);
    return null;
  }
  const Animated = styled(Native);
  const { rerender } = render(<Animated className="move" />);
  rerender(<Animated className="move turned" />);
  expect(view.animations.map((a) => a.seconds)).toStrictEqual([0.4]);
});
