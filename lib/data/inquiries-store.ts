import { getCloudValue, setCloudValue } from "./cloud-store";

export type InquiryStatus = "pending" | "in_progress" | "resolved" | "closed";

export interface StoredInquiry {
  ticketId: string;
  type: string;
  name?: string;
  email: string;
  phone?: string;
  company?: string;
  orderId?: string;
  variant?: string;
  message: string;
  status: InquiryStatus;
  adminNote?: string;
  adminEmailSent?: boolean;
  receivedAt: string;
  updatedAt?: string;
}

const INQUIRIES_KV_KEY = "lim_inquiries_v1";

export async function getAllInquiriesAsync(): Promise<StoredInquiry[]> {
  const list = await getCloudValue<StoredInquiry[]>(INQUIRIES_KV_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.map((item) => ({
    ...item,
    status: item.status || "pending",
  }));
}

export async function addInquiryAsync(entry: StoredInquiry): Promise<StoredInquiry[]> {
  const existing = await getAllInquiriesAsync();
  const updated = [entry, ...existing].slice(0, 500);
  await setCloudValue(INQUIRIES_KV_KEY, updated);
  return updated;
}

export async function updateInquiryStatusAsync(
  ticketId: string,
  updates: { status?: InquiryStatus; adminNote?: string; adminEmailSent?: boolean }
): Promise<StoredInquiry | null> {
  const existing = await getAllInquiriesAsync();
  let updatedItem: StoredInquiry | null = null;
  const nextList = existing.map((item) => {
    if (item.ticketId === ticketId) {
      updatedItem = {
        ...item,
        ...(updates.status ? { status: updates.status } : {}),
        ...(updates.adminNote !== undefined ? { adminNote: updates.adminNote } : {}),
        ...(updates.adminEmailSent !== undefined ? { adminEmailSent: updates.adminEmailSent } : {}),
        updatedAt: new Date().toISOString(),
      };
      return updatedItem;
    }
    return item;
  });

  if (updatedItem) {
    await setCloudValue(INQUIRIES_KV_KEY, nextList);
  }
  return updatedItem;
}

export async function deleteInquiryAsync(ticketId: string): Promise<boolean> {
  const existing = await getAllInquiriesAsync();
  const filtered = existing.filter((item) => item.ticketId !== ticketId);
  if (filtered.length === existing.length) return false;
  await setCloudValue(INQUIRIES_KV_KEY, filtered);
  return true;
}
