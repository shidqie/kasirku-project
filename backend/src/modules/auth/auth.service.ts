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
import {
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationCodeEmail,
} from "../../shared/mail.js";
import { permissionsForRole } from "../../shared/permissions.js";
import { LoginInput, RegisterInput } from "./auth.schema.js";

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
const VERIFICATION_MAX_ATTEMPTS = 5;
const VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000;
const BCRYPT_ROUNDS = 10;
const googleClient = new OAuth2Client();

/* Hash palsu: dipakai agar waktu respons login tetap sama
   baik email-nya terdaftar maupun tidak (anti user-enumeration) */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "kasirku-dummy-password",
  BCRYPT_ROUNDS
);

/* Hak akses diambil dari matriks terpusat di shared/permissions.ts. */

function toSessionUser(user: {
  id: string;
  email: string;
  nama: string;
  role: Role;
  status: StatusAkun;
  tokenVersion: number;
}) {
  return {
    id: user.id,
    email: user.email,
    nama: user.nama,
    role: user.role,
    status: user.status,
    // Selalu pakai izin peran terbaru agar sesi lama tidak membawa izin basi.
    permissions: permissionsForRole(user.role),
    tokenVersion: user.tokenVersion,
  };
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

/** Kode verifikasi 6 digit, selalu berawalan nol bila perlu. */
export function generateVerificationCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function invalidEmailCodeError(): AppError {
  return new AppError(
    "Kode verifikasi tidak valid atau sudah kedaluwarsa.",
    400,
    "INVALID_VERIFICATION_CODE"
  );
}

/** Simpan kode baru (menggantikan kode lama) lalu kirim lewat email. */
async function issueVerificationCode(user: {
  id: string;
  email: string;
}): Promise<void> {
  const code = generateVerificationCode();
  const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + VERIFICATION_CODE_TTL_MS);

  await prisma.emailVerificationToken.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      codeHash,
      expiresAt,
      lastSentAt: now,
      attempts: 0,
    },
    update: {
      codeHash,
      expiresAt,
      lastSentAt: now,
      attempts: 0,
      usedAt: null,
    },
  });

  try {
    await sendVerificationCodeEmail(user.email, code);
  } catch (e) {
    // Kode yang gagal terkirim dihapus agar pengguna bisa langsung mencoba lagi
    // tanpa menunggu jeda 60 detik.
    await prisma.emailVerificationToken
      .deleteMany({ where: { userId: user.id } })
      .catch(() => {});
    throw e;
  }
}

function sanitizeName(raw: string | undefined, email: string): string {
  const cleaned = (raw ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || email.split("@")[0]).slice(0, 100);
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

/**
 * Syarat masuk: akun aktif, email sudah diverifikasi, lalu disetujui admin.
 * Status REJECTED/SUSPENDED diperiksa lebih dulu agar alasannya tetap tampil
 * walau email pendaftar belum diverifikasi.
 */
function assertLoginAllowed(user: {
  aktif: boolean;
  status: StatusAkun;
  emailVerifiedAt: Date | null;
  rejectionReason: string | null;
}) {
  if (!user.aktif) {
    throw new AppError(
      "Akun Anda dinonaktifkan. Hubungi admin.",
      403,
      "SUSPENDED"
    );
  }

  if (user.status === StatusAkun.REJECTED || user.status === StatusAkun.SUSPENDED) {
    throw accountStatusError(user) ?? new ForbiddenError("Akun belum dapat digunakan.");
  }

  if (!user.emailVerifiedAt) {
    throw new AppError(
      "Email belum diverifikasi. Masukkan kode verifikasi yang dikirim ke email Anda.",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }

  if (user.status !== StatusAkun.ACTIVE) {
    throw accountStatusError(user) ?? new ForbiddenError("Akun belum dapat digunakan.");
  }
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

  assertLoginAllowed(user);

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

  let result: {
    id: string;
    nama: string;
    email: string;
    role: Role;
    status: StatusAkun;
  };

  try {
    result = await prisma.$transaction(async (tx) => {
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
            emailVerifiedAt: null,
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
            emailVerifiedAt: null,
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

  // Kegagalan kirim email tidak membatalkan akun: pengguna bisa minta kode
  // baru tanpa mendaftar ulang (menu kirim ulang kode).
  let emailSent = true;
  try {
    await issueVerificationCode(result);
  } catch {
    emailSent = false;
  }

  return { ...result, emailSent };
}

/** Verifikasi email dengan kode 6 digit. Kode sekali pakai. */
export async function verifyEmailCode(rawEmail: string, rawCode: string) {
  const email = rawEmail.toLowerCase().trim();
  const code = rawCode.trim();

  if (!/^\d{6}$/.test(code)) {
    throw invalidEmailCodeError();
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerifiedAt: true },
  });
  if (!user) {
    throw invalidEmailCodeError();
  }
  if (user.emailVerifiedAt) {
    return { verified: true, alreadyVerified: true };
  }

  const now = new Date();
  const token = await prisma.emailVerificationToken.findUnique({
    where: { userId: user.id },
  });

  if (
    !token ||
    token.usedAt ||
    token.expiresAt <= now ||
    token.attempts >= VERIFICATION_MAX_ATTEMPTS
  ) {
    throw invalidEmailCodeError();
  }

  const matches = await bcrypt.compare(code, token.codeHash);
  if (!matches) {
    await prisma.emailVerificationToken.updateMany({
      where: {
        id: token.id,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: VERIFICATION_MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    throw invalidEmailCodeError();
  }

  await prisma.$transaction(async (tx) => {
    // Klaim kode secara atomik agar dua request bersamaan tidak sama-sama lolos.
    const claimed = await tx.emailVerificationToken.updateMany({
      where: {
        id: token.id,
        codeHash: token.codeHash,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: VERIFICATION_MAX_ATTEMPTS },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw invalidEmailCodeError();
    }

    await tx.user.updateMany({
      where: { id: user.id, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
  });

  return { verified: true, alreadyVerified: false };
}

/** Kirim ulang kode verifikasi email. Jeda minimal 60 detik. */
export async function resendVerificationCode(rawEmail: string) {
  const email = rawEmail.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, emailVerifiedAt: true },
  });

  // Respons seragam agar tidak membocorkan apakah email terdaftar.
  if (!user || user.emailVerifiedAt) {
    return { sent: true };
  }

  const existing = await prisma.emailVerificationToken.findUnique({
    where: { userId: user.id },
    select: { lastSentAt: true },
  });

  const elapsed = existing ? Date.now() - existing.lastSentAt.getTime() : Infinity;
  if (elapsed < VERIFICATION_RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil(
      (VERIFICATION_RESEND_COOLDOWN_MS - elapsed) / 1000
    );
    throw new AppError(
      `Tunggu ${retryAfter} detik sebelum mengirim ulang kode.`,
      429,
      "RESEND_TOO_SOON",
      { retryAfter }
    );
  }

  try {
    await issueVerificationCode(user);
  } catch {
    throw new AppError(
      "Gagal mengirim email verifikasi. Coba lagi.",
      502,
      "EMAIL_SEND_FAILED"
    );
  }

  return { sent: true };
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
      await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            nama: sanitizeName(payload.name, email),
            email,
            passwordHash,
            googleSub,
            role: Role.KASIR,
            // Email sudah diverifikasi Google, tetapi akun tetap menunggu
            // persetujuan admin seperti pendaftaran publik.
            status: StatusAkun.PENDING,
            emailVerifiedAt: new Date(),
            permissions: permissionsForRole(Role.KASIR),
          },
        });
        await notifyAdmins(tx, {
          id: created.id,
          nama: created.nama,
          role: Role.KASIR,
        });
      });
      throw new AppError(
        "Akun Google berhasil dibuat dan menunggu persetujuan admin.",
        403,
        "PENDING"
      );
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

  // 3. User sudah ada: cek status, verifikasi email, dan kecocokan akun Google
  assertLoginAllowed(user);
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
    select: {
      id: true,
      email: true,
      aktif: true,
      status: true,
      emailVerifiedAt: true,
    },
  });

  // Operasi kriptografis tetap dijalankan agar waktu respons lebih seragam
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);

  // Hanya akun aktif yang emailnya sudah diverifikasi yang boleh reset.
  if (
    !user ||
    !user.aktif ||
    user.status !== StatusAkun.ACTIVE ||
    !user.emailVerifiedAt
  ) {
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
    select: { email: true, nama: true, aktif: true, status: true, emailVerifiedAt: true },
  });
  if (
    !owner ||
    !owner.aktif ||
    owner.status !== StatusAkun.ACTIVE ||
    !owner.emailVerifiedAt
  ) {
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

  // Notifikasi keamanan; kegagalan kirim tidak membatalkan reset yang sudah sah.
  try {
    await sendPasswordChangedEmail(owner.email, owner.nama);
  } catch {
    console.error("Gagal mengirim email pemberitahuan perubahan password.");
  }
}