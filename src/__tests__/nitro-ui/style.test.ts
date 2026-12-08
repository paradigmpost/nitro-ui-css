import { splitStyle } from "nitro-ui-css/nitro-ui/runtime";

/** Values react-native-css can emit that React Native's style types don't allow. */
type Loose = Parameters<typeof splitStyle>[0];

const assert = {
  deepEqual: (a: unknown, b: unknown) => {
    expect(a).toEqual(b);
  },
  equal: (a: unknown, b: unknown) => {
    expect(a).toBe(b);
  },
};

beforeAll(() => {
  // The dev warnings are expected here
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

test("geometry goes to layout, drawing to style, typography to text", () => {
  const r = splitStyle({
    flex: 1,
    padding: 8,
    backgroundColor: "red",
    opacity: 0.5,
    color: "blue",
    fontSize: 14,
    fontWeight: "600",
  });
  assert.deepEqual(r.layout, { flex: 1, padding: 8 });
  assert.deepEqual(r.style, { background: "red", opacity: 0.5 });
  assert.deepEqual(r.text, {
    color: "blue",
    fontSize: 14,
    fontWeight: "semibold",
  });
});

test("style arrays flatten, later entries winning, falsy entries skipped", () => {
  const r = splitStyle([
    { width: 10, opacity: 1 },
    false,
    null,
    [{ width: 20 }],
  ]);
  assert.deepEqual(r.layout, { width: 20 });
  assert.deepEqual(r.style, { opacity: 1 });
});

test("'auto' is dropped except on margins; non-percent strings are dropped", () => {
  const r = splitStyle({
    width: "auto",
    marginLeft: "auto",
    maxWidth: "none",
    height: "50%",
  } as unknown as Loose);
  assert.deepEqual(r.layout, { marginLeft: "auto", height: "50%" });
});

test("keyword layout values pass through", () => {
  const r = splitStyle({
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    alignSelf: "flex-end",
    position: "relative",
    overflow: "hidden",
    flexWrap: "wrap",
  });
  assert.deepEqual(r.layout, {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    alignSelf: "flex-end",
    position: "relative",
    overflow: "hidden",
    flexWrap: "wrap",
  });
});

test("object colours (PlatformColor) are dropped instead of reaching NitroUI", () => {
  const r = splitStyle({
    backgroundColor: { semantic: ["label"] },
    color: { semantic: ["label"] },
    borderColor: "#000",
  } as unknown as Loose);
  assert.deepEqual(r.style, { borderColor: "#000" });
  assert.equal(r.text?.color, undefined);
});

test("logical edges, inset and aspect ratio strings resolve", () => {
  const r = splitStyle({
    marginStart: 4,
    paddingEnd: 2,
    inset: 0,
    aspectRatio: "16/9",
  });
  const layout = r.layout ?? {};
  assert.equal(layout.marginLeft, 4);
  assert.equal(layout.paddingRight, 2);
  assert.deepEqual(
    [layout.top, layout.right, layout.bottom, layout.left],
    [0, 0, 0, 0],
  );
  assert.equal(layout.aspectRatio, 16 / 9);
});

test("CSS logical properties resolve to physical edges", () => {
  // mx-auto compiles to marginInline: auto
  const auto = splitStyle({ marginInline: "auto" } as unknown as Loose);
  assert.deepEqual(auto.layout, { marginHorizontal: "auto" });

  const r = splitStyle({
    marginBlock: 1,
    marginInlineStart: 2,
    marginInlineEnd: 3,
    marginBlockStart: 4,
    marginBlockEnd: 5,
    paddingInline: 6,
    paddingBlock: 7,
    paddingInlineStart: 8,
    paddingInlineEnd: 9,
    paddingBlockStart: 10,
    paddingBlockEnd: 11,
  } as unknown as Loose);
  assert.deepEqual(r.layout, {
    marginVertical: 1,
    marginLeft: 2,
    marginRight: 3,
    marginTop: 4,
    marginBottom: 5,
    paddingHorizontal: 6,
    paddingVertical: 7,
    paddingLeft: 8,
    paddingRight: 9,
    paddingTop: 10,
    paddingBottom: 11,
  });
});

test("logical insets set their edges, and a single edge wins", () => {
  const r = splitStyle({
    insetInline: 1,
    insetBlock: 2,
    insetInlineStart: 3,
  } as unknown as Loose);
  assert.deepEqual(r.layout, { left: 3, right: 1, top: 2, bottom: 2 });

  const sides = splitStyle({
    insetInlineEnd: 4,
    insetBlockStart: 5,
    insetBlockEnd: 6,
  } as unknown as Loose);
  assert.deepEqual(sides.layout, { right: 4, top: 5, bottom: 6 });
});

test("transforms map to translate, scale and rotate in degrees", () => {
  const r = splitStyle({
    transform: [{ translateX: 5 }, { scale: 2 }, { rotate: "90deg" }],
  });
  assert.deepEqual(r.style, { translateX: 5, scale: 2, rotate: 90 });
});

test("equal per-corner radii become cornerRadius plus maskedCorners", () => {
  const r = splitStyle({ borderTopLeftRadius: 8, borderTopRightRadius: 8 });
  assert.deepEqual(r.style, {
    cornerRadius: 8,
    maskedCorners: ["topLeft", "topRight"],
  });
  assert.deepEqual(splitStyle({ borderRadius: 6 }).style, { cornerRadius: 6 });
});

test("display: 'none' and pointerEvents are reported, unsupported keys dropped", () => {
  const r = splitStyle({
    display: "none",
    pointerEvents: "none",
    zIndex: 3,
    shadowRadius: 2,
  });
  assert.equal(r.hidden, true);
  assert.equal(r.pointerEvents, "none");
  assert.equal(r.layout, undefined);
  assert.equal(r.style, undefined);
});

test("alignContent is dropped with a warning; NitroUI's layout has none", () => {
  const warn = jest.mocked(console.warn);
  warn.mockClear();
  const r = splitStyle({ flexWrap: "wrap", alignContent: "center" });
  assert.deepEqual(r.layout, { flexWrap: "wrap" });
  expect(
    warn.mock.calls.some(([message]) =>
      String(message).includes("alignContent"),
    ),
  ).toBe(true);
});

test("boxShadow is kept apart from the shared style, plain colours only", () => {
  const r = splitStyle({
    boxShadow: [
      { offsetX: 1, offsetY: 2, blurRadius: 3, color: "#000" },
      { offsetX: 0, offsetY: 0, color: { semantic: ["label"] } },
    ],
  } as unknown as Loose);
  assert.deepEqual(r.boxShadow, [
    {
      offsetX: 1,
      offsetY: 2,
      blurRadius: 3,
      spreadDistance: 0,
      color: "#000",
      inset: false,
    },
  ]);
  assert.equal(r.style, undefined);
  assert.equal(
    splitStyle({ boxShadow: "1px 1px red" } as Loose).boxShadow,
    undefined,
  );
});

test("textTransform is reported, and none is no transform", () => {
  assert.equal(
    splitStyle({ textTransform: "uppercase" }).textTransform,
    "uppercase",
  );
  assert.equal(splitStyle({ textTransform: "none" }).textTransform, undefined);
  assert.equal(splitStyle({ textTransform: "uppercase" }).text, undefined);
});

test("letterSpacing goes to the text props", () => {
  const r = splitStyle({ letterSpacing: 1.5, fontSize: 12 });
  expect(r.text).toEqual({ letterSpacing: 1.5, fontSize: 12 });
});

test("a numeric zero flexBasis with flexGrow becomes the flex shorthand", () => {
  const r = splitStyle({ flexGrow: 1, flexShrink: 1, flexBasis: 0 });
  assert.deepEqual(r.layout, { flexGrow: 1, flexShrink: 1, flex: 1 });
});

test("flex-1's '0%' basis is left out (auto against an indefinite size)", () => {
  const r = splitStyle({ flexGrow: 1, flexShrink: 1, flexBasis: "0%" });
  assert.deepEqual(r.layout, { flexGrow: 1, flexShrink: 1 });
});
