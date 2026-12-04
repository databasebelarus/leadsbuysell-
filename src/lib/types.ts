export type Category = {
  id: number;
  name: string;
  slug: string;
  _count?: { listings: number };
};

export type Listing = {
  id: number;
  userId: number;
  categoryId: number;
  type: "buy" | "sell";
  title: string;
  description: string;
  locations: string[];
  contactTelegram: string | null;
  contactPhone: string | null;
  contactViber: string | null;
  contactWhatsapp: string | null;
  status: "pending" | "approved" | "rejected";
  isPaused: boolean;
  isPaidPlacement: boolean;
  bumpedAt: string | null;
  viewCount: number;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  category: { id: number; name: string; slug: string };
  user: { id: number; name: string };
};

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: "user" | "admin";
};
