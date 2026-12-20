import { accountSecurityRoutes } from "./account-security.routes.js";
import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  forgotPasswordController,
  googleLoginController,
  loginController,
  loginHistoryController,
  meController,
  registerController,
  resendVerificationController,
  resetPasswordController,
  verifyEmailController,
  verifyPinController,
} from "./auth.controller.js";

const AUTH_STRICT_RATE_LIMIT = {
  max: 5,
  timeWindow: "15 minutes",
};

const AUTH_LOGIN_RATE_LIMIT = {
  max: 10,
  timeWindow: "15 minutes",
};

export async function authRoutes(app: FastifyInstance) {
  await app.register(accountSecurityRoutes);
  app.post(
    "/login",
    { config: { rateLimit: AUTH_LOGIN_RATE_LIMIT } },
    loginController
  );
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
    "/verify-email",
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    verifyEmailController
  );
  app.post(
    "/resend-verification",
    { config: { rateLimit: AUTH_LOGIN_RATE_LIMIT } },
    resendVerificationController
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
  app.post("/verify-pin", { preHandler: [authenticate], config: { rateLimit: AUTH_STRICT_RATE_LIMIT } }, verifyPinController);
}
