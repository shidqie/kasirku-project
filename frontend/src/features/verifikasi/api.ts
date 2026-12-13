import { apiFetch } from "@/lib/api-client";
import type { Registration, RegistrationStatusFilter } from "./types";

export function listRegistrations(
  status: RegistrationStatusFilter = "pending"
): Promise<Registration[]> {
  return apiFetch<Registration[]>(
    `/admin/registrations?status=${encodeURIComponent(status)}`
  );
}

export function getRegistration(id: string): Promise<Registration> {
  return apiFetch<Registration>(
    `/admin/registrations/${encodeURIComponent(id)}`
  );
}

export function approveRegistration(id: string): Promise<Registration> {
  return apiFetch<Registration>(
    `/admin/registrations/${encodeURIComponent(id)}/approve`,
    { method: "POST" }
  );
}

export function rejectRegistration(
  id: string,
  reason: string
): Promise<Registration> {
  return apiFetch<Registration>(
    `/admin/registrations/${encodeURIComponent(id)}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    }
  );
}
