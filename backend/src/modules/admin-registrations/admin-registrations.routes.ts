import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermissions } from "../../middleware/authorize.js";
import { PERMISSIONS } from "../../shared/permissions.js";
import {
  approveRegistrationController,
  detailRegistrationController,
  listRegistrationsController,
  rejectRegistrationController,
} from "./admin-registrations.controller.js";

export async function adminRegistrationsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get<{ Querystring: { status?: string } }>(
    "/",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaRead)] },
    listRegistrationsController
  );
  app.get<{ Params: { id: string } }>("/:id", { preHandler: [requirePermissions(PERMISSIONS.penggunaRead)] }, detailRegistrationController);
  app.post<{ Params: { id: string } }>(
    "/:id/approve",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaUpdate)] },
    approveRegistrationController
  );
  app.post<{ Params: { id: string } }>(
    "/:id/reject",
    { preHandler: [requirePermissions(PERMISSIONS.penggunaUpdate)] },
    rejectRegistrationController
  );
}
