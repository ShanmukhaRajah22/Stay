import type { Request, RequestHandler } from "express";
import type { accountRoles } from "../../../shared/account-forms.ts";

export type StayAccount = { id: string; name: string; email: string; role: typeof accountRoles[number] };

export type AccountAuth = {
  verification: "link" | "code";
  handleAuth: RequestHandler;
  readAccount: (request: Request) => Promise<StayAccount | undefined>;
};
