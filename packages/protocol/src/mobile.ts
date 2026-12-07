import { z } from "zod";

export const PairingOfferV1Schema = z.object({
  v: z.literal(1),
  serverId: z.string(),
  serverName: z.string(),
  daemonPublicKeyB64: z.string(),
  endpoints: z.object({
    local: z.string().optional(),
    lan: z.array(z.string()).default([]),
    relay: z
      .object({
        url: z.string(),
        useTls: z.boolean().default(true),
      })
      .optional(),
  }),
  minimumSecurityMode: z.literal("protected").default("protected"),
  authRequired: z.boolean().default(true),
  expiresAt: z.string().optional(),
});
export type PairingOfferV1 = z.infer<typeof PairingOfferV1Schema>;

export const ConnectedClientInfoSchema = z.object({
  clientId: z.string(),
  clientType: z.enum(["desktop", "web", "mobile", "cli"]),
  connectedAt: z.string(),
  lastSeenAt: z.string(),
  remoteAddress: z.string().optional(),
  authenticated: z.boolean(),
});
export type ConnectedClientInfo = z.infer<typeof ConnectedClientInfoSchema>;

export const MobilePairingStatusSchema = z.object({
  offer: PairingOfferV1Schema,
  offerUri: z.string(),
  qrDataUrl: z.string(),
  clients: z.array(ConnectedClientInfoSchema),
});
export type MobilePairingStatus = z.infer<typeof MobilePairingStatusSchema>;

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u: string): string {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodePairingOffer(offer: PairingOfferV1, baseUrl = "pic://connect"): string {
  const payload = toBase64Url(JSON.stringify(offer));
  return `${baseUrl}#offer=${payload}`;
}

export function decodePairingOffer(uriOrFragment: string): PairingOfferV1 {
  const hashIdx = uriOrFragment.indexOf("#offer=");
  const token =
    hashIdx >= 0
      ? uriOrFragment.slice(hashIdx + "#offer=".length)
      : uriOrFragment.replace(/^offer=/, "");
  const parsed = JSON.parse(fromBase64Url(token.trim())) as unknown;
  return PairingOfferV1Schema.parse(parsed);
}
