/* eslint-disable no-undef, @typescript-eslint/no-require-imports */

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
const jestExpo = require("jest-expo/jest-preset");

process.env.REACT_NATIVE_CSS_TEST_DEBUG = true;

module.exports = {
  ...jestExpo,
  testPathIgnorePatterns: ["dist/", ".*/_[a-zA-Z]"],
  setupFilesAfterEnv: ["./.config/jest.setup.js"],
  // A linked @nitro-ui-native-components/pressable is compiled from source, outside this package.
  // Its imports of React and NitroUI resolve to this package's copies, so they share React and the
  // NitroUI mocks in jest.setup.js; the rest, such as Babel's runtime helpers, fall back to here.
  modulePaths: ["<rootDir>/node_modules"],
  moduleNameMapper: {
    ...jestExpo.moduleNameMapper,
    ...Object.fromEntries(
      ["react", "nitro-ui-core", "nitro-ui-renderer"].map((name) => [
        `^${name}$`,
        require.resolve(name),
      ]),
    ),
  },
};
