import { defaultStackParser, makeNodeTransport, NodeClient } from "@sentry/node";
import type { RequestFailure } from "../http/request-diagnostics.ts";

export function createSentryReporter(dsn: string, environment: string) {
  // An isolated client receives explicit incident records without request instrumentation.
  const client = new NodeClient({
    dsn, environment, transport: makeNodeTransport, stackParser: defaultStackParser,
    integrations: [], sendClientReports: false,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, hostName: false },
    beforeSend(event) {
      const tags = event.tags ?? {};
      return {
        type: event.type, event_id: event.event_id, timestamp: event.timestamp, environment,
        level: "error", message: event.message, fingerprint: event.fingerprint,
        tags: {
          stay_event: tags.stay_event, method: tags.method, route: tags.route,
          status: tags.status, booking_status: tags.booking_status, reason: tags.reason,
        },
        extra: { requestId: event.extra?.requestId },
      };
    },
  });
  client.init();

  return {
    reportError(failure: RequestFailure) {
      const delivery = failure.event === "booking.email.failed";
      client.captureEvent({
        level: "error",
        message: delivery ? "Booking email delivery failed" : "Stay request failed",
        fingerprint: [failure.event, failure.method, failure.route, failure.reason],
        tags: {
          stay_event: failure.event, method: failure.method, route: failure.route, reason: failure.reason,
          ...(delivery
            ? { booking_status: failure.bookingStatus }
            : { status: String(failure.status) }),
        },
        extra: { requestId: failure.requestId },
      });
    },
    close: () => client.close(2000),
  };
}
