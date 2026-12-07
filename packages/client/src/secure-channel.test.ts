import { describe, expect, it } from "vitest";
import {
  acceptClientHandshake,
  createClientHandshake,
  generateKeypair,
} from "./secure-channel.js";

describe("@pic/client secure-channel", () => {
  it("completes X25519 handshake and round-trips encrypted frames", () => {
    const serverStatic = generateKeypair();
    const clientHs = createClientHandshake(serverStatic.publicKeyB64);
    const { ready, channel: serverChannel } = acceptClientHandshake(serverStatic, clientHs.hello);
    const clientChannel = clientHs.complete(ready);

    const enc1 = clientChannel.encrypt("hello daemon from mobile");
    expect(enc1.seq).toBe(0);
    expect(serverChannel.decrypt(enc1)).toBe("hello daemon from mobile");

    const enc2 = serverChannel.encrypt(JSON.stringify({ type: "pong", ok: true }));
    expect(enc2.seq).toBe(0);
    expect(clientChannel.decrypt(enc2)).toBe('{"type":"pong","ok":true}');

    const enc3 = clientChannel.encrypt("second message");
    expect(enc3.seq).toBe(1);
    expect(serverChannel.decrypt(enc3)).toBe("second message");
  });

  it("rejects out-of-order replay and tampered ciphertext", () => {
    const serverStatic = generateKeypair();
    const clientHs = createClientHandshake(serverStatic.publicKeyB64);
    const { ready, channel: serverChannel } = acceptClientHandshake(serverStatic, clientHs.hello);
    const clientChannel = clientHs.complete(ready);

    const enc = clientChannel.encrypt("secret");
    expect(() => serverChannel.decrypt({ ...enc, seq: 1 })).toThrow(/Unexpected E2EE sequence/);

    const tamperedBytes = Buffer.from(enc.ciphertextB64, "base64");
    tamperedBytes[0] = (tamperedBytes[0]! ^ 0xff) & 0xff;
    expect(() =>
      serverChannel.decrypt({ ...enc, ciphertextB64: tamperedBytes.toString("base64") }),
    ).toThrow();
  });
});
