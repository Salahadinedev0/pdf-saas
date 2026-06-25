import { AsyncLocalStorage } from "node:async_hooks";
import pino from "pino";
import crypto from "node:crypto";

// AsyncLocalStorage to maintain X-Request-ID context without variable threading
export const requestContextStore = new AsyncLocalStorage<{ requestId: string }>();

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "ip",
      "ipAddress",
      "content",
      "file",
      "email",
      "password",
      "fileContent",
      "body.content",
      "req.headers.authorization",
      "req.headers.cookie"
    ],
    censor: "[REDACTED]",
    remove: false
  },
  transport: process.env.NODE_ENV !== "production" ? {
    target: "pino-pretty",
    options: {
      colorize: true,
      ignore: "pid,hostname"
    }
  } : undefined
});

/**
 * Executes a function within a tracking request context context.
 * Automatically resolves or generates a requestId and binds it to context-aware logging.
 */
export function withRequestContext<T>(req: any, fn: () => T): T {
  const requestId = req?.id || req?.headers?.["x-request-id"] || crypto.randomUUID();
  return requestContextStore.run({ requestId }, fn);
}

/**
 * Access safe contextualized loggers carrying the active trace ID.
 */
export const log = {
  info(arg1: any, arg2?: string): void {
    const context = requestContextStore.getStore();
    const requestId = context?.requestId;
    if (typeof arg1 === "string") {
      logger.info({ requestId }, arg1);
    } else {
      logger.info({ ...arg1, requestId }, arg2 || "");
    }
  },

  warn(arg1: any, arg2?: string): void {
    const context = requestContextStore.getStore();
    const requestId = context?.requestId;
    if (typeof arg1 === "string") {
      logger.warn({ requestId }, arg1);
    } else {
      logger.warn({ ...arg1, requestId }, arg2 || "");
    }
  },

  error(arg1: any, arg2?: string): void {
    const context = requestContextStore.getStore();
    const requestId = context?.requestId;
    if (typeof arg1 === "string") {
      logger.error({ requestId }, arg1);
    } else {
      logger.error({ ...arg1, requestId }, arg2 || "");
    }
  },

  debug(arg1: any, arg2?: string): void {
    const context = requestContextStore.getStore();
    const requestId = context?.requestId;
    if (typeof arg1 === "string") {
      logger.debug({ requestId }, arg1);
    } else {
      logger.debug({ ...arg1, requestId }, arg2 || "");
    }
  }
};
