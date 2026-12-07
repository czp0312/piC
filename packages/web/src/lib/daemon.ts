import { PicClient, WebSocketTransport } from "@pic/client";

let clientPromise: Promise<PicClient> | null = null;
let cachedClient: PicClient | null = null;

export async function getDaemonClient(): Promise<PicClient> {
  if (cachedClient && cachedClient.connectionState === "connected") {
    return cachedClient;
  }
  if (!clientPromise) {
    clientPromise = (async () => {
      let wsUrl: string;
      let token: string | undefined;

      if (typeof window !== "undefined" && window.picDesktop) {
        const info = await window.picDesktop.getDaemonConnectionInfo();
        wsUrl = info.wsUrl;
        token = info.token;
      } else {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        wsUrl = `${proto}//${window.location.host}/ws`;
      }

      const client = new PicClient({
        transport: new WebSocketTransport({ url: wsUrl }),
        clientType: typeof window !== "undefined" && window.picDesktop ? "desktop" : "web",
        auth: token ? { token } : undefined,
        autoReconnect: true,
      });
      cachedClient = client;
      return client;
    })();
  }
  return clientPromise;
}

export function resetDaemonClient(): void {
  if (cachedClient) {
    cachedClient.dispose();
    cachedClient = null;
  }
  clientPromise = null;
}
