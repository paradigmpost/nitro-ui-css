import type { ComponentType } from "react";

import { LayoutView } from "@nitro-ui-native-components/layout-view";
import { Pressable as NitroPressable } from "@nitro-ui-native-components/pressable";
import { View as NitroView, type ViewProps } from "nitro-ui-renderer";

import { styled } from "../runtime/styled";

/**
 * NitroUI's `View`, taking className. NitroUI's `View` has no press events, so with press handlers
 * (`active:` adds them) it renders @nitro-ui-native-components/pressable's `Pressable`, as
 * react-native-css makes a React Native `View` with `onPress` a `Pressable`. It has no layout
 * events either, so with `onLayout` (a container query's container gets one) it renders
 * @nitro-ui-native-components/layout-view's `LayoutView`, whose native view reports its frame.
 */
export const View: ComponentType<
  ViewProps & { className?: string | undefined }
> = styled(NitroView, undefined, {
  pressable: NitroPressable,
  layoutView: LayoutView,
});

export default View;
