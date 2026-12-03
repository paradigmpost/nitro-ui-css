import { compile } from "nitro-ui-css/compiler";
import { compileWithAutoDebug, registerCSS } from "nitro-ui-css/jest";

const css = ".a { color: red; }";

function compileMessages() {
  const messages: string[] = [];
  compile(css, { logger: (message: string) => messages.push(message) });
  return messages;
}

test("registerCSS calls the logger it is given", () => {
  const messages: string[] = [];
  registerCSS(css, { logger: (message: string) => messages.push(message) });

  expect(messages).toStrictEqual(compileMessages());
});

test("compileWithAutoDebug calls the logger it is given", () => {
  const messages: string[] = [];
  compileWithAutoDebug(css, {
    debug: true,
    logger: (message: string) => messages.push(message),
  });

  expect(messages).toStrictEqual(compileMessages());
});

test('registerCSS passes debug: "verbose" on to compileWithAutoDebug', () => {
  const log = jest.spyOn(console, "log").mockImplementation(() => undefined);

  try {
    registerCSS(css, { debug: "verbose" });

    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Rules:\n/));
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Compiled:\n/));
  } finally {
    log.mockRestore();
  }
});
