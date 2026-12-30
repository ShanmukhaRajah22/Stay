import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Request, RequestHandler, Response } from "express";
import type { createAuth } from "./auth.ts";

export type CheckAuthLimit = (key: string) => Promise<{ success: boolean; reset: number }>;

export function createAccountController(auth: ReturnType<typeof createAuth>, checkAuthLimit: CheckAuthLimit) {
  const handleAuth = toNodeHandler(auth);

  async function readAccount(request: Request) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    return session?.user;
  }

  async function requireAccount(request: Request, response: Response) {
    response.set("Cache-Control", "no-store");
    const account = await readAccount(request);
    if (!account) {
      response.status(401).json({ message: "Sign in to continue." });
    }
    return account;
  }

  const requireSiteAdmin: RequestHandler = async (request, response, next) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    if (account.role !== "site-admin") {
      response.status(403).json({ message: "Site Admin access is required." });
      return;
    }
    next();
  };

  const session: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    const { name, email, role } = account;
    response.json({ name, email, role });
  };

  const rateLimit: RequestHandler = async (request, response, next) => {
    try {
      const limit = await checkAuthLimit(request.ip ?? "unknown");
      if (!limit.success) {
        response.set("Retry-After", String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))));
        response.status(429).json({ message: "Too many attempts. Please try again shortly." });
        return;
      }
      next();
    } catch {
      console.error("The account rate limiter is unavailable.");
      response.status(503).json({ message: "Accounts are temporarily unavailable. Please try again shortly." });
    }
  };

  return { handleAuth, readAccount, requireAccount, requireSiteAdmin, session, rateLimit };
}
