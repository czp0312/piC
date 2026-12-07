import os from "node:os";
import QRCode from "qrcode";
import {
  encodePairingOffer,
  type ConnectedClientInfo,
  type MobilePairingStatus,
  type PairingOfferV1,
} from "@pic/protocol";
import type { ConfigStore } from "../config-store.js";

/**
 * Future outbound relay transport interface so mobile clients behind NAT can connect
 * via a zero-knowledge relay without modifying the core RPC router.
 */
export interface RelayTransportBridge {
  connect(relayUrl: string, serverId: string): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}

export function getLanIpv4Addresses(): string[] {
  const ifaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === "IPv4" && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

export class MobilePairingService {
  private clients = new Map<string, ConnectedClientInfo & { disconnectFn?: () => void }>();

  constructor(
    private readonly store: ConfigStore,
    private readonly getListeningPort: () => number,
  ) {}

  registerClient(
    info: ConnectedClientInfo,
    disconnectFn: () => void,
  ): void {
    this.clients.set(info.clientId, { ...info, disconnectFn });
  }

  touchClient(clientId: string): void {
    const existing = this.clients.get(clientId);
    if (existing) {
      existing.lastSeenAt = new Date().toISOString();
    }
  }

  unregisterClient(clientId: string): void {
    this.clients.delete(clientId);
  }

  listClients(): ConnectedClientInfo[] {
    return Array.from(this.clients.values()).map(({ disconnectFn: _d, ...rest }) => rest);
  }

  disconnectClient(clientId: string): boolean {
    const entry = this.clients.get(clientId);
    if (!entry) return false;
    entry.disconnectFn?.();
    this.clients.delete(clientId);
    return true;
  }

  async getPairingStatus(): Promise<MobilePairingStatus> {
    const identity = this.store.getOrCreateIdentity();
    const settings = this.store.getAppSettings();
    const port = this.getListeningPort() || settings.mobileAccess.port;
    const lanIps = getLanIpv4Addresses();

    const offer: PairingOfferV1 = {
      v: 1,
      serverId: identity.serverId,
      serverName: os.hostname(),
      daemonPublicKeyB64: identity.publicKeyB64,
      endpoints: {
        local: `ws://127.0.0.1:${port}/ws`,
        lan: lanIps.map((ip) => `ws://${ip}:${port}/ws`),
        ...(settings.mobileAccess.relayUrl.trim()
          ? {
              relay: {
                url: settings.mobileAccess.relayUrl.trim(),
                useTls: settings.mobileAccess.relayUrl.trim().startsWith("wss://"),
              },
            }
          : {}),
      },
      minimumSecurityMode: "protected",
      authRequired: settings.mobileAccess.requirePassword || settings.mobileAccess.hasPassword,
    };

    const offerUri = encodePairingOffer(offer);
    const qrDataUrl = await QRCode.toDataURL(offerUri, {
      margin: 1,
      width: 240,
      color: {
        dark: "#161616",
        light: "#ffffff",
      },
    });

    return {
      offer,
      offerUri,
      qrDataUrl,
      clients: this.listClients(),
    };
  }
}
