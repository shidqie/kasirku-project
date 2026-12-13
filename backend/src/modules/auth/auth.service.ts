import crypto from "node:crypto";
import { Prisma, Role, StatusAkun } from "@prisma/client";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../config/env.js";
import { prisma } from "../../shared/db.js";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "../../shared/errors.js";
import { sendPasswordResetEmail } from "../../shared/mail.js";
import { LoginInput, RegisterInput } from "./auth.schema.js";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const BCRYPT_ROUNDS = 10;
const googleClient = new OAuth2Client();

/* Hash palsu: dipakai agar waktu respons login tetap sama
   baik email-nya terdaftar maupun tidak (anti user-enumeration) */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "kasirku-dummy-password",
  BCRYPT_ROUNDS
);

/* Hak akses default akun kasir baru (dipakai register biasa dan Google) */
const DEFAULT_KASIR_PERMISSIONS = [
  "pos:create",
  "piutang:read",
  "piutang:pay",
  "produk:read",
];

const DEFAULT_OWNER_PERMISSIONS = ["*"];

function permissionsForRole(role: Role): string[] {
  return role === Role.OWNER ? DEFAULT_OWNER_PERMISSIONS : DEFAULT_KASIR_PERMISSIONS;
}

/* ---------- Konfigurasi opsional login Google ----------
   GOOGLE_AUTO_REGISTER=false      → Google hanya boleh untuk email yang sudah terdaftar
   GOOGLE_ALLOWED_DOMAINS=a.com,b.id → batasi pendaftaran/login Google ke domain tertentu */
function googleAutoRegisterEnabled(): boolean {
  return process.env.GOOGLE_AUTO_REGISTER !== "false";
}

function allowedGoogleDomains(): string[] {
  return (process.env.GOOGLE_ALLOWED_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/* ---------- Util ---------- */
export function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function timingSafeHashEquals(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeName(raw: string | undefined, email: string): string {
  const cleaned = (raw ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || email.split("@")[0]).slice(0, 100);
}

function toSessionUser(user: {
  id: string;
  email: string;
  nama: string;
  role: Role;
  status: StatusAkun;
  permissions: string[];
  tokenVersion: number;
}) {
  return {
    id: user.id,
    email: user.email,
    nama: user.nama,
    role: user.role,
    status: user.status,
    permissions: user.permissions,
    tokenVersion: user.tokenVersion,
  };
}

/** Error status akun dengan alasan penolakan (jika ada) agar bisa ditampilkan di UI. */
function accountStatusError(user: {
  status: StatusAkun;
  rejectionReason: string | null;
}): AppError | null {
  if (user.status === StatusAkun.PENDING) {
    return new AppError(
      "Akun Anda masih menunggu verifikasi admin.",
      403,
      "PENDING"
    );
  }
  if (user.status === StatusAkun.REJECTED) {
    return new AppError(
      "Pendaftaran Anda ditolak.",
      403,
      "REJECTED",
      { reason: user.rejectionReason }
    );
  }
  if (user.status === StatusAkun.SUSPENDED) {
    return new AppError(
      "Akun Anda dinonaktifkan. Hubungi admin.",
      403,
      "SUSPENDED"
    );
  }
  return null;
}

/** Buat notifikasi pendaftaran untuk setiap admin aktif. */
async function notifyAdmins(
  tx: Prisma.TransactionClient,
  pendaftar: { id: string; nama: string; role: string }
): Promise<void> {
  const admins = await tx.user.findMany({
    where: {
      role: Role.ADMIN,
      status: StatusAkun.ACTIVE,
      aktif: true,
    },
    select: { id: true },
  });

  if (admins.length === 0) return;

  await tx.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: "new_registration",
      message: `${pendaftar.nama} (${pendaftar.role}) mendaftar, menunggu verifikasi`,
      relatedUserId: pendaftar.id,
    })),
  });
}

/* ---------- Login & register email/username + password/PIN ---------- */
export async function validateUserCredentials(input: LoginInput) {
  const rawIdentifier = (input.identifier ?? input.email ?? "").toLowerCase().trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: rawIdentifier },
        { username: rawIdentifier },
      ],
    },
  });

  // Selalu jalankan bcrypt.compare, walau user tidak ada, agar waktu respons seragam
  const passwordValid = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH
  );
  const pinValid = user?.pinOwnerHash
    ? await bcrypt.compare(input.password, user.pinOwnerHash)
    : false;

  // Password/PIN salah selalu 401; status akun tidak dibocorkan sebelum kredensial benar.
  if (!user || (!passwordValid && !pinValid)) {
    throw new UnauthorizedError("Email/username atau password/PIN salah");
  }

  if (!user.aktif) {
    throw new AppError(
      "Akun Anda dinonaktifkan. Hubungi admin.",
      403,
      "SUSPENDED"
    );
  }

  const statusError = accountStatusError(user);
  if (statusError || user.status !== StatusAkun.ACTIVE) {
    throw statusError ?? new ForbiddenError("Akun belum dapat digunakan.");
  }

  return toSessionUser(user);
}

/**
 * Registrasi publik. Akun baru selalu PENDING dan tidak langsung mendapat token.
 * Email berstatus REJECTED boleh mendaftar ulang dan dikembalikan ke PENDING.
 */
export async function registerUser(input: RegisterInput) {
  const email = input.email.toLowerCase().trim();
  const role = input.role === "owner" ? Role.OWNER : Role.KASIR;
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing && existing.status !== StatusAkun.REJECTED) {
    throw new ConflictError("Email sudah terdaftar");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      let user;

      if (existing) {
        // Hanya akun REJECTED yang boleh didaftarkan ulang. Filter status di
        // query membuat dua request bersamaan tidak bisa sama-sama menang.
        const updated = await tx.user.updateMany({
          where: { id: existing.id, status: StatusAkun.REJECTED },
          data: {
            nama: input.nama.trim(),
            passwordHash,
            role,
            status: StatusAkun.PENDING,
            rejectionReason: null,
            verifiedBy: null,
            verifiedAt: null,
            aktif: true,
            permissions: permissionsForRole(role),
            // Cabut sesi lama (jika ada) saat mendaftar ulang.
            tokenVersion: { increment: 1 },
          },
        });

        if (updated.count !== 1) {
          throw new ConflictError("Email sudah terdaftar");
        }

        user = await tx.user.findUniqueOrThrow({ where: { id: existing.id } });
      } else {
        user = await tx.user.create({
          data: {
            nama: input.nama.trim(),
            email,
            passwordHash,
            role,
            status: StatusAkun.PENDING,
            permissions: permissionsForRole(role),
          },
        });
      }

      await notifyAdmins(tx, {
        id: user.id,
        nama: user.nama,
        role: input.role,
      });

      return {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        status: user.status,
      };
    });
  } catch (e) {
    // Dua pendaftaran bersamaan dengan email yang sama
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ConflictError("Email sudah terdaftar");
    }
    throw e;
  }
}

/* ---------- Google ---------- */
export async function verifyGoogleIdToken(idToken: string) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError(
      "Login Google belum dikonfigurasi di server.",
      503,
      "GOOGLE_AUTH_NOT_CONFIGURED"
    );
  }

  try {
    // Memeriksa tanda tangan, masa berlaku, issuer, dan audience (Client ID kita)
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
    return ticket.getPayload() ?? null;
  } catch {
    throw new UnauthorizedError("Token Google tidak valid.");
  }
}

export async function loginWithGoogle(idToken: string) {
  const payload = await verifyGoogleIdToken(idToken);
  if (!payload || payload.email_verified !== true || !payload.email || !payload.sub) {
    throw new UnauthorizedError("Email Google belum terverifikasi.");
  }

  const email = payload.email.toLowerCase().trim();
  const googleSub = payload.sub;

  // Batasi domain jika dikonfigurasi
  const domains = allowedGoogleDomains();
  if (domains.length > 0) {
    const domain = email.split("@")[1] ?? "";
    if (!domains.includes(domain)) {
      throw new ForbiddenError("Domain email ini tidak diizinkan.");
    }
  }

  // 1. Cari berdasarkan googleSub (paling andal), lalu berdasarkan email
  let user =
    (await prisma.user.findFirst({ where: { googleSub } })) ??
    (await prisma.user.findUnique({ where: { email } }));

  // 2. Belum ada: buat akun baru (hak akses sama dengan registerUser)
  if (!user) {
    if (!googleAutoRegisterEnabled()) {
      throw new ForbiddenError("Akun Google ini belum terdaftar di toko.");
    }

    // Password acak yang tidak diketahui siapa pun.
    // Pengguna bisa membuat password sendiri lewat "Lupa password".
    const passwordHash = await bcrypt.hash(
      crypto.randomBytes(32).toString("hex"),
      BCRYPT_ROUNDS
    );

    try {
      const created = await prisma.user.create({
        data: {
          nama: sanitizeName(payload.name, email),
          email,
          passwordHash,
          googleSub,
          role: Role.KASIR,
          // Login Google bukan registrasi publik, jadi akun langsung aktif.
          status: StatusAkun.ACTIVE,
          permissions: DEFAULT_KASIR_PERMISSIONS,
        },
      });
      return { user: toSessionUser(created), isNew: true };
    } catch (e) {
      // Dua request bersamaan: yang kedua kena unique constraint, ambil user yang sudah dibuat
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        user =
          (await prisma.user.findFirst({ where: { googleSub } })) ??
          (await prisma.user.findUnique({ where: { email } }));
      }
      if (!user) throw e;
    }
  }

  // 3. User sudah ada: cek status dan kecocokan akun Google
  if (!user.aktif) {
    throw new AppError(
      "Akun Anda dinonaktifkan. Hubungi admin.",
      403,
      "SUSPENDED"
    );
  }
  const statusError = accountStatusError(user);
  if (statusError || user.status !== StatusAkun.ACTIVE) {
    throw statusError ?? new ForbiddenError("Akun belum dapat digunakan.");
  }
  if (user.googleSub && user.googleSub !== googleSub) {
    throw new ForbiddenError("Akun Google tidak cocok dengan akun terdaftar.");
  }

  // Penautan pertama: cabut semua sesi lama (tokenVersion naik) sebagai
  // pengaman jika akun ini sebelumnya didaftarkan pihak lain dengan email yang sama
  if (!user.googleSub) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { googleSub, tokenVersion: { increment: 1 } },
    });
  }

  return { user: toSessionUser(user), isNew: false };
}

/* ---------- Lupa & reset password ---------- */
export async function requestPasswordReset(rawEmail: string): Promise<void> {
  const email = rawEmail.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, aktif: true, status: true },
  });

  // Operasi kriptografis tetap dijalankan agar waktu respons lebih seragam
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);

  if (!user || !user.aktif || user.status !== StatusAkun.ACTIVE) {
    return;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    // Hapus token lama milik user ini dan token kedaluwarsa milik siapa pun
    await tx.passwordResetToken.deleteMany({
      where: { OR: [{ userId: user.id }, { expiresAt: { lt: now } }] },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  const baseUrl = env.APP_URL.replace(/\/$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

  // Kegagalan kirim email tidak boleh terlihat dari luar, karena respons
  // berbeda antara email terdaftar dan tidak terdaftar akan membocorkan data
  try {
    await sendPasswordResetEmail(user.email, resetUrl);
  } catch {
    console.error("Gagal mengirim email reset password.");
  }
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string
): Promise<void> {
  const incomingHash = hashResetToken(rawToken);
  const now = new Date();

  const invalid = () =>
    new AppError(
      "Link tidak valid atau sudah kedaluwarsa.",
      400,
      "INVALID_RESET_TOKEN"
    );

  const record = await prisma.passwordResetToken.findFirst({
    where: {
      tokenHash: incomingHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
  });

  if (!record || !timingSafeHashEquals(record.tokenHash, incomingHash)) {
    throw invalid();
  }

  const owner = await prisma.user.findUnique({
    where: { id: record.userId },
    select: { aktif: true, status: true },
  });
  if (!owner || !owner.aktif || owner.status !== StatusAkun.ACTIVE) {
    throw invalid();
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    // "Klaim" token secara atomik: hanya satu request yang bisa berhasil,
    // sehingga token tidak bisa dipakai dua kali walau dikirim bersamaan
    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        userId: record.userId,
        tokenHash: incomingHash,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw invalid();
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    // Token lain milik user ini ikut hangus
    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    });
  });
}