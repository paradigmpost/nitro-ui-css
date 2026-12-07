import type { ComponentType } from "react";

import {
  LayoutView as NitroLayoutView,
  type LayoutViewProps,
} from "@nitro-ui-native-components/layout-view";

import { styled } from "../runtime/styled";

/**
 * @nitro-ui-native-components/layout-view's `LayoutView`, taking className. It calls `onLayout`
 * itself, from the frames its native view reports.
 */
export const LayoutView: ComponentType<
  LayoutViewProps & { className?: string | undefined }
> = styled(NitroLayoutView, undefined, {
  layoutEvents: true,
  boxShadow: true,
});

export default LayoutView;
