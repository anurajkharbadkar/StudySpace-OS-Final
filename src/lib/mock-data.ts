import type { Shift, MembershipPlan, Seat, Student, PaymentTransaction, AttendanceRecord, DailyClosing } from "@/types";

export const SHIFTS: Shift[] = [
  { id: "shift-morning", name: "Morning Shift", code: "MORN", startTime: "06:00 AM", endTime: "02:00 PM" },
  { id: "shift-afternoon", name: "Afternoon Shift", code: "AFTN", startTime: "02:00 PM", endTime: "06:00 PM" },
  { id: "shift-evening", name: "Evening Shift", code: "EVEN", startTime: "04:00 PM", endTime: "10:00 PM" },
  { id: "shift-fullday", name: "Full Day Pass", code: "FULL", startTime: "06:00 AM", endTime: "10:00 PM" },
];

export const PLANS: MembershipPlan[] = [
  { id: "plan-monthly", name: "Monthly Pass", durationDays: 30, basePrice: 1200, basePricePaise: 120000, popular: true },
  { id: "plan-quarterly", name: "Quarterly Pass", durationDays: 90, basePrice: 3200, basePricePaise: 320000, savePercent: 11 },
  { id: "plan-halfyearly", name: "Half-Yearly Pass", durationDays: 180, basePrice: 5800, basePricePaise: 580000, savePercent: 19 },
  { id: "plan-annual", name: "Annual Pro Pass", durationDays: 365, basePrice: 10500, basePricePaise: 1050000, savePercent: 27 },
  { id: "plan-sprint", name: "15-Day Sprint", durationDays: 15, basePrice: 750, basePricePaise: 75000 },
];

// Generate 80 realistic students
export const INITIAL_STUDENTS: Student[] = [
  {
    id: "stu-1",
    studentCode: "APX-1012",
    fullName: "Arjun Kumar",
    phone: "+91 98765 43210",
    email: "arjun.k@email.com",
    status: "ACTIVE",
    joinDate: "2026-08-15",
    deposit: 0,
    depositPaise: 0,
    kycDocType: "Aadhaar Card (XXXX-4921)",
    emergencyContact: "+91 98111 22334 (Father)",
    notes: "UPSC Aspirant (History optional). Preferred quiet corner.",
    activeMembership: {
      id: "mem-1",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-12",
      seatCode: "S-012",
      startDate: "2026-09-21",
      endDate: "2026-10-20",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    },
    pastMemberships: [
      { id: "pm-1", planName: "Monthly Pass", shiftName: "Morning Shift", seatCode: "S-012", period: "21 Aug – 20 Sep 2026", fee: 1200, feePaise: 120000, status: "COMPLETED" },
    ]
  },
  {
    id: "stu-2",
    studentCode: "APX-1015",
    fullName: "Priya Sharma",
    phone: "+91 98765 11223",
    email: "priya.sharma@email.com",
    status: "EXPIRING",
    joinDate: "2026-07-10",
    deposit: 0,
    depositPaise: 0,
    kycDocType: "PAN Card",
    emergencyContact: "+91 98222 33445 (Mother)",
    notes: "State PCS candidate. Renewal reminder sent.",
    activeMembership: {
      id: "mem-2",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-7",
      seatCode: "S-007",
      startDate: "2026-09-14",
      endDate: "2026-10-14", // Expiring tomorrow!
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1000,
      paidAmountPaise: 100000,
      balanceDue: 200,
      balanceDuePaise: 20000,
      status: "EXPIRING",
    }
  },
  {
    id: "stu-3",
    studentCode: "APX-1019",
    fullName: "Rahul Varma",
    phone: "+91 98123 45678",
    email: "rahul.v@gmail.com",
    status: "ACTIVE",
    joinDate: "2026-06-01",
    deposit: 0,
    depositPaise: 0,
    kycDocType: "Aadhaar Card",
    emergencyContact: "+91 98999 11223",
    notes: "Chartered Accountancy student (Finals).",
    activeMembership: {
      id: "mem-3",
      planId: "plan-quarterly",
      planName: "Quarterly Pass",
      shiftId: "shift-fullday",
      shiftName: "Full Day Pass",
      seatId: "seat-3",
      seatCode: "S-003",
      startDate: "2026-08-01",
      endDate: "2026-10-31",
      fee: 3200,
      feePaise: 320000,
      paidAmount: 3200,
      paidAmountPaise: 320000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    }
  },
  {
    id: "stu-4",
    studentCode: "APX-1022",
    fullName: "Vikramjit Singh",
    phone: "+91 99887 66554",
    email: "vikram.singh@outlook.com",
    status: "OVERDUE",
    joinDate: "2026-08-01",
    deposit: 0,
    depositPaise: 0,
    notes: "Balance outstanding for 5 days.",
    activeMembership: {
      id: "mem-4",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-18",
      seatCode: "S-018",
      startDate: "2026-09-10",
      endDate: "2026-10-10",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 600,
      paidAmountPaise: 60000,
      balanceDue: 600,
      balanceDuePaise: 60000,
      status: "OVERDUE",
    }
  },
  {
    id: "stu-5",
    studentCode: "APX-1028",
    fullName: "Divya Lal",
    phone: "+91 97654 32190",
    email: "divya.lal@gmail.com",
    status: "ACTIVE",
    joinDate: "2026-09-01",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-5",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-22",
      seatCode: "S-022",
      startDate: "2026-09-25",
      endDate: "2026-10-25",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    }
  },
  {
    id: "stu-6",
    studentCode: "APX-1033",
    fullName: "Meena Reddy",
    phone: "+91 98450 12345",
    email: "meena.reddy@yahoo.com",
    status: "ACTIVE",
    joinDate: "2026-05-12",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-6",
      planId: "plan-quarterly",
      planName: "Quarterly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-31",
      seatCode: "S-031",
      startDate: "2026-09-01",
      endDate: "2026-11-30",
      fee: 3200,
      feePaise: 320000,
      paidAmount: 3200,
      paidAmountPaise: 320000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    }
  },
  {
    id: "stu-7",
    studentCode: "APX-1039",
    fullName: "Kunal Mehra",
    phone: "+91 97110 99887",
    email: "kunal.m@gmail.com",
    status: "EXPIRING",
    joinDate: "2026-09-16",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-7",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-41",
      seatCode: "S-041",
      startDate: "2026-09-15",
      endDate: "2026-10-15", // In 2 days
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "EXPIRING",
    }
  },
  {
    id: "stu-8",
    studentCode: "APX-1044",
    fullName: "Sneha Mukherjee",
    phone: "+91 99001 88776",
    email: "sneha.m@outlook.com",
    status: "ACTIVE",
    joinDate: "2026-08-20",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-8",
      planId: "plan-halfyearly",
      planName: "Half-Yearly Pass",
      shiftId: "shift-fullday",
      shiftName: "Full Day Pass",
      seatId: "seat-5",
      seatCode: "S-005",
      startDate: "2026-08-20",
      endDate: "2027-02-20",
      fee: 5800,
      feePaise: 580000,
      paidAmount: 5800,
      paidAmountPaise: 580000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    }
  },
  {
    id: "stu-9",
    studentCode: "APX-1051",
    fullName: "Aditya Chopra",
    phone: "+91 98234 56789",
    email: "aditya.c@gmail.com",
    status: "ACTIVE",
    joinDate: "2026-09-05",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-9",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-9",
      seatCode: "S-009",
      startDate: "2026-09-05",
      endDate: "2026-10-05",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
    }
  },
  {
    id: "stu-10",
    studentCode: "APX-1058",
    fullName: "Rohan Deshmukh",
    phone: "+91 98440 22331",
    email: "rohan.d@email.com",
    status: "EXPIRING",
    joinDate: "2026-09-17",
    deposit: 0,
    depositPaise: 0,
    activeMembership: {
      id: "mem-10",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-14",
      seatCode: "S-014",
      startDate: "2026-09-16",
      endDate: "2026-10-16",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "EXPIRING",
    }
  }
];

// Helper to generate 80 seats (40 per floor)
export const generateInitialSeats = (): Seat[] => {
  const seats: Seat[] = [];
  
  // Floor 1 (S-001 to S-040)
  for (let i = 1; i <= 40; i++) {
    const pad = i.toString().padStart(3, "0");
    const seatCode = `S-${pad}`;
    let status: Seat["status"] = "AVAILABLE";
    let studentName: string | undefined;
    let studentId: string | undefined;
    let studentPhone: string | undefined;
    let expiryDate: string | undefined;
    let balanceDue: number | undefined = 0;
    let balanceDuePaise: number | undefined = 0;
    let blockedReason: string | undefined;

    // Hardcoded realistic map matching our mock students
    if (i === 12) {
      status = "OCCUPIED";
      studentName = "Arjun Kumar";
      studentId = "stu-1";
      studentPhone = "+91 98765 43210";
      expiryDate = "2026-10-20";
    } else if (i === 7) {
      status = "EXPIRING";
      studentName = "Priya Sharma";
      studentId = "stu-2";
      studentPhone = "+91 98765 11223";
      expiryDate = "2026-10-14";
      balanceDue = 200;
      balanceDuePaise = 20000;
    } else if (i === 3) {
      status = "OCCUPIED";
      studentName = "Rahul Varma";
      studentId = "stu-3";
      studentPhone = "+91 98123 45678";
      expiryDate = "2026-10-31";
    } else if (i === 18) {
      status = "EXPIRING";
      studentName = "Vikramjit Singh";
      studentId = "stu-4";
      studentPhone = "+91 99887 66554";
      expiryDate = "2026-10-10";
      balanceDue = 600;
      balanceDuePaise = 60000;
    } else if (i === 22) {
      status = "OCCUPIED";
      studentName = "Divya Lal";
      studentId = "stu-5";
      studentPhone = "+91 97654 32190";
      expiryDate = "2026-10-25";
    } else if (i === 31) {
      status = "OCCUPIED";
      studentName = "Meena Reddy";
      studentId = "stu-6";
      expiryDate = "2026-11-30";
    } else if (i === 5) {
      status = "OCCUPIED";
      studentName = "Sneha Mukherjee";
      studentId = "stu-8";
      expiryDate = "2027-02-20";
    } else if (i === 9) {
      status = "OCCUPIED";
      studentName = "Aditya Chopra";
      studentId = "stu-9";
      expiryDate = "2026-10-05";
    } else if (i === 14) {
      status = "EXPIRING";
      studentName = "Rohan Deshmukh";
      studentId = "stu-10";
      expiryDate = "2026-10-16";
    } else if (i === 38 || i === 39 || i === 40) {
      status = "BLOCKED";
      blockedReason = i === 40 ? "AC duct repair under maintenance" : "Reserved for Group Discussion hall transition";
    } else if ([1, 2, 4, 6, 8, 10, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 33, 35].includes(i)) {
      status = "OCCUPIED";
      studentName = `Student ${pad}`;
      expiryDate = "2026-10-28";
    } else if ([16, 24].includes(i)) {
      status = "EXPIRING";
      studentName = `Member ${pad}`;
      expiryDate = "2026-10-15";
    }

    seats.push({
      id: `seat-${i}`,
      seatCode,
      floor: 1,
      type: "DEDICATED",
      status,
      currentStudentId: studentId,
      currentStudentName: studentName,
      currentStudentPhone: studentPhone,
      currentShiftId: "shift-morning",
      expiryDate,
      balanceDue,
      balanceDuePaise,
      blockedReason,
    });
  }

  // Floor 2 (S-041 to S-080)
  for (let i = 41; i <= 80; i++) {
    const pad = i.toString().padStart(3, "0");
    const seatCode = `S-${pad}`;
    let status: Seat["status"] = "AVAILABLE";
    let studentName: string | undefined;
    let expiryDate: string | undefined;
    let blockedReason: string | undefined;

    if (i === 41) {
      status = "EXPIRING";
      studentName = "Kunal Mehra";
      expiryDate = "2026-10-15";
    } else if (i === 79 || i === 80) {
      status = "BLOCKED";
      blockedReason = "Socket wiring inspection";
    } else if ([42, 44, 45, 48, 50, 52, 55, 58, 60, 62, 65, 68, 70, 72].includes(i)) {
      status = "OCCUPIED";
      studentName = `Occupant ${pad}`;
      expiryDate = "2026-11-05";
    } else if ([49, 59].includes(i)) {
      status = "EXPIRING";
      studentName = `Member ${pad}`;
      expiryDate = "2026-10-16";
    }

    seats.push({
      id: `seat-${i}`,
      seatCode,
      floor: 2,
      type: "DEDICATED",
      status,
      currentStudentName: studentName,
      currentShiftId: "shift-morning",
      expiryDate,
      balanceDue: 0,
      balanceDuePaise: 0,
      blockedReason,
    });
  }

  return seats;
};

export const INITIAL_SEATS = generateInitialSeats();

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  { id: "att-1", studentId: "stu-1", studentName: "Arjun Kumar", studentPhone: "+91 98765 43210", seatCode: "S-012", shiftId: "shift-morning", shiftName: "Morning Shift", type: "CHECK_IN", timestamp: "07:45 AM", date: "2026-10-13" },
  { id: "att-2", studentId: "stu-3", studentName: "Rahul Varma", studentPhone: "+91 98123 45678", seatCode: "S-003", shiftId: "shift-fullday", shiftName: "Full Day Pass", type: "CHECK_IN", timestamp: "08:02 AM", date: "2026-10-13" },
  { id: "att-3", studentId: "stu-5", studentName: "Divya Lal", studentPhone: "+91 97654 32190", seatCode: "S-022", shiftId: "shift-morning", shiftName: "Morning Shift", type: "CHECK_IN", timestamp: "08:15 AM", date: "2026-10-13" },
  { id: "att-4", studentId: "stu-8", studentName: "Sneha Mukherjee", studentPhone: "+91 99001 88776", seatCode: "S-005", shiftId: "shift-fullday", shiftName: "Full Day Pass", type: "CHECK_IN", timestamp: "08:30 AM", date: "2026-10-13" },
  { id: "att-5", studentId: "stu-9", studentName: "Aditya Chopra", studentPhone: "+91 98234 56789", seatCode: "S-009", shiftId: "shift-morning", shiftName: "Morning Shift", type: "CHECK_IN", timestamp: "08:42 AM", date: "2026-10-13" },
  { id: "att-6", studentId: "stu-6", studentName: "Meena Reddy", studentPhone: "+91 98450 12345", seatCode: "S-031", shiftId: "shift-morning", shiftName: "Morning Shift", type: "CHECK_IN", timestamp: "09:05 AM", date: "2026-10-13" },
];

export const INITIAL_PAYMENTS: PaymentTransaction[] = [
  {
    id: "pay-101",
    receiptNo: "APX-2026-081",
    studentId: "stu-1",
    studentName: "Arjun Kumar",
    studentPhone: "+91 98765 43210",
    amount: 1200,
    amountPaise: 120000,
    method: "UPI",
    refId: "UPI/32948291048",
    date: "2026-09-21 11:20 AM",
    planName: "Monthly Pass (Morning)",
    seatCode: "S-012",
    balanceRemaining: 0,
    balanceRemainingPaise: 0,
    notes: "Full renewal payment received via PhonePe",
  },
  {
    id: "pay-102",
    receiptNo: "APX-2026-082",
    studentId: "stu-2",
    studentName: "Priya Sharma",
    studentPhone: "+91 98765 11223",
    amount: 1000,
    amountPaise: 100000,
    method: "CASH",
    date: "2026-09-14 09:40 AM",
    planName: "Monthly Pass (Morning)",
    seatCode: "S-007",
    balanceRemaining: 200,
    balanceRemainingPaise: 20000,
    notes: "Partial payment (₹200 due next week)",
  },
  {
    id: "pay-103",
    receiptNo: "APX-2026-083",
    studentId: "stu-3",
    studentName: "Rahul Varma",
    studentPhone: "+91 98123 45678",
    amount: 3200,
    amountPaise: 320000,
    method: "UPI",
    refId: "UPI/32948299901",
    date: "2026-08-01 04:15 PM",
    planName: "Quarterly Pass (Full Day)",
    seatCode: "S-003",
    balanceRemaining: 0,
    balanceRemainingPaise: 0,
    notes: "Quarterly pass cleared via GPay",
  },
  {
    id: "pay-104",
    receiptNo: "APX-2026-084",
    studentId: "stu-8",
    studentName: "Sneha Mukherjee",
    studentPhone: "+91 99001 88776",
    amount: 5800,
    amountPaise: 580000,
    method: "BANK_TRANSFER",
    refId: "NEFT/HDFC0019284",
    date: "2026-08-20 10:10 AM",
    planName: "Half-Yearly Pass (Full Day)",
    seatCode: "S-005",
    balanceRemaining: 0,
    balanceRemainingPaise: 0,
    notes: "Bank transfer verified with branch manager",
  },
  {
    id: "pay-105",
    receiptNo: "APX-2026-085",
    studentId: "stu-5",
    studentName: "Divya Lal",
    studentPhone: "+91 97654 32190",
    amount: 1200,
    amountPaise: 120000,
    method: "CASH",
    date: "2026-09-25 08:30 AM",
    planName: "Monthly Pass (Morning)",
    seatCode: "S-022",
    balanceRemaining: 0,
    balanceRemainingPaise: 0,
    notes: "Cash collected at desk",
  },
  {
    id: "pay-106",
    receiptNo: "APX-2026-086",
    studentId: "stu-7",
    studentName: "Kunal Mehra",
    studentPhone: "+91 97100 99887",
    amount: 1200,
    amountPaise: 120000,
    method: "UPI",
    refId: "UPI/99810294812",
    date: "2026-09-15 02:20 PM",
    planName: "Monthly Pass (Morning)",
    seatCode: "S-041",
    balanceRemaining: 0,
    balanceRemainingPaise: 0,
  }
];

export const INITIAL_DAILY_CLOSINGS: DailyClosing[] = [
  {
    id: "dc-1",
    date: "2026-10-12",
    systemCash: 2200,
    systemCashPaise: 220000,
    countedCash: 2200,
    countedCashPaise: 220000,
    variance: 0,
    variancePaise: 0,
    closedBy: "Anuraj (Manager)",
    timestamp: "2026-10-12 10:15 PM",
    status: "RECONCILED",
  },
  {
    id: "dc-2",
    date: "2026-10-11",
    systemCash: 3400,
    systemCashPaise: 340000,
    countedCash: 3350,
    countedCashPaise: 335000,
    variance: -50,
    variancePaise: -5000,
    reason: "Small change rounding shortage on morning walk-in receipt APX-078",
    closedBy: "Anuraj (Manager)",
    timestamp: "2026-10-11 10:05 PM",
    status: "VARIANCE_FLAGGED",
  }
];

export const INITIAL_TENANTS: import("@/types").Tenant[] = [
  {
    id: "tenant-apex",
    name: "Apex Study Library",
    code: "APX",
    address: "Plot 42, Civil Lines, University Circle",
    phone: "+91 98765 00001",
    email: "contact@apexstudy.com",
    status: "ACTIVE",
    subscriptionPlan: "PRO",
    timezone: "Asia/Kolkata",
    receiptPrefix: "APX",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "tenant-zenith",
    name: "Zenith Reading Hall",
    code: "ZNT",
    address: "Tower 4, North Campus, Metro Pillar 12",
    phone: "+91 98765 00002",
    email: "admin@zenithhall.com",
    status: "ACTIVE",
    subscriptionPlan: "BASIC",
    timezone: "Asia/Kolkata",
    receiptPrefix: "ZNT",
    createdAt: "2026-03-01T00:00:00.000Z",
  },
];

export const INITIAL_USERS: import("@/types").User[] = [
  {
    id: "usr-apex-owner",
    email: "anuraj@apexstudy.com",
    fullName: "Anuraj",
    role: "OWNER",
    tenantId: "tenant-apex",
    status: "ACTIVE",
  },
  {
    id: "usr-apex-recp",
    email: "reception@apexstudy.com",
    fullName: "Rahul Staff",
    role: "RECEPTIONIST",
    tenantId: "tenant-apex",
    status: "ACTIVE",
  },
  {
    id: "usr-zenith-owner",
    email: "owner@zenithhall.com",
    fullName: "Vikram Owner",
    role: "OWNER",
    tenantId: "tenant-zenith",
    status: "ACTIVE",
  },
  {
    id: "usr-platform-admin",
    email: "admin@studyspaceos.com",
    fullName: "Platform Admin",
    role: "PLATFORM_ADMIN",
    tenantId: "tenant-apex",
    status: "ACTIVE",
  },
];

export const INITIAL_EXPENSES: import("@/types").Expense[] = [
  {
    id: "exp-1",
    tenantId: "tenant-apex",
    category: "INTERNET",
    amount: 2499,
    amountPaise: 249900,
    date: "2026-10-01",
    reference: "ACT-FIBER-8921",
    description: "High-speed 300 Mbps Fiber Lease Line",
    recordedBy: "Anuraj (Owner)",
  },
  {
    id: "exp-2",
    tenantId: "tenant-apex",
    category: "ELECTRICITY",
    amount: 14200,
    amountPaise: 1420000,
    date: "2026-10-05",
    reference: "DISCOM-OCT-4412",
    description: "Commercial power bill for AC & lighting",
    recordedBy: "Anuraj (Owner)",
  },
  {
    id: "exp-3",
    tenantId: "tenant-apex",
    category: "REFRESHMENTS",
    amount: 1850,
    amountPaise: 185000,
    date: "2026-10-10",
    reference: "RO-WATER-32",
    description: "RO Water Dispenser 20L jars supply",
    recordedBy: "Rahul Staff",
  },
];

export const INITIAL_AUDIT_LOGS: import("@/types").AuditLog[] = [
  {
    id: "aud-1",
    tenantId: "tenant-apex",
    actorId: "usr-apex-owner",
    actorName: "Anuraj",
    actorRole: "OWNER",
    action: "ADMISSION",
    entityType: "STUDENT",
    entityId: "stu-1",
    timestamp: "2026-08-15T10:00:00.000Z",
    details: "New admission confirmed: Arjun Kumar (S-012, Morning Shift)",
  },
  {
    id: "aud-2",
    tenantId: "tenant-apex",
    actorId: "usr-apex-recp",
    actorName: "Rahul Staff",
    actorRole: "RECEPTIONIST",
    action: "PAYMENT",
    entityType: "PAYMENT",
    entityId: "pay-1",
    timestamp: "2026-10-13T09:15:00.000Z",
    details: "Collected ₹1200 via UPI (Ref: UPI-984210) for Priya Sharma",
  },
];
