import { x25519 } from "@noble/curves/ed25519.js";
import { chacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";

const PROTOCOL_INFO = new TextEncoder().encode("pic-mobile-e2ee-v1");

export interface Keypair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
  publicKeyB64: string;
  secretKeyB64: string;
}

export interface SecureHandshakeHello {
  type: "e2ee.hello";
  clientEphemeralPubB64: string;
}

export interface SecureHandshakeReady {
  type: "e2ee.ready";
  serverEphemeralPubB64: string;
}

export interface EncryptedEnvelope {
  type: "e2ee.data";
  seq: number;
  ciphertextB64: string;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateKeypair(): Keypair {
  const { secretKey, publicKey } = x25519.keygen();
  return {
    publicKey,
    secretKey,
    publicKeyB64: bytesToBase64(publicKey),
    secretKeyB64: bytesToBase64(secretKey),
  };
}

function encodeNonce(counter: number): Uint8Array {
  if (!Number.isSafeInteger(counter) || counter < 0) {
    throw new Error(`Invalid monotonic nonce counter: ${counter}`);
  }
  const nonce = new Uint8Array(12);
  const view = new DataView(nonce.buffer);
  // First 4 bytes zero; trailing 8 bytes big-endian monotonic counter (ChaCha20-Poly1305 IETF 96-bit nonce)
  view.setUint32(4, Math.floor(counter / 0x1_0000_0000), false);
  view.setUint32(8, counter >>> 0, false);
  return nonce;
}

function deriveSessionKeys(
  sharedStaticEphemeral: Uint8Array,
  sharedEphemeralEphemeral: Uint8Array,
  transcript: Uint8Array,
): { c2sKey: Uint8Array; s2cKey: Uint8Array } {
  const ikm = new Uint8Array(sharedStaticEphemeral.length + sharedEphemeralEphemeral.length);
  ikm.set(sharedStaticEphemeral, 0);
  ikm.set(sharedEphemeralEphemeral, sharedStaticEphemeral.length);
  const salt = sha256(transcript);
  const okm = hkdf(sha256, ikm, salt, PROTOCOL_INFO, 64);
  return {
    c2sKey: okm.slice(0, 32),
    s2cKey: okm.slice(32, 64),
  };
}

function concatTranscript(
  serverStaticPub: Uint8Array,
  clientEphPub: Uint8Array,
  serverEphPub: Uint8Array,
): Uint8Array {
  const out = new Uint8Array(serverStaticPub.length + clientEphPub.length + serverEphPub.length);
  out.set(serverStaticPub, 0);
  out.set(clientEphPub, serverStaticPub.length);
  out.set(serverEphPub, serverStaticPub.length + clientEphPub.length);
  return out;
}

export class SecureChannel {
  private sendCounter = 0;
  private recvCounter = 0;
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  constructor(
    private readonly sendKey: Uint8Array,
    private readonly recvKey: Uint8Array,
  ) {}

  encrypt(plaintext: string): EncryptedEnvelope {
    const seq = this.sendCounter;
    this.sendCounter += 1;
    const nonce = encodeNonce(seq);
    const cipher = chacha20poly1305(this.sendKey, nonce);
    const sealed = cipher.encrypt(this.encoder.encode(plaintext));
    return {
      type: "e2ee.data",
      seq,
      ciphertextB64: bytesToBase64(sealed),
    };
  }

  decrypt(envelope: EncryptedEnvelope): string {
    if (envelope.seq !== this.recvCounter) {
      throw new Error(
        `Unexpected E2EE sequence number: expected ${this.recvCounter}, got ${envelope.seq}`,
      );
    }
    this.recvCounter += 1;
    const nonce = encodeNonce(envelope.seq);
    const cipher = chacha20poly1305(this.recvKey, nonce);
    const opened = cipher.decrypt(base64ToBytes(envelope.ciphertextB64));
    return this.decoder.decode(opened);
  }
}

export function createClientHandshake(serverStaticPubB64: string): {
  hello: SecureHandshakeHello;
  complete(ready: SecureHandshakeReady): SecureChannel;
} {
  const serverStaticPub = base64ToBytes(serverStaticPubB64);
  const clientEph = generateKeypair();
  const esShared = x25519.getSharedSecret(clientEph.secretKey, serverStaticPub);

  return {
    hello: {
      type: "e2ee.hello",
      clientEphemeralPubB64: clientEph.publicKeyB64,
    },
    complete(ready: SecureHandshakeReady): SecureChannel {
      const serverEphPub = base64ToBytes(ready.serverEphemeralPubB64);
      const eeShared = x25519.getSharedSecret(clientEph.secretKey, serverEphPub);
      const transcript = concatTranscript(serverStaticPub, clientEph.publicKey, serverEphPub);
      const { c2sKey, s2cKey } = deriveSessionKeys(esShared, eeShared, transcript);
      return new SecureChannel(c2sKey, s2cKey);
    },
  };
}

export function acceptClientHandshake(
  serverStaticKeypair: Keypair,
  hello: SecureHandshakeHello,
): {
  ready: SecureHandshakeReady;
  channel: SecureChannel;
} {
  const clientEphPub = base64ToBytes(hello.clientEphemeralPubB64);
  const serverEph = generateKeypair();
  const esShared = x25519.getSharedSecret(serverStaticKeypair.secretKey, clientEphPub);
  const eeShared = x25519.getSharedSecret(serverEph.secretKey, clientEphPub);
  const transcript = concatTranscript(
    serverStaticKeypair.publicKey,
    clientEphPub,
    serverEph.publicKey,
  );
  const { c2sKey, s2cKey } = deriveSessionKeys(esShared, eeShared, transcript);
  return {
    ready: {
      type: "e2ee.ready",
      serverEphemeralPubB64: serverEph.publicKeyB64,
    },
    channel: new SecureChannel(s2cKey, c2sKey),
  };
}
