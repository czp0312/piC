import { z } from "zod";
import { PiCliStatusSchema } from "./pi.js";

export const PROTOCOL_VERSION = 1;

export const ClientTypeSchema = z.enum(["desktop", "web", "mobile", "cli"]);
export type ClientType = z.infer<typeof ClientTypeSchema>;

export const ClientHelloSchema = z.looseObject({
  type: z.literal("hello"),
  clientId: z.string().min(1),
  clientType: ClientTypeSchema,
  protocolVersion: z.number().int().positive(),
  capabilities: z.array(z.string()).default([]),
  auth: z
    .object({
      token: z.string().optional(),
      password: z.string().optional(),
    })
    .optional(),
});
export type ClientHello = z.infer<typeof ClientHelloSchema>;

export const ServerHelloOkSchema = z.looseObject({
  type: z.literal("hello.ok"),
  serverId: z.string(),
  version: z.string(),
  protocolVersion: z.number().int().positive(),
  hostname: z.string(),
  platform: z.string(),
  arch: z.string().optional(),
  features: z.record(z.string(), z.boolean()),
  piStatus: PiCliStatusSchema,
});
export type ServerHelloOk = z.infer<typeof ServerHelloOkSchema>;

export const ServerHelloRejectedSchema = z.object({
  type: z.literal("hello.rejected"),
  code: z.string(),
  message: z.string(),
});
export type ServerHelloRejected = z.infer<typeof ServerHelloRejectedSchema>;

export const RpcRequestSchema = z.object({
  type: z.literal("rpc.request"),
  id: z.string().min(1),
  method: z.string().min(1),
  params: z.unknown().optional(),
});
export type RpcRequest = z.infer<typeof RpcRequestSchema>;

export const RpcResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    type: z.literal("rpc.response"),
    id: z.string(),
    ok: z.literal(true),
    data: z.unknown(),
  }),
  z.object({
    type: z.literal("rpc.response"),
    id: z.string(),
    ok: z.literal(false),
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.unknown().optional(),
    }),
  }),
]);
export type RpcResponse = z.infer<typeof RpcResponseSchema>;

export const ServerEventSchema = z.object({
  type: z.literal("event"),
  seq: z.number().int().nonnegative(),
  epoch: z.number().int().nonnegative(),
  topic: z.string(),
  sessionId: z.string().optional(),
  payload: z.unknown(),
});
export type ServerEvent = z.infer<typeof ServerEventSchema>;

export const PingSchema = z.object({
  type: z.literal("ping"),
  ts: z.number(),
});
export type PingMessage = z.infer<typeof PingSchema>;

export const PongSchema = z.object({
  type: z.literal("pong"),
  ts: z.number(),
  serverTs: z.number(),
});
export type PongMessage = z.infer<typeof PongSchema>;

export const InboundEnvelopeSchema = z.union([
  ClientHelloSchema,
  RpcRequestSchema,
  PingSchema,
]);
export type InboundEnvelope = z.infer<typeof InboundEnvelopeSchema>;

export const OutboundEnvelopeSchema = z.union([
  ServerHelloOkSchema,
  ServerHelloRejectedSchema,
  RpcResponseSchema,
  ServerEventSchema,
  PongSchema,
]);
export type OutboundEnvelope = z.infer<typeof OutboundEnvelopeSchema>;
