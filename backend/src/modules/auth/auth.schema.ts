import { z } from "zod";

export const loginSchema = z
  .object({
    email: z.string().trim().min(1).optional(),
    identifier: z.string().trim().min(1).optional(),
    password: z.string().min(4, "Password atau PIN minimal 4 karakter"),
    rememberMe: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.email || data.identifier), {
    message: "Email atau username wajib diisi",
    path: ["email"],
  });

/** Role yang boleh dibuat lewat registrasi publik. Admin tidak termasuk. */
export const registerRoleSchema = z.enum(["kasir", "owner"], {
  error: "Peran harus kasir atau owner",
});

export const registerSchema = z.object({
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(80),
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
  // Default kasir agar klien lama yang tidak mengirim role tetap berjalan.
  role: registerRoleSchema.default("kasir"),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(1, "idToken wajib diisi"),
  rememberMe: z.boolean().optional(),
});

export const verifyEmailSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Kode verifikasi harus 6 digit angka"),
});

export const resendVerificationSchema = z.object({
  email: z.string().email("Format email tidak valid"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Format email tidak valid"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Link tidak valid atau sudah kedaluwarsa."),
  password: z.string().min(8, "Password minimal 8 karakter"),
});

export const verifyPinSchema = z.object({
  pin: z.string().min(4, "PIN minimal 4 digit"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
