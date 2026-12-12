/* eslint-disable no-undef, @typescript-eslint/no-require-imports */

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
const jestExpo = require("jest-expo/jest-preset");

process.env.REACT_NATIVE_CSS_TEST_DEBUG = true;

module.exports = {
  ...jestExpo,
  testPathIgnorePatterns: ["dist/", ".*/_[a-zA-Z]"],
  setupFilesAfterEnv: ["./.config/jest.setup.js"],
  // @nitro-ui-native-components packages are compiled from source, and may be linked from outside
  // this package. Their imports of React and NitroUI resolve to this package's copies, so they share React and the
  // NitroUI mocks in jest.setup.js; the rest, such as Babel's runtime helpers, fall back to here.
  modulePaths: ["<rootDir>/node_modules"],
  // @nitro-ui-native-components packages publish TypeScript source, so jest must compile them
  // from node_modules too.
  transformIgnorePatterns: jestExpo.transformIgnorePatterns.map((pattern) =>
    pattern.replace("(?!(", "(?!(@nitro-ui-native-components|"),
  ),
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
