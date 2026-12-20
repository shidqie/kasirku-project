export type RegistrationStatus =
  | "PENDING"
  | "ACTIVE"
  | "REJECTED"
  | "SUSPENDED";

export interface Registration {
  id: string;
  nama: string;
  email: string;
  role: "KASIR" | "OWNER";
  status: RegistrationStatus;
  rejectionReason: string | null;
  emailVerifiedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  verifiedByUser: { id: string; nama: string } | null;
}

export type RegistrationStatusFilter =
  | "pending"
  | "active"
  | "rejected"
  | "suspended";
