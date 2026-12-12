import express from "express";
import type { NextFunction, Request, Response } from "express";
import type { DatabaseSync } from "node:sqlite";
import { issueAuthToken } from "./auth/authTokens.ts";
import { loginUser } from "./auth/loginUser.ts";
import { registerUser } from "./auth/registerUser.ts";

function readCredentials(body: unknown): { email: string; password: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const { email, password } = body as Record<string, unknown>;
  if (
    typeof email !== "string" || email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" || password.length === 0 || password.length > 1024
  ) {
    return null;
  }
  return { email, password };
}

export function createApp(db: DatabaseSync) {
  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.post("/api/auth/register", function (request, response) {
    const credentials = readCredentials(request.body);
    if (!credentials) {
      response.status(400).json({ error: "A valid email and password are required" });
      return;
    }

    try {
      response.status(201).json(registerUser(db, credentials));
    } catch (error) {
      if (error instanceof Error && error.message === "User with this email already exists") {
        response.status(409).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  app.post("/api/auth/login", function (request, response) {
    const credentials = readCredentials(request.body);
    if (!credentials) {
      response.status(400).json({ error: "A valid email and password are required" });
      return;
    }

    try {
      const user = loginUser(db, credentials);
      const token = issueAuthToken(db, user.id);
      response.set("Cache-Control", "no-store").json({ token, user });
    } catch (error) {
      if (error instanceof Error && error.message === "Invalid email or password") {
        response.status(401).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  app.use(function (error: unknown, _request: Request, response: Response, next: NextFunction) {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof Error && "status" in error) {
      if (error.status === 400) {
        response.status(400).json({ error: "Invalid JSON request body" });
        return;
      }
      if (error.status === 413) {
        response.status(413).json({ error: "Request body is too large" });
        return;
      }
    }
    response.status(500).json({ error: "Internal server error" });
  });

  return app;
}
