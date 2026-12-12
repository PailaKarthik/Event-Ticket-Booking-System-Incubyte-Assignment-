import type { RequestHandler } from "express";
import type { DatabaseSync } from "node:sqlite";
import { verifyAuthToken } from "./authTokens.ts";

export function requireAuth(db: DatabaseSync): RequestHandler {
  return function (request, response, next) {
    const header = request.get("Authorization") ?? "";
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(header)?.[1];
    const user = token ? verifyAuthToken(db, token) : null;
    if (!user) {
      response.set("WWW-Authenticate", "Bearer").status(401).json({ error: "Authentication required" });
      return;
    }
    response.locals.auth = user;
    next();
  };
}

export const requireAdmin: RequestHandler = function (_request, response, next) {
  if (response.locals.auth?.role !== "admin") {
    response.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
};
