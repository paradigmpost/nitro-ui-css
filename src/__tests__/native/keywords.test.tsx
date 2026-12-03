import { View } from "react-native";

import { renderHook } from "@testing-library/react-native";
import { registerCSS } from "nitro-ui-css/jest";
import { useNativeCss } from "nitro-ui-css/native";

test("unset", () => {
  registerCSS(`.my-class { background-color: unset; }`);

  const { result } = renderHook(() => {
    return useNativeCss(View, { className: "my-class" });
  });

  expect(result.current.props).toStrictEqual({
    style: { backgroundColor: undefined },
  });
});
