import { describe, expect, it } from "vitest";
import { JsonlBufferDecoder, PiRpcProcess } from "./jsonl-rpc.js";

describe("JsonlBufferDecoder", () => {
  it("splits strictly on LF and ignores U+2028/U+2029 inside JSON strings", () => {
    const decoder = new JsonlBufferDecoder();
    const record1 = JSON.stringify({ text: "hello\u2028world\u2029!" });
    const record2 = JSON.stringify({ emoji: "🐟中文测试" });
    const payload = Buffer.from(`${record1}\r\n${record2}\n`, "utf8");

    // Feed byte-by-byte across multi-byte UTF-8 characters to ensure safe decoding
    const lines: string[] = [];
    for (let i = 0; i < payload.length; i += 3) {
      lines.push(...decoder.push(payload.subarray(i, i + 3)));
    }
    lines.push(...decoder.flush());

    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toEqual({ text: "hello\u2028world\u2029!" });
    expect(JSON.parse(lines[1]!)).toEqual({ emoji: "🐟中文测试" });
  });
});

describe("PiRpcProcess", () => {
  it("includes captured stderr diagnostics when child process exits with code=1", async () => {
    const rpc = new PiRpcProcess({
      command: process.execPath,
      args: ["-e", "process.stderr.write('Stored session working directory does not exist\\n'); process.exit(1);"],
    });
    rpc.start();
    await expect(rpc.getState()).rejects.toThrow(/Stored session working directory does not exist/);
  });
});
