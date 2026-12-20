import { apiFetch } from "@/lib/api-client";

export type SetPinPayload = {
  password: string;
  pinBaru: string;
  pinKonfirmasi: string;
};

export type ChangePasswordPayload = {
  passwordLama: string;
  passwordBaru: string;
  passwordKonfirmasi: string;
};

export type PinStatus = { canManage: boolean; configured: boolean };

export function setPinApi(payload: SetPinPayload) {
  return apiFetch<unknown>("/auth/set-pin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function changePasswordApi(payload: ChangePasswordPayload) {
  return apiFetch<unknown>("/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
