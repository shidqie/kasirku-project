import { z } from "zod";

export const registrationStatusSchema = z
  .enum(["pending", "active", "rejected", "suspended"])
  .default("pending");

export const listRegistrationsQuerySchema = z.object({
  status: registrationStatusSchema,
});

export const rejectRegistrationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Alasan penolakan minimal 5 karakter")
    .max(500, "Alasan penolakan maksimal 500 karakter"),
});

export type ListRegistrationsQuery = z.infer<
  typeof listRegistrationsQuerySchema
>;
export type RejectRegistrationInput = z.infer<
  typeof rejectRegistrationSchema
>;
