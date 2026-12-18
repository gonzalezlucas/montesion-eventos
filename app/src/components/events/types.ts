export type EventVM = {
  id: string; type: string; title: string; status: "SCHEDULED" | "DONE" | "CANCELLED";
  listStatus: "PENDING" | "IN_PROGRESS" | "RECEIVED" | "CLOSED"; hasSpecialDiets: boolean | null;
  dateLong: string; startTime: string; endTime: string | null; contactName: string; contactPhone: string; extraContacts: { name: string; phone: string }[];
  estimatedGuests: number | null; internalNotes: string | null; companyName: string | null; corporateName: string | null;
  hasTables: boolean; tableCount: number | null; tableCapacity: number | null;
  people: { role: string; firstName: string; lastName: string }[];
  createdBy: string | null; createdAt: string; completedAt: string | null; isPast: boolean;
};
export type Counts = { guests: number; present: number; absent: number; vendors: number; vendorsPresent: number; tables: number };
export type GuestVM = {
  id: string; firstName: string; lastName: string; tableId: string | null; tableNumber: number | null; tableName: string | null;
  notes: string | null; dietTypes: string[]; dietNotes: string | null; source: string; checkedInAt: string | null; checkedInBy?: string | null; createdAt: string;
};
