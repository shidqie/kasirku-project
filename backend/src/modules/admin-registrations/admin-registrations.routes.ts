import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeRole } from "../../middleware/authorize-role.js";
import {
  approveRegistrationController,
  detailRegistrationController,
  listRegistrationsController,
  rejectRegistrationController,
} from "./admin-registrations.controller.js";

export async function adminRegistrationsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", authorizeRole("ADMIN"));

  app.get("/", listRegistrationsController);
  app.get<{ Params: { id: string } }>("/:id", detailRegistrationController);
  app.post<{ Params: { id: string } }>(
    "/:id/approve",
    approveRegistrationController
  );
  app.post<{ Params: { id: string } }>(
    "/:id/reject",
    rejectRegistrationController
  );
}
