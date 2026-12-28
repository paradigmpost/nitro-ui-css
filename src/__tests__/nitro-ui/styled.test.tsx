import { reportsFrames } from "@nitro-ui-native-components/pressable";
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
const Input = styled(Probe, undefined, { kind: "input" });
const ShadowView = styled(Probe, undefined, { boxShadow: true });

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

test("a text input gets no text attributes, and warns about them once", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  registerCSS(
    `.i { padding: 4px; color: red; font-size: 14px; text-transform: uppercase; }`,
  );
  render(<Input className="i" />);

  expect(received.layout).toStrictEqual({ padding: 4 });
  expect(received).not.toHaveProperty("color");
  expect(received).not.toHaveProperty("fontSize");
  const messages = warn.mock.calls.map(([message]) => String(message));
  expect(messages.filter((m) => m.includes("TextInput"))).toHaveLength(1);
  warn.mockRestore();
});

test("box-shadow goes into the style of views that take it", () => {
  registerCSS(
    `.s { opacity: 0.5; box-shadow: 0 1px 3px 0 #0000001a, inset 0 2px 4px #000; }`,
  );
  render(<ShadowView className="s" style={{ opacity: 1 }} />);

  expect(received.style).toStrictEqual({
    opacity: 1,
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 1,
        blurRadius: 3,
        spreadDistance: 0,
        color: "#0000001a",
        inset: false,
      },
      {
        offsetX: 0,
        offsetY: 2,
        blurRadius: 4,
        spreadDistance: 0,
        color: "#000",
        inset: true,
      },
    ],
  });
});

test("box-shadow is left off views that don't take it", () => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  registerCSS(`.s { box-shadow: 0 1px 3px #000; opacity: 0.5; }`);
  render(<View className="s" />);

  expect(received.style).toStrictEqual({ opacity: 0.5 });
});

test("text-transform applies to a text component's text", () => {
  registerCSS(
    `.u { text-transform: uppercase; } .c { text-transform: capitalize; }`,
  );

  render(<Text className="u">Section title</Text>);
  expect(received.children).toBe("SECTION TITLE");

  render(<Text className="u">{["a", 1, "b"]}</Text>);
  expect(received.children).toStrictEqual(["A", 1, "B"]);

  render(<Text className="u" text="given text" />);
  expect(received.text).toBe("GIVEN TEXT");

  render(<Text className="c">{"hello wide-world, it's élan"}</Text>);
  expect(received.children).toBe("Hello Wide-World, It's Élan");

  render(<View className="u">kept</View>);
  expect(received.children).toBe("kept");
});

test("object-fit becomes an image's resizeMode", () => {
  registerCSS(`.fit { object-fit: fill; }`);
  render(<Image className="fit" />);

  expect(received.resizeMode).toBe("stretch");
  expect(received).not.toHaveProperty("contentFit");
});

test("an inline style objectFit becomes resizeMode and wins over the className", () => {
  registerCSS(`.fit { object-fit: fill; }`);
  render(
    <Image className="fit" style={{ objectFit: "cover", opacity: 0.5 }} />,
  );

  expect(received.resizeMode).toBe("cover");
  expect(received.style).toStrictEqual({ opacity: 0.5 });

  render(<Image className="fit" />);
  expect(received.resizeMode).toBe("stretch");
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

// Stands in for NitroUI views whose frames a test sets: records each one's props by testID.
const frames = new Map<
  string,
  { x: number; y: number; width: number; height: number }
>();
const nodeProps = new Map<string, Record<string, unknown>>();
function FrameView(props: Record<string, unknown>) {
  const id = props.testID as string;
  nodeProps.set(id, props);
  (props.ref as ((v: unknown) => void) | undefined)?.({
    getFrame: () => frames.get(id) ?? { x: 0, y: 0, width: 0, height: 0 },
  });
  return (props.children as React.ReactNode) ?? null;
}
const Framed = styled(FrameView);

/** Runs the layout checks queued as microtasks. */
function flushLayoutChecks() {
  return act(() => Promise.resolve());
}

function setFrame(id: string, width: number) {
  frames.set(id, { x: 0, y: 0, width, height: 100 });
}

const containerCSS = `
  .t { color: #000; }
  .\\@container { container-type: inline-size; }
  .\\@sm\\:text-white { @container (width >= 24rem) { color: #fff; } }
`;

beforeEach(() => {
  frames.clear();
  nodeProps.clear();
});

test("a container query resolves from the view's frame, with no onLayout event", async () => {
  registerCSS(containerCSS);
  setFrame("parent", 500);
  render(
    <Framed testID="parent" className="@container">
      <Text testID="child" className="t @sm:text-white" />
    </Framed>,
  );
  await flushLayoutChecks();

  expect(received.color).toBe("#fff");
  // NitroUI's views don't take onLayout
  expect(nodeProps.get("parent")).not.toHaveProperty("onLayout");
});

test("a container moved by a commit elsewhere re-resolves its queries", async () => {
  registerCSS(containerCSS);
  setFrame("parent", 500);
  function Screen({ label }: { label: string }) {
    return (
      <>
        <Framed testID="sibling" className={label} />
        <Framed testID="parent" className="@container">
          <Text testID="child" className="t @sm:text-white" />
        </Framed>
      </>
    );
  }
  const { rerender } = render(<Screen label="a" />);
  await flushLayoutChecks();
  expect(received.color).toBe("#fff");

  // The sibling's commit shrinks the container without re-rendering it
  setFrame("parent", 200);
  rerender(<Screen label="b" />);
  await flushLayoutChecks();
  expect(received.color).toBe("#000");
});

test("onLayout given directly is called once per frame", async () => {
  const onLayout = jest.fn();
  setFrame("box", 120);
  const { rerender } = render(<Framed testID="box" onLayout={onLayout} />);
  rerender(<Framed testID="box" onLayout={onLayout} />);
  await flushLayoutChecks();

  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(onLayout.mock.calls[0][0].nativeEvent.layout).toStrictEqual({
    x: 0,
    y: 0,
    width: 120,
    height: 100,
  });

  setFrame("box", 80);
  rerender(<Framed testID="box" onLayout={onLayout} />);
  expect(onLayout).toHaveBeenCalledTimes(2);
});

test("components that fire onLayout themselves get it as a prop", () => {
  const onLayout = jest.fn();
  const Fires = styled(FrameView, undefined, { layoutEvents: true });
  setFrame("box", 120);
  render(<Fires testID="box" onLayout={onLayout} />);

  expect(nodeProps.get("box")?.onLayout).toBe(onLayout);
  expect(onLayout).not.toHaveBeenCalled();
});

test("a view that reports its own frames (a LayoutView) gets onFrameChange once it has onLayout", async () => {
  registerCSS(containerCSS);
  // NitroUI's View under layout-view's bundler plugin: the host type "LayoutView"
  const Reporting = styled("LayoutView" as unknown as typeof FrameView);
  const { toJSON } = render(
    <>
      <Reporting testID="plain" />
      <Reporting testID="box" className="@container">
        <Text testID="child" className="t @sm:text-white" />
      </Reporting>
    </>,
  );
  await flushLayoutChecks();
  const [plain, box] = toJSON() as unknown as [
    { props: Record<string, unknown> },
    { props: Record<string, unknown> },
  ];

  // Only the container, which has onLayout, gets the frame callback, and nothing is read
  expect(plain.props.onFrameChange).toBeUndefined();
  expect(box.props.onFrameChange).toBeInstanceOf(Function);
  expect(box.props).not.toHaveProperty("onLayout");
  expect(received.color).toBe("#000");

  // The view reports a frame
  act(() => {
    (box.props.onFrameChange as (...frame: number[]) => void)(0, 0, 500, 100);
  });
  expect(received.color).toBe("#fff");
});

test("a className view over a LayoutView reports frames too, and passes onFrameChange on", () => {
  const Reporting = styled("LayoutView" as unknown as typeof FrameView);
  expect(reportsFrames(Reporting)).toBe(true);
  expect(reportsFrames(styled(FrameView))).toBe(false);

  const outer = jest.fn();
  const onLayout = jest.fn();
  const { toJSON } = render(
    <Reporting testID="box" onFrameChange={outer} onLayout={onLayout} />,
  );
  const box = toJSON() as unknown as { props: Record<string, unknown> };
  act(() => {
    (box.props.onFrameChange as (...frame: number[]) => void)(0, 0, 10, 20);
  });
  expect(outer).toHaveBeenCalledWith(0, 0, 10, 20);
  expect(onLayout).toHaveBeenCalledTimes(1);
});

test("with press handlers, the pressable gets onLayout", () => {
  const Both = styled(Probe, undefined, { pressable: PressProbe });
  pressed = {};
  const onLayout = jest.fn();
  render(<Both onPress={() => undefined} onLayout={onLayout} />);

  expect(pressed.onLayout).toBe(onLayout);
  expect(pressed).not.toHaveProperty("onFrameChange");
});
