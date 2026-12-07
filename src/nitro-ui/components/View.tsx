import type { ComponentType } from "react";

import { Pressable as NitroPressable } from "@nitro-ui-native-components/pressable";
import { View as NitroView, type ViewProps } from "nitro-ui-renderer";

import { styled } from "../runtime/styled";

/**
 * NitroUI's `View`, taking className. NitroUI's `View` has no press events, so with press handlers
 * (`active:` adds them) it renders @nitro-ui-native-components/pressable's `Pressable`, as
 * react-native-css makes a React Native `View` with `onPress` a `Pressable`. It has no layout
 * events either: `onLayout` (a container query's container gets one) comes from its frames, which
 * it reports itself under @nitro-ui-native-components/layout-view's bundler plugin.
 */
export const View: ComponentType<
  ViewProps & { className?: string | undefined }
> = styled(NitroView, undefined, {
  pressable: NitroPressable,
  boxShadow: true,
});

export default View;
