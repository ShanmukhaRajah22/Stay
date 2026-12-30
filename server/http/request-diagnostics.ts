import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { Request, RequestHandler, Response } from "express";
import type { BookingView } from "../../shared/bookings.ts";
import type { EmailFailureReason } from "../integrations/email.ts";

type RequestContext = { requestId: string; method: string; route: string };
type FailureDetails =
  | { event: "request.failed"; status: number }
  | { event: "booking.email.failed"; bookingStatus: BookingView["status"]; reason: EmailFailureReason };
export type RequestFailure = RequestContext & FailureDetails;
type LogEvent = RequestContext & { level: "info" | "warn" | "error" } & (
  | FailureDetails
  | { event: "request.completed" | "request.aborted"; status?: number; durationMs: number }
);
export type RequestLog = LogEvent & { timestamp: string };
export type RecordRequestFailure = (request: Request, response: Response, failure: FailureDetails) => void;
export type DiagnosticSinks = {
  writeLog?: (record: RequestLog) => void;
  reportError?: (failure: RequestFailure) => void;
};

const requestIdHeader = "X-Request-Id";
const knownMethods = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
const apiRoots = ["/api/admin/listings", "/api/auth", "/api/bookings", "/api/listings", "/api/search"];

function routeLabel(request: Request) {
  // Use registered templates only. A raw path can contain IDs, tokens, or arbitrary text.
  const template: unknown = request.route?.path;
  if (typeof template === "string" && template.startsWith("/api/")) return template;
  const path = request.originalUrl.split("?", 1)[0];
  if (Array.isArray(template) && template.includes(path)) return path;
  const root = apiRoots.find((route) => path === route || path.startsWith(`${route}/`));
  if (root) return typeof template === "string" && template !== "/" ? `${root}${template}` : root;
  return path === "/api" || path.startsWith("/api/") ? "unmatched-api" : "web";
}

export function writeStructuredLog(record: RequestLog) {
  const line = JSON.stringify(record);
  if (record.level === "error") console.error(line);
  else console.log(line);
}

export function createRequestDiagnostics({ writeLog, reportError }: DiagnosticSinks = {}) {
  const requestIds = new WeakMap<Response, string>();
  const reportedRequests = new WeakSet<Response>();

  function context(request: Request, response: Response): RequestContext {
    return {
      requestId: requestIds.get(response) ?? "untracked",
      method: knownMethods.has(request.method) ? request.method : "OTHER",
      route: routeLabel(request),
    };
  }

  function write(record: LogEvent) {
    try {
      writeLog?.({ timestamp: new Date().toISOString(), ...record });
    } catch {
      // A diagnostic sink cannot change the result of a request.
    }
  }

  const recordFailure: RecordRequestFailure = (request, response, failure) => {
    if (failure.event === "request.failed") reportedRequests.add(response);
    const incident = { ...context(request, response), ...failure };
    write({ ...incident, level: "error" });
    try {
      reportError?.(incident);
    } catch {
      // The structured log above remains available if the reporting service fails.
    }
  };

  const observe: RequestHandler = (request, response, next) => {
    const started = performance.now();
    const id = randomUUID();
    requestIds.set(response, id);
    response.set(requestIdHeader, id);

    response.once("finish", () => {
      const status = response.statusCode;
      if (status >= 500 && !reportedRequests.has(response)) {
        recordFailure(request, response, { event: "request.failed", status });
      }
      write({
        ...context(request, response), event: "request.completed", status,
        durationMs: Math.round(performance.now() - started),
        level: status >= 500 ? "error" : status >= 400 ? "warn" : "info",
      });
    });
    response.once("close", () => {
      if (response.writableFinished) return;
      write({
        ...context(request, response), event: "request.aborted", level: "warn",
        status: response.headersSent ? response.statusCode : undefined,
        durationMs: Math.round(performance.now() - started),
      });
    });
    next();
  };

  return { observe, recordFailure };
}
