// ============================================================
// Telehealth Platform — Phase 1 TypeScript Types
// ============================================================

// ── Identity & Access ──────────────────────────────────────

export interface Hospital {
  id: string;
  name: string;
  address: string;
  phone: string;
  status: "active" | "inactive";
}

export interface Department {
  id: string;
  hospitalId: string;
  name: string;
  description: string;
}

export interface Role {
  id: string;
  name: string;
  permissions: string[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: "patient" | "doctor" | "admin";
  avatar?: string;
  phone?: string;
  status: "active" | "inactive";
  createdAt: string;
}

export interface Patient extends User {
  role: "patient";
  dateOfBirth: string;
  gender: "male" | "female";
  bloodType?: string;
  allergies?: string[];
  emergencyContact?: string;
  nationalId?: string;
  hospitalRecordNumber?: string;
}

export interface Doctor extends User {
  role: "doctor";
  specialty: string;
  departmentId: string;
  departmentName: string;
  licenseNumber: string;
  bio?: string;
  yearsOfExperience?: number;
  rating?: number;
  consultationFee?: number;
}

export interface Consent {
  id: string;
  patientId: string;
  type: "telehealth" | "transcription" | "ai_processing";
  granted: boolean;
  grantedAt: string;
}

// ── Scheduling ─────────────────────────────────────────────

export interface DoctorAvailability {
  id: string;
  doctorId: string;
  dayOfWeek: number; // 0-6
  startTime: string;
  endTime: string;
  slotDuration: number; // minutes
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  scheduledAt: string;
  duration: number; // minutes
  status: "scheduled" | "confirmed" | "in-progress" | "completed" | "cancelled";
  type: "initial" | "follow-up";
  notes?: string;
}

// ── Before the Visit ───────────────────────────────────────

export interface IntakeForm {
  id: string;
  appointmentId: string;
  patientId: string;
  rawText: string;
  structuredComplaint?: string;
  confirmedByPatient: boolean;
  createdAt: string;
}

export interface Referral {
  id: string;
  patientId: string;
  fromDoctor: string;
  fromHospital: string;
  reason: string;
  date: string;
}

export interface Document {
  id: string;
  patientId: string;
  appointmentId?: string;
  name: string;
  type: "lab_result" | "imaging" | "referral_letter" | "prescription" | "other";
  fileUrl: string;
  fileSize: string;
  uploadedAt: string;
  extractedText?: string;
  isExternal: boolean;
}

// ── Clinical Data ──────────────────────────────────────────

export interface Observation {
  id: string;
  patientId: string;
  type: string;
  value: string;
  unit?: string;
  source: "platform" | "external";
  verified: boolean;
  verifiedBy?: string;
  date: string;
}

export interface ImagingStudy {
  id: string;
  patientId: string;
  type: string;
  description: string;
  date: string;
  pacsReference?: string;
  status: "pending" | "available" | "reported";
}

// ── Visit ──────────────────────────────────────────────────

export interface Consultation {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  startedAt: string;
  endedAt?: string;
  status: "waiting" | "in-progress" | "completed";
}

export interface SessionTranscript {
  id: string;
  consultationId: string;
  segments: TranscriptSegment[];
}

export interface TranscriptSegment {
  speaker: "patient" | "doctor";
  text: string;
  timestamp: string;
}

export interface SOAPNote {
  id: string;
  consultationId: string;
  appointmentId: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  status: "draft" | "signed" | "rejected";
  signedBy?: string;
  signedAt?: string;
  version: number;
}

export interface Prescription {
  id: string;
  consultationId: string;
  patientId: string;
  doctorId: string;
  date: string;
  items: PrescriptionItem[];
  notes?: string;
}

export interface PrescriptionItem {
  id: string;
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface FollowUp {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  instructions: string;
  scheduledDate?: string;
  status: "pending" | "scheduled" | "completed";
}

// ── AI ─────────────────────────────────────────────────────

export type AIServiceType =
  | "intake_structuring"       // AI 1
  | "pre_consultation_summary" // AI 2
  | "history_summarization"    // AI 3
  | "live_session_summary"     // AI 4
  | "text_to_soap"             // AI 5
  | "document_extraction"      // AI 6
  | "soap_draft"               // AI 7
  | "outside_report_analysis"; // AI 8

export interface AIJob {
  id: string;
  serviceType: AIServiceType;
  patientId: string;
  appointmentId?: string;
  status: "queued" | "processing" | "completed" | "failed";
  createdAt: string;
  completedAt?: string;
  error?: string;
}

export interface AIOutput {
  id: string;
  jobId: string;
  serviceType: AIServiceType;
  content: string;
  modelName: string;
  modelVersion: string;
  confidence: number;
  reviewStatus: "pending" | "approved" | "edited" | "rejected";
  reviewedBy?: string;
  reviewedAt?: string;
}

// ── Platform ───────────────────────────────────────────────

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "appointment" | "result" | "reminder" | "system";
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  resource: string;
  resourceId: string;
  details: string;
  timestamp: string;
  ipAddress: string;
}

// ── Pre-Visit Brief (AI 2 output for the doctor) ──────────

export interface PreVisitBrief {
  appointmentId: string;
  patientName: string;
  intakeSummary: string;
  historySummary: string;
  extractedValues: Observation[];
  riskFlags: string[];
}
