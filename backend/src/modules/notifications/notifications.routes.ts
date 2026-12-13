import { FastifyInstance } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  listNotificationsController,
  readAllNotificationsController,
  readNotificationController,
} from "./notifications.controller.js";

export async function notificationsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  app.get("/", listNotificationsController);
  app.patch<{ Params: { id: string } }>("/:id/read", readNotificationController);
  app.post("/read-all", readAllNotificationsController);
}
