import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  APARTMENT_IDS,
  BOOTSTRAP_ADMIN_EMAIL,
  BUILDING_ID,
  DEFAULT_CATEGORIES,
  type ApartmentId,
  type AppNotification,
  type AuditLog,
  type BuildingConfig,
  type Contribution,
  type Expense,
  type ExpenseRequest,
  type Language,
  type MemberInvite,
  type MonthlyMeeting,
  type PersonalAdvance,
  type ResidentPrivateContact,
  type ResidentPublic,
  type ResponsibilityRotation,
  type ServiceAsset,
  type SpecialCollection,
  type VendorContact,
} from '../types';
import {
  currentMonthKey,
  daysUntil,
  emailToInviteId,
  formatDateDMY,
  formatINR,
  formatMonthKey,
  makeSafeId,
} from '../utils/format';

export interface LedgerEntry {
  id: string;
  date: string;
  type: 'credit' | 'debit';
  title: string;
  subtitle: string;
  amount: number;
  runningBalance: number;
  mode: string;
  reference: string;
}

interface HubContextValue {
  authUser: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  accessState: 'loading' | 'signed_out' | 'authorized' | 'invite_available' | 'unauthorized';
  pendingInvite: MemberInvite | null;
  building: BuildingConfig | null;
  currentResident: ResidentPublic | null;
  myPrivateContact: ResidentPrivateContact | null;
  isAdmin: boolean;
  lang: Language;
  setLang: (l: Language) => void;
  isPinLocked: boolean;
  lockWithPin: () => void;
  unlockWithPin: (pin: string) => boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Collections
  residents: ResidentPublic[];
  invites: MemberInvite[];
  contributions: Contribution[];
  specialCollections: SpecialCollection[];
  advances: PersonalAdvance[];
  expenses: Expense[];
  expenseRequests: ExpenseRequest[];
  services: ServiceAsset[];
  contacts: VendorContact[];
  rotations: ResponsibilityRotation[];
  meetings: MonthlyMeeting[];
  auditLogs: AuditLog[];

  // Computed financials & alerts
  currentFundBalance: number;
  thisMonthExpensesTotal: number;
  thisMonthPerApartment: number;
  ledgerEntries: LedgerEntry[];
  notifications: AppNotification[];

  // Auth & Member actions
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  claimMyInvite: () => Promise<void>;
  getApartmentLabel: (aptId: string) => string;

  // Helpers for mutations + automatic audit log
  logAudit: (action: string, module: string, entityId: string, summary: string, reason?: string) => Promise<void>;
  updateBuilding: (patch: Partial<BuildingConfig>, summary: string) => Promise<void>;
  saveMyPrivateContact: (phone: string, pinCode: string, displayName: string) => Promise<void>;
  inviteMember: (input: {
    email: string;
    displayName: string;
    phone: string;
    apartmentId: ApartmentId;
    role: 'admin' | 'member';
    pinCode: string;
  }) => Promise<void>;
  deleteInvite: (inviteId: string) => Promise<void>;
  toggleResidentRole: (resident: ResidentPublic) => Promise<void>;
  toggleResidentActive: (resident: ResidentPublic) => Promise<void>;
  syncMemberAccessAllDocs: () => Promise<number>;
}

const HubContext = createContext<HubContextValue | null>(null);

export const HubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [accessState, setAccessState] = useState<HubContextValue['accessState']>('loading');
  const [pendingInvite, setPendingInvite] = useState<MemberInvite | null>(null);

  const [building, setBuilding] = useState<BuildingConfig | null>(null);
  const [residents, setResidents] = useState<ResidentPublic[]>([]);
  const [myPrivateContact, setMyPrivateContact] = useState<ResidentPrivateContact | null>(null);
  const [invites, setInvites] = useState<MemberInvite[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [specialCollections, setSpecialCollections] = useState<SpecialCollection[]>([]);
  const [advances, setAdvances] = useState<PersonalAdvance[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expenseRequests, setExpenseRequests] = useState<ExpenseRequest[]>([]);
  const [services, setServices] = useState<ServiceAsset[]>([]);
  const [contacts, setContacts] = useState<VendorContact[]>([]);
  const [rotations, setRotations] = useState<ResponsibilityRotation[]>([]);
  const [meetings, setMeetings] = useState<MonthlyMeeting[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('venkatadri_lang');
      return saved === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });

  const [isPinLocked, setIsPinLocked] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const setLang = useCallback((l: Language) => {
    setLangState(l);
    try {
      localStorage.setItem('venkatadri_lang', l);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Auth listener & bootstrap / invite check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthLoading(false);
      if (!user) {
        setAccessState('signed_out');
        setBuilding(null);
        setPendingInvite(null);
        setMyPrivateContact(null);
        return;
      }

      setAccessState('loading');
      setDataLoading(true);
      const isBootstrap =
        user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && user.emailVerified;

      try {
        const bRef = doc(db, 'buildings', BUILDING_ID);
        let bSnap;
        try {
          bSnap = await getDoc(bRef);
        } catch {
          // If non-member gets permission denied on building doc, check invite below
          bSnap = null;
        }

        if (bSnap && bSnap.exists()) {
          const bData = { id: bSnap.id, ...(bSnap.data() as Omit<BuildingConfig, 'id'>) };
          if (isBootstrap || bData.memberUids.includes(user.uid)) {
            setBuilding(bData);
            setAccessState('authorized');
            // Ensure bootstrap admin has resident & admin records
            if (isBootstrap) {
              const resRef = doc(db, 'residents', user.uid);
              const resSnap = await getDoc(resRef);
              if (!resSnap.exists()) {
                await setDoc(resRef, {
                  uid: user.uid,
                  displayName: user.displayName || 'Treasurer (A1)',
                  apartmentId: 'A1',
                  role: 'admin',
                  active: true,
                  hasPin: false,
                  memberUids: bData.memberUids,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                await setDoc(doc(db, 'residents', user.uid, 'private', 'contact'), {
                  ownerId: user.uid,
                  email: user.email || '',
                  phone: '',
                  pinCode: '',
                  updatedAt: serverTimestamp(),
                });
              }
              const admRef = doc(db, 'admins', user.uid);
              const admSnap = await getDoc(admRef);
              if (!admSnap.exists()) {
                await setDoc(admRef, {
                  uid: user.uid,
                  apartmentId: 'A1',
                  displayName: user.displayName || 'Treasurer (A1)',
                  assignedBy: user.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }
            return;
          }
        } else if (isBootstrap) {
          // Initialize Venkatadri Apartments for first-time bootstrap admin
          const initialBuilding = {
            name: 'Venkatadri Apartments',
            location: 'Chennai, India',
            apartments: [
              { id: 'A1' as ApartmentId, label: 'Flat A1 (1st Floor)', residentName: user.displayName || 'Apartment A1', monthlyShare: 6500 },
              { id: 'A2' as ApartmentId, label: 'Flat A2 (1st Floor)', residentName: 'Apartment A2', monthlyShare: 6500 },
              { id: 'B1' as ApartmentId, label: 'Flat B1 (2nd Floor)', residentName: 'Apartment B1', monthlyShare: 6500 },
              { id: 'B2' as ApartmentId, label: 'Flat B2 (2nd Floor)', residentName: 'Apartment B2', monthlyShare: 6500 },
            ],
            categories: DEFAULT_CATEGORIES,
            approvalThreshold: 2000,
            approvalQuorum: 3,
            targetFundBalance: 75000,
            minFundBalance: 25000,
            defaultMonthlyContribution: 6500,
            openingFundBalance: 45000,
            rotationEnabled: true,
            currentTreasurerApartment: 'A1' as ApartmentId,
            currentTreasurerName: user.displayName || 'Apartment A1',
            memberUids: [user.uid],
            adminUids: [user.uid],
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(bRef, initialBuilding);
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            apartmentId: 'A1',
            displayName: user.displayName || 'Treasurer (A1)',
            assignedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'residents', user.uid), {
            uid: user.uid,
            displayName: user.displayName || 'Treasurer (A1)',
            apartmentId: 'A1',
            role: 'admin',
            active: true,
            hasPin: false,
            memberUids: [user.uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'residents', user.uid, 'private', 'contact'), {
            ownerId: user.uid,
            email: user.email || '',
            phone: '',
            pinCode: '',
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'auditLogs', makeSafeId('log')), {
            action: 'INITIALIZE',
            module: 'Building',
            entityId: BUILDING_ID,
            summary: 'Initialized Venkatadri Apartments Maintenance Hub',
            reason: '',
            actorUid: user.uid,
            actorName: user.displayName || 'Treasurer',
            actorApartment: 'A1',
            memberUids: [user.uid],
            createdAt: serverTimestamp(),
          });
          setAccessState('authorized');
          return;
        }

        // Not yet in building.memberUids — check if invited by email
        if (user.email && user.emailVerified) {
          const invId = emailToInviteId(user.email);
          try {
            const invSnap = await getDoc(doc(db, 'memberInvites', invId));
            if (invSnap.exists()) {
              const invData = { id: invSnap.id, ...(invSnap.data() as Omit<MemberInvite, 'id'>) };
              if (!invData.claimed) {
                setPendingInvite(invData);
                setAccessState('invite_available');
                setDataLoading(false);
                return;
              }
            }
          } catch {
            // No matching invite
          }
        }

        setAccessState('unauthorized');
        setDataLoading(false);
      } catch (err) {
        console.error('Auth initialization error:', err);
        setAccessState('unauthorized');
        setDataLoading(false);
      }
    });

    return () => unsub();
  }, []);

  // Attach real-time Firestore listeners ONLY when authorized
  useEffect(() => {
    if (accessState !== 'authorized' || !authUser) return;

    const uid = authUser.uid;
    const isBootstrap = authUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const unsubs: (() => void)[] = [];

    const qFor = (colName: string) =>
      isBootstrap
        ? collection(db, colName)
        : query(collection(db, colName), where('memberUids', 'array-contains', uid));

    unsubs.push(
      onSnapshot(
        doc(db, 'buildings', BUILDING_ID),
        (snap) => {
          if (snap.exists()) {
            setBuilding({ id: snap.id, ...(snap.data() as Omit<BuildingConfig, 'id'>) });
          }
          setDataLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `buildings/${BUILDING_ID}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'residents', uid, 'private', 'contact'),
        (snap) => {
          if (snap.exists()) {
            setMyPrivateContact(snap.data() as ResidentPrivateContact);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `residents/${uid}/private/contact`)
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('residents'),
        (snap) => {
          setResidents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResidentPublic, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'residents')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('contributions'),
        (snap) => {
          setContributions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contribution, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'contributions')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('specialCollections'),
        (snap) => {
          setSpecialCollections(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SpecialCollection, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'specialCollections')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('advances'),
        (snap) => {
          setAdvances(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalAdvance, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'advances')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('expenses'),
        (snap) => {
          setExpenses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('expenseRequests'),
        (snap) => {
          setExpenseRequests(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRequest, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenseRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('services'),
        (snap) => {
          setServices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceAsset, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'services')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('vendorContacts'),
        (snap) => {
          setContacts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorContact, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'vendorContacts')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('rotations'),
        (snap) => {
          setRotations(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResponsibilityRotation, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'rotations')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('meetings'),
        (snap) => {
          setMeetings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyMeeting, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
      )
    );

    unsubs.push(
      onSnapshot(
        qFor('auditLogs'),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setAuditLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [accessState, authUser]);

  const currentResident = useMemo(
    () => residents.find((r) => r.uid === authUser?.uid) || null,
    [residents, authUser]
  );

  const isAdmin = useMemo(() => {
    if (!authUser) return false;
    if (authUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return true;
    if (building?.adminUids.includes(authUser.uid)) return true;
    return currentResident?.role === 'admin';
  }, [authUser, building, currentResident]);

  // Admin-only listener for memberInvites
  useEffect(() => {
    if (accessState !== 'authorized' || !authUser || !isAdmin) {
      setInvites([]);
      return;
    }
    const isBootstrap = authUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const invQ = isBootstrap
      ? collection(db, 'memberInvites')
      : query(collection(db, 'memberInvites'), where('adminUids', 'array-contains', authUser.uid));

    const unsub = onSnapshot(
      invQ,
      (snap) => {
        setInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberInvite, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'memberInvites')
    );
    return () => unsub();
  }, [accessState, authUser, isAdmin]);

  const getApartmentLabel = useCallback(
    (aptId: string) => {
      const found = building?.apartments.find((a) => a.id === aptId);
      return found ? `${found.id} (${found.residentName})` : aptId;
    },
    [building]
  );

  // Computed financial ledger, fund balance, current month spend & notifications
  const { currentFundBalance, thisMonthExpensesTotal, thisMonthPerApartment, ledgerEntries } =
    useMemo(() => {
      const opening = building?.openingFundBalance ?? 0;
      const activeExpenses = expenses.filter((e) => e.status === 'active');
      const paidContributions = contributions.filter((c) => c.status === 'paid');

      const rawItems: Array<{
        id: string;
        date: string;
        type: 'credit' | 'debit';
        title: string;
        subtitle: string;
        amount: number;
        mode: string;
        reference: string;
      }> = [];

      for (const c of paidContributions) {
        rawItems.push({
          id: `c_${c.id}`,
          date: c.paidDate || `${c.monthKey}-01`,
          type: 'credit',
          title:
            c.type === 'special'
              ? `${c.apartmentId} · ${c.specialTitle || 'Special Collection'}`
              : `${c.apartmentId} · ${formatMonthKey(c.monthKey)} Maintenance`,
          subtitle: `Recorded by ${c.recordedByName || 'Treasurer'}`,
          amount: c.amount,
          mode: c.paymentMode || 'UPI',
          reference: c.reference || '',
        });
      }

      for (const e of activeExpenses) {
        rawItems.push({
          id: `e_${e.id}`,
          date: e.date || `${e.monthKey}-01`,
          type: 'debit',
          title: `${e.category} — ${e.description}`,
          subtitle: e.vendor ? `Vendor: ${e.vendor} · Paid by ${e.paidBy}` : `Paid by ${e.paidBy}`,
          amount: e.amount,
          mode: e.paymentMode,
          reference: e.reference || '',
        });
      }

      rawItems.sort((a, b) => a.date.localeCompare(b.date));

      let running = opening;
      const computedLedger: LedgerEntry[] = rawItems.map((item) => {
        running += item.type === 'credit' ? item.amount : -item.amount;
        return { ...item, runningBalance: running };
      });

      // Determine latest active month or current month for summary
      const curMonth = currentMonthKey();
      const curMonthExpenses = activeExpenses.filter((e) => e.monthKey === curMonth);
      const totalCur = curMonthExpenses.reduce((s, e) => s + e.amount, 0);

      return {
        currentFundBalance: running,
        thisMonthExpensesTotal: totalCur,
        thisMonthPerApartment: Math.round(totalCur / 4),
        ledgerEntries: computedLedger.reverse(),
      };
    }, [building, contributions, expenses]);

  const notifications = useMemo<AppNotification[]>(() => {
    const list: AppNotification[] = [];
    if (building && currentFundBalance < building.minFundBalance) {
      list.push({
        id: 'low_fund',
        severity: 'critical',
        title: 'Low Maintenance Fund Balance',
        detail: `Fund balance (${formatINR(currentFundBalance)}) is below minimum reserve (${formatINR(building.minFundBalance)}).`,
        targetTab: 'treasury',
      });
    }

    const pendingReqs = expenseRequests.filter((r) => r.status === 'pending' && r.requiresApproval);
    for (const req of pendingReqs) {
      list.push({
        id: `req_${req.id}`,
        severity: req.priority === 'urgent' ? 'critical' : 'warning',
        title: `Approval needed: ${req.title}`,
        detail: `Estimate ${formatINR(req.estimatedAmount)} · Expected ${formatMonthKey(req.expectedMonth)}`,
        targetTab: 'planning',
      });
    }

    const curMonth = currentMonthKey();
    const pendingContribs = contributions.filter((c) => c.status === 'pending' && c.monthKey === curMonth);
    if (pendingContribs.length > 0) {
      list.push({
        id: `pending_contrib_${curMonth}`,
        severity: 'warning',
        title: `${pendingContribs.length} contribution(s) pending for ${formatMonthKey(curMonth)}`,
        detail: `Pending flats: ${pendingContribs.map((c) => c.apartmentId).join(', ')}`,
        targetTab: 'treasury',
      });
    }

    for (const s of services.filter((x) => x.status === 'active')) {
      const days = daysUntil(s.nextDueDate);
      if (days !== null && days <= 30) {
        list.push({
          id: `srv_${s.id}`,
          severity: days < 0 ? 'critical' : 'warning',
          title: days < 0 ? `Overdue service: ${s.assetName}` : `Service due soon: ${s.assetName}`,
          detail:
            days < 0
              ? `Overdue by ${Math.abs(days)} days (Due ${formatDateDMY(s.nextDueDate)})`
              : `Due in ${days} days on ${formatDateDMY(s.nextDueDate)}`,
          targetTab: 'services',
        });
      }
      const wDays = daysUntil(s.warrantyEndDate);
      if (wDays !== null && wDays >= 0 && wDays <= 45 && s.warrantyPartName) {
        list.push({
          id: `war_${s.id}`,
          severity: 'info',
          title: `Warranty expiring: ${s.warrantyPartName}`,
          detail: `${s.assetName} warranty ends ${formatDateDMY(s.warrantyEndDate)}`,
          targetTab: 'services',
        });
      }
    }

    const openAdvances = advances.filter((a) => a.status === 'open' || a.status === 'partial');
    if (openAdvances.length > 0) {
      const unpaidTotal = openAdvances.reduce((s, a) => s + Math.max(0, a.amount - a.reimbursedAmount), 0);
      list.push({
        id: 'open_advances',
        severity: 'info',
        title: `${openAdvances.length} personal advance(s) awaiting reimbursement`,
        detail: `Outstanding reimbursement: ${formatINR(unpaidTotal)}`,
        targetTab: 'treasury',
      });
    }

    return list;
  }, [building, currentFundBalance, expenseRequests, contributions, services, advances]);

  // Actions
  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    setIsPinLocked(false);
    await signOut(auth);
  }, []);

  const logAudit = useCallback(
    async (action: string, module: string, entityId: string, summary: string, reason = '') => {
      if (!authUser || !building) return;
      const logId = makeSafeId('log');
      const actorName = currentResident?.displayName || authUser.displayName || authUser.email || 'Resident';
      const actorApartment = currentResident?.apartmentId || 'A1';
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          action: action.slice(0, 60),
          module: module.slice(0, 60),
          entityId: entityId.slice(0, 128),
          summary: summary.slice(0, 300),
          reason: reason.slice(0, 300),
          actorUid: authUser.uid,
          actorName: actorName.slice(0, 80),
          actorApartment: actorApartment.slice(0, 16),
          memberUids: building.memberUids,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `auditLogs/${logId}`);
      }
    },
    [authUser, building, currentResident]
  );

  const claimMyInvite = useCallback(async () => {
    if (!authUser || !pendingInvite) return;
    try {
      const bRef = doc(db, 'buildings', BUILDING_ID);
      const bSnap = await getDoc(bRef);
      if (!bSnap.exists()) {
        throw new Error('Building not initialized yet. Ask the Admin to sign in first.');
      }
      const bData = bSnap.data() as Omit<BuildingConfig, 'id'>;
      const nextMembers = Array.from(new Set([...bData.memberUids, authUser.uid]));

      await updateDoc(bRef, {
        memberUids: nextMembers,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'residents', authUser.uid), {
        uid: authUser.uid,
        displayName: pendingInvite.displayName || authUser.displayName || 'Resident',
        apartmentId: pendingInvite.apartmentId,
        role: pendingInvite.role,
        active: true,
        hasPin: Boolean(pendingInvite.pinCode),
        memberUids: nextMembers,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'residents', authUser.uid, 'private', 'contact'), {
        ownerId: authUser.uid,
        email: authUser.email || pendingInvite.email,
        phone: pendingInvite.phone || '',
        pinCode: pendingInvite.pinCode || '',
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'memberInvites', pendingInvite.id), {
        claimed: true,
        claimedByUid: authUser.uid,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'auditLogs', makeSafeId('log')), {
        action: 'JOIN',
        module: 'Members',
        entityId: authUser.uid,
        summary: `${pendingInvite.displayName} joined Flat ${pendingInvite.apartmentId}`,
        reason: '',
        actorUid: authUser.uid,
        actorName: pendingInvite.displayName,
        actorApartment: pendingInvite.apartmentId,
        memberUids: nextMembers,
        createdAt: serverTimestamp(),
      });

      setPendingInvite(null);
      setAccessState('authorized');
      showToast(`Welcome to Flat ${pendingInvite.apartmentId}!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'memberInvites/claim');
    }
  }, [authUser, pendingInvite, showToast]);

  const updateBuilding = useCallback(
    async (patch: Partial<BuildingConfig>, summary: string) => {
      if (!building || !authUser) return;
      try {
        await updateDoc(doc(db, 'buildings', BUILDING_ID), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        await logAudit('UPDATE', 'Settings', BUILDING_ID, summary);
        showToast('Saved changes');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `buildings/${BUILDING_ID}`);
      }
    },
    [building, authUser, logAudit, showToast]
  );

  const saveMyPrivateContact = useCallback(
    async (phone: string, pinCode: string, displayName: string) => {
      if (!authUser || !currentResident) return;
      const cleanPin = pinCode.replace(/\D/g, '').slice(0, 4);
      try {
        await setDoc(doc(db, 'residents', authUser.uid, 'private', 'contact'), {
          ownerId: authUser.uid,
          email: authUser.email || '',
          phone: phone.trim().slice(0, 30),
          pinCode: cleanPin,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'residents', authUser.uid), {
          displayName: (displayName.trim() || currentResident.displayName).slice(0, 80),
          hasPin: cleanPin.length === 4,
          updatedAt: serverTimestamp(),
        });
        await logAudit('UPDATE', 'Profile', authUser.uid, `Updated profile / PIN settings`);
        showToast('Profile & PIN saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `residents/${authUser.uid}/private/contact`);
      }
    },
    [authUser, currentResident, logAudit, showToast]
  );

  const inviteMember = useCallback(
    async (input: {
      email: string;
      displayName: string;
      phone: string;
      apartmentId: ApartmentId;
      role: 'admin' | 'member';
      pinCode: string;
    }) => {
      if (!authUser || !building) return;
      const email = input.email.trim().toLowerCase();
      const invId = emailToInviteId(email);
      try {
        await setDoc(doc(db, 'memberInvites', invId), {
          email,
          displayName: input.displayName.trim().slice(0, 80),
          phone: input.phone.trim().slice(0, 30),
          apartmentId: input.apartmentId,
          role: input.role,
          pinCode: input.pinCode.replace(/\D/g, '').slice(0, 4),
          claimed: false,
          claimedByUid: '',
          adminUids: building.adminUids,
          createdBy: authUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAudit(
          'INVITE',
          'Members',
          invId,
          `Invited ${input.displayName} (${input.apartmentId}, ${input.role})`
        );
        showToast(`Invitation created for ${input.displayName}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `memberInvites/${invId}`);
      }
    },
    [authUser, building, logAudit, showToast]
  );

  const deleteInvite = useCallback(
    async (inviteId: string) => {
      try {
        await deleteDoc(doc(db, 'memberInvites', inviteId));
        await logAudit('REMOVE_INVITE', 'Members', inviteId, `Removed pending invite ${inviteId}`);
        showToast('Invitation removed');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `memberInvites/${inviteId}`);
      }
    },
    [logAudit, showToast]
  );

  const toggleResidentRole = useCallback(
    async (resident: ResidentPublic) => {
      if (!building || !authUser) return;
      const nextRole = resident.role === 'admin' ? 'member' : 'admin';
      const nextAdminUids =
        nextRole === 'admin'
          ? Array.from(new Set([...building.adminUids, resident.uid])).slice(0, 8)
          : building.adminUids.filter((u) => u !== resident.uid);
      if (nextAdminUids.length === 0) {
        showToast('At least one Admin/Treasurer must remain assigned.');
        return;
      }
      try {
        await updateDoc(doc(db, 'residents', resident.uid), {
          role: nextRole,
          updatedAt: serverTimestamp(),
        });
        if (nextRole === 'admin') {
          await setDoc(doc(db, 'admins', resident.uid), {
            uid: resident.uid,
            apartmentId: resident.apartmentId,
            displayName: resident.displayName,
            assignedBy: authUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (resident.uid !== authUser.uid) {
          await deleteDoc(doc(db, 'admins', resident.uid));
        }
        await updateDoc(doc(db, 'buildings', BUILDING_ID), {
          adminUids: nextAdminUids,
          ...(nextRole === 'admin'
            ? {
                currentTreasurerApartment: resident.apartmentId,
                currentTreasurerName: resident.displayName,
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        await logAudit(
          'ROLE_CHANGE',
          'Members',
          resident.uid,
          `Changed ${resident.displayName} (${resident.apartmentId}) role to ${nextRole}`
        );
        showToast(`${resident.displayName} is now ${nextRole === 'admin' ? 'Admin/Treasurer' : 'Member'}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `residents/${resident.uid}`);
      }
    },
    [building, authUser, logAudit, showToast]
  );

  const toggleResidentActive = useCallback(
    async (resident: ResidentPublic) => {
      if (!building || !authUser) return;
      if (resident.uid === authUser.uid) {
        showToast('You cannot remove your own active access.');
        return;
      }
      const nextActive = !resident.active;
      const nextMemberUids = nextActive
        ? Array.from(new Set([...building.memberUids, resident.uid])).slice(0, 20)
        : building.memberUids.filter((u) => u !== resident.uid);

      try {
        await updateDoc(doc(db, 'residents', resident.uid), {
          active: nextActive,
          memberUids: nextMemberUids,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'buildings', BUILDING_ID), {
          memberUids: nextMemberUids,
          updatedAt: serverTimestamp(),
        });
        await logAudit(
          nextActive ? 'ACTIVATE_MEMBER' : 'REVOKE_MEMBER',
          'Members',
          resident.uid,
          `${nextActive ? 'Restored' : 'Revoked'} access for ${resident.displayName} (${resident.apartmentId})`
        );
        showToast(nextActive ? 'Resident access restored' : 'Resident access revoked');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `residents/${resident.uid}`);
      }
    },
    [building, authUser, logAudit, showToast]
  );

  const syncMemberAccessAllDocs = useCallback(async () => {
    if (!building || !authUser) return 0;
    const memberUids = building.memberUids;
    const pairs: Array<[string, { id: string }[]]> = [
      ['residents', residents],
      ['contributions', contributions],
      ['specialCollections', specialCollections],
      ['advances', advances],
      ['expenses', expenses],
      ['expenseRequests', expenseRequests],
      ['services', services],
      ['vendorContacts', contacts],
      ['rotations', rotations],
      ['meetings', meetings],
    ];
    let updated = 0;
    let batch = writeBatch(db);
    let ops = 0;
    try {
      for (const [colName, docs] of pairs) {
        for (const item of docs) {
          batch.update(doc(db, colName, item.id), {
            memberUids,
            updatedAt: serverTimestamp(),
          });
          ops++;
          updated++;
          if (ops >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            ops = 0;
          }
        }
      }
      if (ops > 0) await batch.commit();
      await logAudit('SYNC_ACCESS', 'Members', BUILDING_ID, `Synced member access across ${updated} records`);
      showToast(`Synced access across ${updated} building records`);
      return updated;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'syncMemberAccess');
    }
  }, [
    building,
    authUser,
    residents,
    contributions,
    specialCollections,
    advances,
    expenses,
    expenseRequests,
    services,
    contacts,
    rotations,
    meetings,
    logAudit,
    showToast,
  ]);

  const lockWithPin = useCallback(() => {
    if (myPrivateContact?.pinCode && myPrivateContact.pinCode.length === 4) {
      setIsPinLocked(true);
    } else {
      showToast('Set a 4-digit PIN in Members & Profile first.');
    }
  }, [myPrivateContact, showToast]);

  const unlockWithPin = useCallback(
    (pin: string) => {
      if (myPrivateContact?.pinCode && pin === myPrivateContact.pinCode) {
        setIsPinLocked(false);
        return true;
      }
      return false;
    },
    [myPrivateContact]
  );

  // Sanity reference to APARTMENT_IDS to avoid unused warnings
  void APARTMENT_IDS;

  const value: HubContextValue = {
    authUser,
    authLoading,
    dataLoading,
    accessState,
    pendingInvite,
    building,
    currentResident,
    myPrivateContact,
    isAdmin,
    lang,
    setLang,
    isPinLocked,
    lockWithPin,
    unlockWithPin,
    toastMessage,
    showToast,
    residents,
    invites,
    contributions,
    specialCollections,
    advances,
    expenses,
    expenseRequests,
    services,
    contacts,
    rotations,
    meetings,
    auditLogs,
    currentFundBalance,
    thisMonthExpensesTotal,
    thisMonthPerApartment,
    ledgerEntries,
    notifications,
    loginWithGoogle,
    logout,
    claimMyInvite,
    getApartmentLabel,
    logAudit,
    updateBuilding,
    saveMyPrivateContact,
    inviteMember,
    deleteInvite,
    toggleResidentRole,
    toggleResidentActive,
    syncMemberAccessAllDocs,
  };

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
};

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used within HubProvider');
  return ctx;
}
