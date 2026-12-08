# nitro-ui-css

CSS stylesheets and `className` for [NitroUI](https://nitro-ui.com/docs/) apps. It is [react-native-css](https://github.com/nativewind/react-native-css), the engine behind Nativewind v5, running on NitroUI's renderer and bundler.

Write `className="p-4 bg-white dark:bg-black"` (with Tailwind CSS 4) or plain CSS, and nitro-ui-css turns it into the props NitroUI's components take: `layout` (geometry), `style` (drawing) and the text attributes.

## Requirements

| | Version |
|---|---|
| NitroUI (`nitro-ui-core`, `nitro-ui-renderer`) | 0.4.0 or later (app bundler plugins, margelo/nitro-ui#927) |
| `@nitro-ui-native-components/layout-view` | 0.1.x (`onLayout` and container queries on `View`) |
| lightningcss | 1.30.1 |
| Tailwind CSS (optional) | 4.1 (`tailwindcss`, `@tailwindcss/node`) |

## Setup

nitro-ui-css brings `@nitro-ui-native-components/pressable` (`active:` and press handling) with it. `@nitro-ui-native-components/layout-view` is a peer: it has native code, and NitroUI's CLI links only the app's own dependencies, so the app installs it, and rebuilds.

Install it with its peers:

```sh
bun add nitro-ui-css @nitro-ui-native-components/layout-view lightningcss@1.30.1
bun add -d tailwindcss @tailwindcss/node   # if you use Tailwind
```

Add the bundler plugin to `app.json`. It compiles CSS imports at bundle time, so editing a class updates the running app:

```json
{
  "bundler": {
    "plugins": [["nitro-ui-css/nitro-ui", { "inlineRem": 16 }]]
  }
}
```

Options are react-native-css's compiler options (such as `inlineRem`), plus `warnings`: `"summary"` (the default), `"verbose"` or `"none"`, for CSS that has no NitroUI equivalent.

Import your CSS once, from the app's root. With Tailwind:

```css
/* global.css */
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css";
```

Call `useNitroUICSSRoot()` once, in the component you pass to `renderRoot`. It gives nitro-ui-css the window size (for `vw`, `vh` and media queries) and the color scheme, and follows rotation and resizes:

```tsx
import "./global.css";

import { Application, renderRoot, ViewController, Window } from "nitro-ui-renderer";
import { useNitroUICSSRoot } from "nitro-ui-css/nitro-ui/runtime";

function App() {
  useNitroUICSSRoot();
  return <Home />;
}

Application.registerRoot((scene) => {
  const viewController = new ViewController();
  const window = new Window(scene, viewController);
  renderRoot(<App />, viewController);
  return window;
});
```

## Usage

NitroUI's components, taking `className`:

```tsx
import { Image, Pressable, Text, View } from "nitro-ui-css/nitro-ui/components";

export function Home() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-white dark:bg-black">
      <Text className="text-2xl font-bold text-black dark:text-white">Hello</Text>
      <Pressable className="rounded-full bg-blue-500 px-4 py-2 active:opacity-70" onPress={() => {}}>
        <Text className="text-white">Press me</Text>
      </Pressable>
    </View>
  );
}
```

`View`, `Text`, `Image`, `Pressable`, `LayoutView`, `ScrollView`, `ScrollViewContent` and `TextInput` are available. A `View` with press handlers (or an `active:` class) renders a `Pressable`. Props you pass directly, such as `layout` and `style`, win over the ones `className` produces, and `style` keeps NitroUI's meaning.

NitroUI's views have no `onLayout`. `@nitro-ui-native-components/layout-view` gives NitroUI's `View` one: list its bundler plugin in `app.json` (after any plugin that aliases `nitro-ui-renderer`), and every `View`, `Pressable` included, becomes its `LayoutView`, a fork of NitroUI's `View` that draws the same and whose native view reports every frame NitroUI applies to it. A `View` given `onLayout` (a container query's container gets one) then calls it once the view is laid out, and whenever its frame changes, as on React Native. `LayoutView` has native code: add it to your app's `modules` in `app.json` and rebuild.

Without the plugin, and for the other components (`Text`, `Image`, `TextInput`, `ScrollView`), `onLayout` comes from `@nitro-ui-native-components/pressable`'s fallback: the frame is read after each React commit of a className-aware component, and each root resize. Other changes, such as a plain NitroUI view resizing a sibling or a `TextInput` growing as you type, are seen at the next such commit.

Your own components:

```tsx
import { styled } from "nitro-ui-css/nitro-ui/runtime";

// `kind` decides which props the styles fill: "view" (the default), "text", "image" or "input" (warns about text styles)
const Label = styled(MyNitroText, undefined, { kind: "text" });

// A component that calls onLayout itself gets it as a prop, instead of nitro-ui-css calling it
const Measured = styled(MyMeasuredView, undefined, { layoutEvents: true });

// A component that renders NitroUI's View takes `shadow-*` in its style; others drop it with a warning
const Card = styled(MyNitroView, undefined, { boxShadow: true });
```

`useCssElement(component, props, mapping?, options?)` is the hook form, for a component you render yourself.

### className for libraries

Libraries built on NitroUI's components (`nitro-ui-renderer`) don't know about `className`. To give them `className`, resolve their imports of `nitro-ui-renderer` and the pressable and layout-view packages to nitro-ui-css's versions, with an app bundler plugin listed before nitro-ui-css's:

```ts
// bundler/library-classname.ts
import type { Plugin } from "rolldown";

const ALIASES: Record<string, string> = {
  "nitro-ui-renderer": "nitro-ui-css/nitro-ui/renderer",
  "@nitro-ui-native-components/pressable": "nitro-ui-css/nitro-ui/pressable",
  "@nitro-ui-native-components/layout-view": "nitro-ui-css/nitro-ui/layout-view",
};
// What the aliases resolve to must keep the real packages
const EXCLUDE = [
  "/node_modules/nitro-ui-css/",
  "/node_modules/@nitro-ui-native-components/pressable/",
  "/node_modules/@nitro-ui-native-components/layout-view/",
];

export default function libraryClassName(context: { root: string }): Plugin {
  const fromRoot = `${context.root}/package.json`;
  return {
    name: "library-classname",
    async resolveId(source, importer) {
      const target = ALIASES[source];
      if (!target || !importer?.includes("/node_modules/")) return null;
      if (EXCLUDE.some((path) => importer.includes(path))) return null;
      return this.resolve(target, fromRoot, { skipSelf: true });
    },
  };
}
```

```json
{
  "bundler": {
    "plugins": [
      "./bundler/library-classname.ts",
      "@nitro-ui-native-components/layout-view/bundler",
      ["nitro-ui-css/nitro-ui", { "inlineRem": 16 }]
    ]
  }
}
```

List layout-view's plugin after this one: libraries' `nitro-ui-renderer` imports then reach nitro-ui-css's components, and those (excluded above) reach `LayoutView`.

## Compatibility

What works on NitroUI today, compared with react-native-css on React Native:

| Feature | NitroUI | Notes |
|---|---|---|
| Layout (flex, gap, size, margin, padding, position, inset, aspect ratio, overflow) | ✅ | Becomes the `layout` prop |
| `flex-basis` (`basis-*`) | ⚠️ | `basis-0` with `grow` becomes NitroUI's `flex`. `flex-1`'s `0%` basis is left out, so siblings share space by their content size; other values are ignored with a warning |
| `z-index` (`z-*`) | ❌ | Ignored with a warning; later siblings draw on top |
| `align-content` (`content-*`) | ❌ | NitroUI's layout has no `alignContent`; ignored with a warning |
| `fit-content`, `min-content` and `max-content` sizes (`w-fit`, `w-min`, `w-max`, …), `max-w-none` | ❌ | Ignored with a warning (the content sizes when the CSS is built) |
| Background, opacity, `border-width`/`border-color` (all sides), corner radius, `display: none` | ✅ | |
| Background images and gradients (`bg-linear-*`, `bg-radial-*`, …) | ❌ | Ignored with a warning |
| `pointer-events-none` | ✅ | Becomes `isUserInteractionEnabled={false}`, unless you pass it yourself |
| Transforms (`translate`, `scale`, `rotate`) | ✅ | Other transforms are ignored with a warning |
| `transform-origin` (`origin-*`) | ❌ | Ignored with a warning when the CSS is built |
| Text color, size, line height, alignment | ✅ | On `Text` |
| `font-weight` (`font-*`) | ⚠️ | NitroUI has four weights: `font-thin` to `font-normal` are regular, `font-extrabold` and `font-black` are bold |
| `text-transform` (`uppercase`, `lowercase`, `capitalize`) | ✅ | Applied to the `Text`'s string children or `text` |
| `letter-spacing` (`tracking-*`) | ⚠️ | Needs a NitroUI whose `Text` takes `letterSpacing` (not in 0.4.0). Others ignore it without a warning |
| `font-style` (`italic`), `text-decoration-line` (`underline`, `line-through`), `font-family` (`font-sans`, `font-mono`, …) | ❌ | Ignored with a warning |
| `line-clamp-*` | ✅ | Becomes `Text`'s `numberOfLines` |
| Text styles on `TextInput` (`text-*`, `font-*`, `leading-*`) | ❌ | NitroUI's `TextInput` takes no text props; ignored with a warning |
| Image `object-fit`, `tint-color` | ✅ | Becomes `resizeMode` and `tintColor` |
| `ScrollView` content (`contentContainerClassName`) | ⚠️ | NitroUI's `ScrollView` has no content container style: give its `ScrollViewContent` child the `className` |
| CSS variables, theme variables | ✅ | |
| `dark:` and `prefers-color-scheme` | ✅ | Follows NitroUI's `Appearance` |
| `ios:`, `android:`, platform media queries | ✅ | |
| `vw`, `vh`, width/height/orientation media queries (`sm:`, `md:`, …) | ✅ | Needs `useNitroUICSSRoot()` |
| `active:` | ✅ | Through `@nitro-ui-native-components/pressable` |
| `focus:` | ⚠️ | Only on components with `onFocus`/`onBlur` |
| `hover:` | ❌ | No hover events in NitroUI |
| `box-shadow` (`shadow-*`, `inset-shadow-*`, rings) | ✅ | On `View`, `Pressable` and `LayoutView`. Needs Android 12 (API 31); other components ignore it with a warning |
| Per-side borders | ❌ | Ignored with a warning |
| `border-style` | ❌ | Ignored without a warning: `border-dashed` and `border-dotted` draw a solid border |
| `outline-*` | ❌ | Ignored with a warning when the CSS is built |
| Different radii per corner | ⚠️ | The largest radius is used for every rounded corner |
| Container queries (`@container`) | ✅ | A `View` or `Pressable` container reports its frame natively under `@nitro-ui-native-components/layout-view`'s bundler plugin. <br><br>Other containers are read from the view's frame after each React commit of a className-aware component and each root resize; other changes are seen at the next such commit |
| Transitions (`transition-*`, `duration-*`, `ease-*`, `delay-*`) | ⚠️ | Played natively with NitroUI's `view.animate()`: opacity, background and border color, corner radius, translate, scale and rotate. <br><br>Layout and text color change at once; `cubic-bezier()` uses the nearest of NitroUI's four curves, and `steps()` plays linearly |
| Keyframe animations (`animate-*`, `@keyframes`) | ❌ | Styles use their final values; shows a warning in development |
| `rtl:`, `direction` | ❌ | NitroUI's layout is left-to-right only |
| `platformColor()`, `currentcolor` defaults | ⚠️ | No platform colors; `currentcolor` falls back to black or white by color scheme |
| `pixelRatio()`, `hairlineWidth()`, `fontScale()`, `dppx` queries | ⚠️ | Fixed at 1 |
| Anything else (`filter`, `backdrop-*`, `mix-blend-*`, `select-*`, …) | ❌ | Ignored with a warning, when the CSS is built or in development |

## License

MIT. nitro-ui-css is built on react-native-css by Mark Lawlor and its contributors.
