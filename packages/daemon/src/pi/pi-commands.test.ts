import { describe, expect, it } from "vitest";
import { buildCleanChildEnv, stripAnsi } from "./pi-commands.js";

describe("pi-commands sanitization helpers", () => {
  it("strips ANSI escape sequences cleanly", () => {
    const raw = "\u001b[31mnpm error\u001b[39m code \u001b[1mE404\u001b[22m";
    expect(stripAnsi(raw)).toBe("npm error code E404");
  });

  it("removes pnpm-leaked npm_config_ and PNPM_ variables from child env", () => {
    const cleaned = buildCleanChildEnv("/custom/agent", {
      PATH: "/usr/bin",
      HTTPS_PROXY: "http://127.0.0.1:7890",
      npm_config_recursive: "true",
      npm_config_verify_deps_before_run: "prompt",
      PNPM_PACKAGE_NAME: "@pic/daemon",
      npm_package_version: "0.1.0",
    });

    expect(cleaned.PATH).toBe("/usr/bin");
    expect(cleaned.HTTPS_PROXY).toBe("http://127.0.0.1:7890");
    expect(cleaned.PI_CODING_AGENT_DIR).toBe("/custom/agent");
    expect(cleaned.NO_COLOR).toBe("1");
    expect(cleaned.npm_config_recursive).toBeUndefined();
    expect(cleaned.npm_config_verify_deps_before_run).toBeUndefined();
    expect(cleaned.PNPM_PACKAGE_NAME).toBeUndefined();
    expect(cleaned.npm_package_version).toBeUndefined();
  });
});
