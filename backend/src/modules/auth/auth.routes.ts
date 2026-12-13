import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  forgotPasswordController,
  googleLoginController,
  loginController,
  loginHistoryController,
  meController,
  registerController,
  resetPasswordController,
  verifyPinController,
} from "./auth.controller.js";

const AUTH_STRICT_RATE_LIMIT = {
  max: 5,
  timeWindow: "15 minutes",
};

export async function authRoutes(app: FastifyInstance) {
  app.post("/login", loginController);
  app.post(
    "/register",
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    registerController
  );
  app.post(
    "/google",
    { config: { rateLimit: AUTH_STRICT_RATE_LIMIT } },
    googleLoginController
  );
  app.post(
    "/forgot-password",
    { config: { rateLimit: AUTH_STRICT_RATE_LIMIT } },
    forgotPasswordController
  );
  app.post(
    "/reset-password",
    { config: { rateLimit: AUTH_STRICT_RATE_LIMIT } },
    resetPasswordController
  );
  app.get("/me", { preHandler: [authenticate] }, meController);
  app.get("/login-history", { preHandler: [authenticate] }, loginHistoryController);
  app.post("/verify-pin", { preHandler: [authenticate] }, verifyPinController);
}
