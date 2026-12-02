import type { Timestamp } from 'firebase/firestore';

export type ApartmentId = 'A1' | 'A2' | 'B1' | 'B2';
export type UserRole = 'admin' | 'member';
export type PaymentMode = 'UPI' | 'Cash' | 'Bank' | '';
export type Language = 'en' | 'ta';

export type NavTab =
  | 'dashboard'
  | 'treasury'
  | 'planning'
  | 'expenses'
  | 'services'
  | 'contacts'
  | 'rotation'
  | 'meetings'
  | 'reports'
  | 'more'
  | 'members'
  | 'seed'
  | 'guide'
  | 'audit';

export interface ApartmentConfig {
  id: ApartmentId;
  label: string;
  residentName: string;
  monthlyShare: number;
}

export interface BuildingConfig {
  id: string;
  name: string;
  location: string;
  apartments: ApartmentConfig[];
  categories: string[];
  approvalThreshold: number;
  approvalQuorum: number;
  targetFundBalance: number;
  minFundBalance: number;
  defaultMonthlyContribution: number;
  openingFundBalance: number;
  rotationEnabled: boolean;
  currentTreasurerApartment: ApartmentId;
  currentTreasurerName: string;
  memberUids: string[];
  adminUids: string[];
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ResidentPublic {
  id: string;
  uid: string;
  displayName: string;
  apartmentId: ApartmentId;
  role: UserRole;
  active: boolean;
  hasPin: boolean;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ResidentPrivateContact {
  ownerId: string;
  email: string;
  phone: string;
  pinCode: string;
  updatedAt?: Timestamp;
}

export interface MemberInvite {
  id: string;
  email: string;
  displayName: string;
  phone: string;
  apartmentId: ApartmentId;
  role: UserRole;
  pinCode: string;
  claimed: boolean;
  claimedByUid: string;
  adminUids: string[];
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Contribution {
  id: string;
  type: 'monthly' | 'special';
  monthKey: string;
  specialCollectionId: string;
  specialTitle: string;
  apartmentId: ApartmentId;
  amount: number;
  status: 'pending' | 'paid' | 'void';
  paidDate: string;
  paymentMode: PaymentMode;
  reference: string;
  notes: string;
  voidReason: string;
  recordedByUid: string;
  recordedByName: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SpecialCollection {
  id: string;
  title: string;
  description: string;
  totalAmount: number;
  perApartmentAmount: number;
  dueDate: string;
  status: 'active' | 'completed' | 'void';
  voidReason: string;
  createdByUid: string;
  createdByName: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PersonalAdvance {
  id: string;
  apartmentId: ApartmentId;
  residentName: string;
  purpose: string;
  amount: number;
  advanceDate: string;
  reimbursedAmount: number;
  status: 'open' | 'partial' | 'cleared' | 'void';
  clearedDate: string;
  paymentMode: PaymentMode;
  reference: string;
  notes: string;
  voidReason: string;
  createdByUid: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Expense {
  id: string;
  date: string;
  monthKey: string;
  category: string;
  description: string;
  vendor: string;
  amount: number;
  paidBy: string;
  paidByApartmentId: string;
  paymentMode: 'UPI' | 'Cash' | 'Bank';
  reference: string;
  billPhotoUrl: string;
  notes: string;
  linkedRequestId: string;
  estimatedAmount: number;
  status: 'active' | 'void';
  voidReason: string;
  createdByUid: string;
  createdByName: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QuoteItem {
  id: string;
  vendor: string;
  partsCost: number;
  labourCost: number;
  totalCost: number;
  notes: string;
  attachmentName: string;
  attachmentDataUrl: string;
}

export interface RequestVote {
  apartmentId: ApartmentId;
  decision: 'approve' | 'suggest_alternative' | 'defer';
  comment: string;
  voterUid: string;
  voterName: string;
  votedAt: string;
}

export interface RequestComment {
  id: string;
  authorUid: string;
  authorName: string;
  apartmentId: ApartmentId;
  text: string;
  createdAt: string;
}

export interface ExpenseRequest {
  id: string;
  title: string;
  description: string;
  category: string;
  expectedMonth: string;
  priority: 'urgent' | 'can_wait';
  partsEstimate: number;
  labourEstimate: number;
  estimatedAmount: number;
  vendor: string;
  quotes: QuoteItem[];
  requiresApproval: boolean;
  status: 'pending' | 'approved' | 'deferred' | 'completed' | 'void';
  votes: Partial<Record<ApartmentId, RequestVote>>;
  comments: RequestComment[];
  actualAmount: number;
  actualExpenseId: string;
  variance: number;
  billPhotoUrl: string;
  voidReason: string;
  createdByUid: string;
  createdByName: string;
  createdByApartment: ApartmentId;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ServiceHistoryEntry {
  date: string;
  vendor: string;
  cost: number;
  notes: string;
  loggedBy: string;
}

export interface ServiceAsset {
  id: string;
  assetName: string;
  assetCategory: string;
  assetSpecs: string;
  lastServiceDate: string;
  intervalMonths: number;
  nextDueDate: string;
  vendor: string;
  cost: number;
  notes: string;
  photoUrl: string;
  warrantyPartName: string;
  warrantyPurchaseDate: string;
  warrantyEndDate: string;
  warrantyInvoiceUrl: string;
  history: ServiceHistoryEntry[];
  status: 'active' | 'void';
  voidReason: string;
  createdByUid: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VendorContact {
  id: string;
  name: string;
  role: string;
  category: string;
  phone: string;
  whatsapp: string;
  accountNumber: string;
  area: string;
  notes: string;
  status: 'active' | 'void';
  voidReason: string;
  createdByUid: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ResponsibilityRotation {
  id: string;
  monthKey: string;
  assignments: Record<string, ApartmentId>;
  notes: string;
  updatedByUid: string;
  updatedByName: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MeetingDecision {
  id: string;
  text: string;
  decidedBy: string;
}

export interface MeetingActionItem {
  id: string;
  task: string;
  ownerApartment: ApartmentId;
  ownerName: string;
  dueDate: string;
  status: 'open' | 'done';
}

export interface MonthlyMeeting {
  id: string;
  monthKey: string;
  meetingDate: string;
  title: string;
  attendees: string[];
  agendaSnapshot: {
    lastMonthKey: string;
    lastMonthTotal: number;
    fundBalance: number;
    pendingApprovalsCount: number;
    upcomingTotal: number;
  };
  notes: string;
  decisions: MeetingDecision[];
  actionItems: MeetingActionItem[];
  status: 'draft' | 'finalized' | 'void';
  voidReason: string;
  createdByUid: string;
  createdByName: string;
  memberUids: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  entityId: string;
  summary: string;
  reason: string;
  actorUid: string;
  actorName: string;
  actorApartment: string;
  memberUids: string[];
  createdAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  targetTab: NavTab;
}

export const DEFAULT_CATEGORIES: string[] = [
  'Watchman',
  'Water tank cleaning',
  'Common area/flat cleaning',
  'CCTV maintenance',
  'Entrance door maintenance',
  'Metro water',
  'EB (electricity)',
  'Lift maintenance',
  'Staff bonus',
  'Miscellaneous',
];

export const ROTATION_AREAS: { key: string; label: string; taLabel: string }[] = [
  { key: 'treasurer', label: 'Treasurer / Accounts', taLabel: 'பொருளாளர் / கணக்கு' },
  { key: 'eb', label: 'EB / Electricity', taLabel: 'மின்சாரம் (EB)' },
  { key: 'metroWater', label: 'Metro Water & Sump', taLabel: 'மெட்ரோ நீர் & தொட்டி' },
  { key: 'lift', label: 'Lift & AMC', taLabel: 'லிப்ட் பராமரிப்பு' },
  { key: 'door', label: 'Entrance Door & Gate', taLabel: 'நுழைவாயில் கதவு' },
  { key: 'cctv', label: 'CCTV & Security', taLabel: 'சிசிடிவி & பாதுகாப்பு' },
  { key: 'cleaning', label: 'Cleaning & Watchman', taLabel: 'சுத்தம் & காவலாளி' },
];

export const APARTMENT_IDS: ApartmentId[] = ['A1', 'A2', 'B1', 'B2'];
export const BUILDING_ID = 'venkatadri';
export const BOOTSTRAP_ADMIN_EMAIL = 'rsathishrajanml4788@gmail.com';
