// ============================================================
// Telehealth Platform — Mock Data
// ============================================================

import {
  Patient, Doctor, Appointment, IntakeForm, Document, Observation,
  SOAPNote, Prescription, PrescriptionItem, FollowUp, AIJob, AIOutput,
  Notification, AuditLog, Consultation, SessionTranscript, PreVisitBrief,
  Referral, ImagingStudy, Hospital, Department, Role, User, Consent,
  DoctorAvailability,
} from "./types";

// ── Hospitals & Departments ────────────────────────────────

export const hospitals: Hospital[] = [
  { id: "h1", name: "Cairo University Hospital", address: "Kasr Al Ainy, Cairo", phone: "+20-2-23654321", status: "active" },
];

export const departments: Department[] = [
  { id: "d1", hospitalId: "h1", name: "Internal Medicine", description: "General internal medicine and diagnostics" },
  { id: "d2", hospitalId: "h1", name: "Cardiology", description: "Heart and cardiovascular system" },
  { id: "d3", hospitalId: "h1", name: "Orthopedics", description: "Bones, joints, and musculoskeletal system" },
  { id: "d4", hospitalId: "h1", name: "Dermatology", description: "Skin conditions and treatments" },
  { id: "d5", hospitalId: "h1", name: "Pediatrics", description: "Child and adolescent medicine" },
];

export const roles: Role[] = [
  { id: "r1", name: "Patient", permissions: ["view_own_records", "book_appointment", "upload_documents"] },
  { id: "r2", name: "Doctor", permissions: ["view_patient_records", "write_soap", "prescribe", "manage_schedule"] },
  { id: "r3", name: "Admin", permissions: ["manage_users", "manage_roles", "view_audit_logs", "manage_departments", "view_ai_jobs"] },
];

// ── Users ──────────────────────────────────────────────────

export const patients: Patient[] = [
  {
    id: "p1", email: "ahmed.hassan@email.com", name: "Ahmed Hassan", role: "patient",
    phone: "+20-10-12345678", status: "active", createdAt: "2026-10-01T10:00:00Z",
    dateOfBirth: "1990-05-15", gender: "male", bloodType: "A+",
    allergies: ["Penicillin"], nationalId: "29005151234567",
    hospitalRecordNumber: "CUH-2026-0001",
  },
  {
    id: "p2", email: "fatma.ali@email.com", name: "Fatma Ali", role: "patient",
    phone: "+20-11-98765432", status: "active", createdAt: "2026-10-05T14:00:00Z",
    dateOfBirth: "1985-11-20", gender: "female", bloodType: "O+",
    allergies: [], nationalId: "28511201234567",
    hospitalRecordNumber: "CUH-2026-0002",
  },
  {
    id: "p3", email: "omar.khaled@email.com", name: "Omar Khaled", role: "patient",
    phone: "+20-12-55566677", status: "active", createdAt: "2026-10-10T09:00:00Z",
    dateOfBirth: "1978-03-08", gender: "male", bloodType: "B+",
    allergies: ["Aspirin", "Sulfa"], nationalId: "27803081234567",
    hospitalRecordNumber: "CUH-2026-0003",
  },
  {
    id: "p4", email: "mona.ibrahim@email.com", name: "Mona Ibrahim", role: "patient",
    phone: "+20-10-44433322", status: "active", createdAt: "2026-10-15T11:00:00Z",
    dateOfBirth: "1995-07-25", gender: "female", bloodType: "AB-",
    allergies: [], nationalId: "29507251234567",
  },
  {
    id: "p5", email: "youssef.mahmoud@email.com", name: "Youssef Mahmoud", role: "patient",
    phone: "+20-11-22211100", status: "inactive", createdAt: "2026-09-20T16:00:00Z",
    dateOfBirth: "2000-01-10", gender: "male", bloodType: "O-",
    allergies: ["Ibuprofen"], nationalId: "30001101234567",
  },
];

export const doctors: Doctor[] = [
  {
    id: "doc1", email: "dr.sarah@hospital.com", name: "Dr. Sarah El-Masry", role: "doctor",
    phone: "+20-10-99988877", status: "active", createdAt: "2026-09-01T08:00:00Z",
    specialty: "Internal Medicine", departmentId: "d1", departmentName: "Internal Medicine",
    licenseNumber: "EG-MED-2015-4321", bio: "Specialist in internal medicine with 11 years of experience.",
    yearsOfExperience: 11, rating: 4.8, consultationFee: 300,
  },
  {
    id: "doc2", email: "dr.karim@hospital.com", name: "Dr. Karim Nabil", role: "doctor",
    phone: "+20-12-77766655", status: "active", createdAt: "2026-09-01T08:00:00Z",
    specialty: "Cardiology", departmentId: "d2", departmentName: "Cardiology",
    licenseNumber: "EG-MED-2010-8765", bio: "Cardiologist specializing in echocardiography and heart failure.",
    yearsOfExperience: 16, rating: 4.9, consultationFee: 500,
  },
  {
    id: "doc3", email: "dr.layla@hospital.com", name: "Dr. Layla Farouk", role: "doctor",
    phone: "+20-11-33344455", status: "active", createdAt: "2026-09-05T10:00:00Z",
    specialty: "Dermatology", departmentId: "d4", departmentName: "Dermatology",
    licenseNumber: "EG-MED-2018-1234", bio: "Dermatologist specializing in skin allergies and cosmetic procedures.",
    yearsOfExperience: 8, rating: 4.7, consultationFee: 350,
  },
  {
    id: "doc4", email: "dr.hossam@hospital.com", name: "Dr. Hossam Adel", role: "doctor",
    phone: "+20-10-11122233", status: "active", createdAt: "2026-09-10T08:00:00Z",
    specialty: "Pediatrics", departmentId: "d5", departmentName: "Pediatrics",
    licenseNumber: "EG-MED-2012-5678", bio: "Pediatrician with focus on childhood respiratory diseases.",
    yearsOfExperience: 14, rating: 4.6, consultationFee: 250,
  },
];

export const adminUsers: User[] = [
  {
    id: "admin1", email: "admin@hospital.com", name: "Mohamed Rashed",
    role: "admin", status: "active", createdAt: "2026-08-01T08:00:00Z",
  },
];

// ── Consents ───────────────────────────────────────────────

export const consents: Consent[] = [
  { id: "c1", patientId: "p1", type: "telehealth", granted: true, grantedAt: "2026-10-01T10:05:00Z" },
  { id: "c2", patientId: "p1", type: "transcription", granted: true, grantedAt: "2026-10-01T10:05:00Z" },
  { id: "c3", patientId: "p1", type: "ai_processing", granted: true, grantedAt: "2026-10-01T10:05:00Z" },
  { id: "c4", patientId: "p2", type: "telehealth", granted: true, grantedAt: "2026-10-05T14:05:00Z" },
  { id: "c5", patientId: "p2", type: "transcription", granted: false, grantedAt: "2026-10-05T14:05:00Z" },
];

// ── Scheduling ─────────────────────────────────────────────

export const doctorAvailability: DoctorAvailability[] = [
  { id: "da1", doctorId: "doc1", dayOfWeek: 0, startTime: "09:00", endTime: "14:00", slotDuration: 30 },
  { id: "da2", doctorId: "doc1", dayOfWeek: 2, startTime: "09:00", endTime: "14:00", slotDuration: 30 },
  { id: "da3", doctorId: "doc1", dayOfWeek: 4, startTime: "09:00", endTime: "14:00", slotDuration: 30 },
  { id: "da4", doctorId: "doc2", dayOfWeek: 1, startTime: "10:00", endTime: "16:00", slotDuration: 45 },
  { id: "da5", doctorId: "doc2", dayOfWeek: 3, startTime: "10:00", endTime: "16:00", slotDuration: 45 },
  { id: "da6", doctorId: "doc3", dayOfWeek: 0, startTime: "11:00", endTime: "17:00", slotDuration: 20 },
  { id: "da7", doctorId: "doc3", dayOfWeek: 1, startTime: "11:00", endTime: "17:00", slotDuration: 20 },
  { id: "da8", doctorId: "doc4", dayOfWeek: 0, startTime: "08:00", endTime: "13:00", slotDuration: 30 },
  { id: "da9", doctorId: "doc4", dayOfWeek: 3, startTime: "08:00", endTime: "13:00", slotDuration: 30 },
];

export const appointments: Appointment[] = [
  {
    id: "apt1", patientId: "p1", patientName: "Ahmed Hassan",
    doctorId: "doc1", doctorName: "Dr. Sarah El-Masry", doctorSpecialty: "Internal Medicine",
    scheduledAt: "2026-11-28T09:00:00Z", duration: 30,
    status: "confirmed", type: "initial",
  },
  {
    id: "apt2", patientId: "p2", patientName: "Fatma Ali",
    doctorId: "doc2", doctorName: "Dr. Karim Nabil", doctorSpecialty: "Cardiology",
    scheduledAt: "2026-11-28T10:00:00Z", duration: 45,
    status: "scheduled", type: "initial",
  },
  {
    id: "apt3", patientId: "p3", patientName: "Omar Khaled",
    doctorId: "doc1", doctorName: "Dr. Sarah El-Masry", doctorSpecialty: "Internal Medicine",
    scheduledAt: "2026-11-28T10:30:00Z", duration: 30,
    status: "confirmed", type: "follow-up",
  },
  {
    id: "apt4", patientId: "p1", patientName: "Ahmed Hassan",
    doctorId: "doc3", doctorName: "Dr. Layla Farouk", doctorSpecialty: "Dermatology",
    scheduledAt: "2026-11-29T11:00:00Z", duration: 20,
    status: "scheduled", type: "initial",
  },
  {
    id: "apt5", patientId: "p4", patientName: "Mona Ibrahim",
    doctorId: "doc4", doctorName: "Dr. Hossam Adel", doctorSpecialty: "Pediatrics",
    scheduledAt: "2026-11-27T08:00:00Z", duration: 30,
    status: "completed", type: "initial",
  },
  {
    id: "apt6", patientId: "p2", patientName: "Fatma Ali",
    doctorId: "doc1", doctorName: "Dr. Sarah El-Masry", doctorSpecialty: "Internal Medicine",
    scheduledAt: "2026-11-25T09:30:00Z", duration: 30,
    status: "completed", type: "initial",
  },
];

// ── Before Visit ───────────────────────────────────────────

export const intakeForms: IntakeForm[] = [
  {
    id: "if1", appointmentId: "apt1", patientId: "p1",
    rawText: "I've been having persistent headaches for the past two weeks, mostly in the morning. Sometimes I feel dizzy when I stand up. I also noticed my blood pressure readings at home have been higher than usual, around 150/95.",
    structuredComplaint: "Chief Complaint: Persistent morning headaches for 2 weeks with orthostatic dizziness. Associated finding: Elevated home BP readings (~150/95 mmHg). Duration: 2 weeks.",
    confirmedByPatient: true, createdAt: "2026-11-27T08:00:00Z",
  },
  {
    id: "if2", appointmentId: "apt2", patientId: "p2",
    rawText: "I've been experiencing chest tightness and shortness of breath during exercise. It started about a month ago and seems to be getting worse. My mother has a history of heart disease.",
    structuredComplaint: "Chief Complaint: Exertional chest tightness and dyspnea, progressive over 1 month. Family history: Maternal heart disease. Trend: Worsening.",
    confirmedByPatient: true, createdAt: "2026-11-27T09:00:00Z",
  },
  {
    id: "if3", appointmentId: "apt3", patientId: "p3",
    rawText: "Follow-up for my diabetes management. My recent HbA1c was 7.8%. I've been having trouble keeping my blood sugar stable in the afternoons.",
    confirmedByPatient: false, createdAt: "2026-11-27T10:00:00Z",
  },
];

export const referrals: Referral[] = [
  {
    id: "ref1", patientId: "p2", fromDoctor: "Dr. Ahmed Fathy",
    fromHospital: "Ain Shams University Hospital",
    reason: "Suspected cardiac condition requiring specialist evaluation. Patient presenting with exertional chest tightness.",
    date: "2026-11-15",
  },
];

export const documents: Document[] = [
  {
    id: "doc-f1", patientId: "p1", appointmentId: "apt1",
    name: "Blood_Test_Results_Nov2026.pdf", type: "lab_result",
    fileUrl: "/files/blood-test.pdf", fileSize: "1.2 MB",
    uploadedAt: "2026-11-27T07:30:00Z", isExternal: false,
    extractedText: "Complete Blood Count: WBC 7.2, RBC 4.8, Hgb 14.2, Plt 250. Kidney Function: Creatinine 1.1, BUN 18. Lipid Panel: Total Cholesterol 220, LDL 140, HDL 45, Triglycerides 180.",
  },
  {
    id: "doc-f2", patientId: "p1", appointmentId: "apt1",
    name: "Previous_ECG_Report.pdf", type: "other",
    fileUrl: "/files/ecg-report.pdf", fileSize: "0.8 MB",
    uploadedAt: "2026-11-27T07:35:00Z", isExternal: false,
  },
  {
    id: "doc-f3", patientId: "p2", appointmentId: "apt2",
    name: "Referral_Letter_AinShams.pdf", type: "referral_letter",
    fileUrl: "/files/referral.pdf", fileSize: "0.5 MB",
    uploadedAt: "2026-11-27T08:00:00Z", isExternal: true,
    extractedText: "Referral from Dr. Ahmed Fathy, Ain Shams University Hospital. Patient: Fatma Ali. Reason: Exertional chest tightness, possible cardiac etiology. Recommend echocardiography and stress test.",
  },
  {
    id: "doc-f4", patientId: "p2",
    name: "Chest_XRay_Oct2026.pdf", type: "imaging",
    fileUrl: "/files/chest-xray.pdf", fileSize: "3.5 MB",
    uploadedAt: "2026-11-20T10:00:00Z", isExternal: true,
  },
  {
    id: "doc-f5", patientId: "p3", appointmentId: "apt3",
    name: "HbA1c_Lab_Report.pdf", type: "lab_result",
    fileUrl: "/files/hba1c.pdf", fileSize: "0.4 MB",
    uploadedAt: "2026-11-26T15:00:00Z", isExternal: false,
    extractedText: "HbA1c: 7.8%. Fasting Glucose: 165 mg/dL. Post-prandial Glucose: 220 mg/dL.",
  },
];

// ── Clinical Data ──────────────────────────────────────────

export const observations: Observation[] = [
  { id: "obs1", patientId: "p1", type: "Blood Pressure", value: "150/95", unit: "mmHg", source: "platform", verified: true, verifiedBy: "doc1", date: "2026-11-27" },
  { id: "obs2", patientId: "p1", type: "Total Cholesterol", value: "220", unit: "mg/dL", source: "platform", verified: true, verifiedBy: "doc1", date: "2026-11-27" },
  { id: "obs3", patientId: "p1", type: "LDL", value: "140", unit: "mg/dL", source: "platform", verified: false, date: "2026-11-27" },
  { id: "obs4", patientId: "p1", type: "HDL", value: "45", unit: "mg/dL", source: "platform", verified: false, date: "2026-11-27" },
  { id: "obs5", patientId: "p2", type: "Blood Pressure", value: "130/85", unit: "mmHg", source: "external", verified: true, verifiedBy: "doc2", date: "2026-11-15" },
  { id: "obs6", patientId: "p3", type: "HbA1c", value: "7.8", unit: "%", source: "platform", verified: true, verifiedBy: "doc1", date: "2026-11-26" },
  { id: "obs7", patientId: "p3", type: "Fasting Glucose", value: "165", unit: "mg/dL", source: "platform", verified: false, date: "2026-11-26" },
];

export const imagingStudies: ImagingStudy[] = [
  { id: "img1", patientId: "p2", type: "Chest X-Ray", description: "PA and Lateral views", date: "2026-10-20", status: "reported" },
  { id: "img2", patientId: "p2", type: "Echocardiogram", description: "Pending — scheduled for pre-visit assessment", date: "2026-11-28", status: "pending" },
];

// ── Consultations & Transcripts ────────────────────────────

export const consultations: Consultation[] = [
  { id: "cons1", appointmentId: "apt5", patientId: "p4", doctorId: "doc4", startedAt: "2026-11-27T08:00:00Z", endedAt: "2026-11-27T08:25:00Z", status: "completed" },
  { id: "cons2", appointmentId: "apt6", patientId: "p2", doctorId: "doc1", startedAt: "2026-11-25T09:30:00Z", endedAt: "2026-11-25T09:55:00Z", status: "completed" },
];

export const sessionTranscripts: SessionTranscript[] = [
  {
    id: "tr1", consultationId: "cons1",
    segments: [
      { speaker: "doctor", text: "Good morning, Mona. How are you feeling today?", timestamp: "2026-11-27T08:00:30Z" },
      { speaker: "patient", text: "Good morning, Doctor. My child has had a persistent cough for about a week now.", timestamp: "2026-11-27T08:00:45Z" },
      { speaker: "doctor", text: "Is it a dry cough or productive? Any fever?", timestamp: "2026-11-27T08:01:00Z" },
      { speaker: "patient", text: "It's mostly dry, especially at night. Low-grade fever, around 37.5.", timestamp: "2026-11-27T08:01:20Z" },
      { speaker: "doctor", text: "Any history of asthma or allergies in the family?", timestamp: "2026-11-27T08:01:40Z" },
      { speaker: "patient", text: "Yes, I have allergic rhinitis myself.", timestamp: "2026-11-27T08:01:55Z" },
    ],
  },
];

// ── SOAP Notes ─────────────────────────────────────────────

export const soapNotes: SOAPNote[] = [
  {
    id: "soap1", consultationId: "cons1", appointmentId: "apt5",
    subjective: "Mother reports persistent dry cough in child for 1 week, worse at night. Low-grade fever (37.5°C). Family history of allergic rhinitis (mother).",
    objective: "Vitals: Temp 37.4°C, HR 95, RR 22. Chest auscultation: Bilateral scattered wheezes, no crackles. Throat mildly erythematous. Ears clear.",
    assessment: "Suspected viral upper respiratory infection with reactive airway disease. Consider allergic component given family history.",
    plan: "1. Salbutamol inhaler 2 puffs PRN for wheezing\n2. Paracetamol syrup for fever\n3. Monitor for 5 days\n4. Return if fever persists >3 days or breathing worsens\n5. Consider allergy testing if recurrent",
    status: "signed", signedBy: "doc4", signedAt: "2026-11-27T08:30:00Z", version: 1,
  },
  {
    id: "soap2", consultationId: "cons2", appointmentId: "apt6",
    subjective: "Patient reports occasional mild headaches and fatigue over the past month. No chest pain or palpitations. Diet has been irregular.",
    objective: "Vitals: BP 128/82, HR 78, Temp 36.8°C. General appearance: Well-nourished, no acute distress. Cardiovascular: Regular rate and rhythm.",
    assessment: "Tension-type headaches likely related to stress and irregular meals. Blood pressure within acceptable range.",
    plan: "1. Regular meals and hydration\n2. Stress management counseling\n3. OTC analgesic as needed\n4. Follow-up in 4 weeks\n5. Lab work: CBC, metabolic panel",
    status: "signed", signedBy: "doc1", signedAt: "2026-11-25T10:00:00Z", version: 1,
  },
];

// ── Prescriptions ──────────────────────────────────────────

export const prescriptions: Prescription[] = [
  {
    id: "rx1", consultationId: "cons1", patientId: "p4", doctorId: "doc4", date: "2026-11-27",
    items: [
      { id: "rxi1", medication: "Salbutamol Inhaler", dosage: "100mcg", frequency: "2 puffs as needed", duration: "14 days", instructions: "Use with spacer device" },
      { id: "rxi2", medication: "Paracetamol Syrup", dosage: "250mg/5ml", frequency: "Every 6 hours as needed", duration: "5 days", instructions: "For fever above 38°C" },
    ],
    notes: "Monitor response to inhaler. Return if symptoms worsen.",
  },
];

// ── Follow-ups ─────────────────────────────────────────────

export const followUps: FollowUp[] = [
  { id: "fu1", appointmentId: "apt5", patientId: "p4", doctorId: "doc4", instructions: "Return if fever persists more than 3 days or breathing difficulty increases.", scheduledDate: "2026-12-05", status: "scheduled" },
  { id: "fu2", appointmentId: "apt6", patientId: "p2", doctorId: "doc1", instructions: "Follow-up with lab results. Maintain regular meals.", scheduledDate: "2026-12-20", status: "pending" },
];

// ── AI Jobs & Outputs ──────────────────────────────────────

export const aiJobs: AIJob[] = [
  { id: "aj1", serviceType: "intake_structuring", patientId: "p1", appointmentId: "apt1", status: "completed", createdAt: "2026-11-27T08:00:30Z", completedAt: "2026-11-27T08:00:35Z" },
  { id: "aj2", serviceType: "document_extraction", patientId: "p1", appointmentId: "apt1", status: "completed", createdAt: "2026-11-27T07:30:30Z", completedAt: "2026-11-27T07:30:40Z" },
  { id: "aj3", serviceType: "intake_structuring", patientId: "p2", appointmentId: "apt2", status: "completed", createdAt: "2026-11-27T09:00:30Z", completedAt: "2026-11-27T09:00:36Z" },
  { id: "aj4", serviceType: "outside_report_analysis", patientId: "p2", appointmentId: "apt2", status: "completed", createdAt: "2026-11-27T08:00:30Z", completedAt: "2026-11-27T08:00:45Z" },
  { id: "aj5", serviceType: "pre_consultation_summary", patientId: "p1", appointmentId: "apt1", status: "processing", createdAt: "2026-11-27T08:01:00Z" },
  { id: "aj6", serviceType: "live_session_summary", patientId: "p4", appointmentId: "apt5", status: "completed", createdAt: "2026-11-27T08:00:00Z", completedAt: "2026-11-27T08:25:00Z" },
  { id: "aj7", serviceType: "soap_draft", patientId: "p4", appointmentId: "apt5", status: "completed", createdAt: "2026-11-27T08:25:30Z", completedAt: "2026-11-27T08:26:00Z" },
  { id: "aj8", serviceType: "document_extraction", patientId: "p3", appointmentId: "apt3", status: "queued", createdAt: "2026-11-27T10:00:30Z" },
  { id: "aj9", serviceType: "history_summarization", patientId: "p2", status: "failed", createdAt: "2026-11-27T09:30:00Z", error: "Timeout: LLM service did not respond within 30s" },
];

export const aiOutputs: AIOutput[] = [
  {
    id: "ao1", jobId: "aj1", serviceType: "intake_structuring",
    content: "Chief Complaint: Persistent morning headaches for 2 weeks with orthostatic dizziness. Associated finding: Elevated home BP readings (~150/95 mmHg). Duration: 2 weeks.",
    modelName: "gemini-2.0-flash", modelVersion: "2026-10", confidence: 0.92,
    reviewStatus: "approved", reviewedBy: "p1", reviewedAt: "2026-11-27T08:05:00Z",
  },
  {
    id: "ao2", jobId: "aj2", serviceType: "document_extraction",
    content: "Extracted from Blood_Test_Results_Nov2026.pdf:\n- WBC: 7.2 (normal)\n- RBC: 4.8 (normal)\n- Hemoglobin: 14.2 g/dL (normal)\n- Platelets: 250 (normal)\n- Creatinine: 1.1 mg/dL (normal)\n- BUN: 18 mg/dL (normal)\n- Total Cholesterol: 220 mg/dL (borderline high)\n- LDL: 140 mg/dL (borderline high)\n- HDL: 45 mg/dL (low)\n- Triglycerides: 180 mg/dL (borderline high)",
    modelName: "gemini-2.0-flash", modelVersion: "2026-10", confidence: 0.95,
    reviewStatus: "pending",
  },
  {
    id: "ao3", jobId: "aj3", serviceType: "intake_structuring",
    content: "Chief Complaint: Exertional chest tightness and dyspnea, progressive over 1 month. Family history: Maternal heart disease. Trend: Worsening.",
    modelName: "gemini-2.0-flash", modelVersion: "2026-10", confidence: 0.89,
    reviewStatus: "approved", reviewedBy: "p2", reviewedAt: "2026-11-27T09:10:00Z",
  },
  {
    id: "ao4", jobId: "aj4", serviceType: "outside_report_analysis",
    content: "Source: Ain Shams University Hospital, Dr. Ahmed Fathy\nType: Referral letter\nFindings: Patient presenting with exertional chest tightness. Recommend echocardiography and stress test.\nValues: BP at referral: 130/85 mmHg\nNote: All values marked as EXTERNAL and UNVERIFIED.",
    modelName: "gemini-2.0-flash", modelVersion: "2026-10", confidence: 0.88,
    reviewStatus: "pending",
  },
  {
    id: "ao5", jobId: "aj7", serviceType: "soap_draft",
    content: "SOAP Note Draft — ready for doctor review.",
    modelName: "gemini-2.0-flash", modelVersion: "2026-10", confidence: 0.91,
    reviewStatus: "approved", reviewedBy: "doc4", reviewedAt: "2026-11-27T08:28:00Z",
  },
];

// ── Notifications ──────────────────────────────────────────

export const notifications: Notification[] = [
  { id: "n1", userId: "p1", title: "Appointment Confirmed", message: "Your appointment with Dr. Sarah El-Masry on Nov 28 at 9:00 AM has been confirmed.", type: "appointment", read: false, createdAt: "2026-11-27T15:00:00Z" },
  { id: "n2", userId: "p1", title: "Document Processed", message: "Your blood test results have been processed and are ready for review.", type: "result", read: true, createdAt: "2026-11-27T07:35:00Z" },
  { id: "n3", userId: "p1", title: "New Appointment Available", message: "You have a new appointment with Dr. Layla Farouk on Nov 29.", type: "appointment", read: false, createdAt: "2026-11-26T18:00:00Z" },
  { id: "n4", userId: "doc1", title: "New Patient", message: "Ahmed Hassan has booked an appointment for tomorrow at 9:00 AM.", type: "appointment", read: false, createdAt: "2026-11-27T15:00:00Z" },
  { id: "n5", userId: "doc1", title: "Pre-Visit Brief Ready", message: "The AI pre-consultation summary for Ahmed Hassan is ready for review.", type: "result", read: false, createdAt: "2026-11-27T15:30:00Z" },
  { id: "n6", userId: "doc1", title: "Values Need Verification", message: "3 unverified observations from lab results for Ahmed Hassan require your review.", type: "result", read: false, createdAt: "2026-11-27T07:40:00Z" },
  { id: "n7", userId: "admin1", title: "AI Job Failed", message: "History summarization job for Fatma Ali failed: LLM timeout.", type: "system", read: false, createdAt: "2026-11-27T09:30:30Z" },
  { id: "n8", userId: "p2", title: "Appointment Reminder", message: "Reminder: You have an appointment with Dr. Karim Nabil tomorrow at 10:00 AM.", type: "reminder", read: false, createdAt: "2026-11-27T18:00:00Z" },
];

// ── Audit Logs ─────────────────────────────────────────────

export const auditLogs: AuditLog[] = [
  { id: "al1", userId: "p1", userName: "Ahmed Hassan", action: "CREATE", resource: "intake_forms", resourceId: "if1", details: "Patient submitted intake form for appointment apt1", timestamp: "2026-11-27T08:00:00Z", ipAddress: "197.52.xxx.xxx" },
  { id: "al2", userId: "p1", userName: "Ahmed Hassan", action: "UPLOAD", resource: "documents", resourceId: "doc-f1", details: "Patient uploaded Blood_Test_Results_Nov2026.pdf", timestamp: "2026-11-27T07:30:00Z", ipAddress: "197.52.xxx.xxx" },
  { id: "al3", userId: "doc1", userName: "Dr. Sarah El-Masry", action: "VIEW", resource: "patients", resourceId: "p1", details: "Doctor viewed patient record for Ahmed Hassan", timestamp: "2026-11-27T08:10:00Z", ipAddress: "10.0.xxx.xxx" },
  { id: "al4", userId: "doc4", userName: "Dr. Hossam Adel", action: "SIGN", resource: "soap_notes", resourceId: "soap1", details: "Doctor signed SOAP note for appointment apt5", timestamp: "2026-11-27T08:30:00Z", ipAddress: "10.0.xxx.xxx" },
  { id: "al5", userId: "admin1", userName: "Mohamed Rashed", action: "UPDATE", resource: "roles", resourceId: "r2", details: "Admin updated Doctor role permissions", timestamp: "2026-11-26T14:00:00Z", ipAddress: "10.0.xxx.xxx" },
  { id: "al6", userId: "doc1", userName: "Dr. Sarah El-Masry", action: "VERIFY", resource: "observations", resourceId: "obs1", details: "Doctor verified Blood Pressure observation for Ahmed Hassan", timestamp: "2026-11-27T08:12:00Z", ipAddress: "10.0.xxx.xxx" },
  { id: "al7", userId: "p2", userName: "Fatma Ali", action: "UPLOAD", resource: "documents", resourceId: "doc-f3", details: "Patient uploaded referral letter from Ain Shams University Hospital", timestamp: "2026-11-27T08:00:00Z", ipAddress: "197.53.xxx.xxx" },
];

// ── Pre-Visit Briefs ───────────────────────────────────────

export const preVisitBriefs: PreVisitBrief[] = [
  {
    appointmentId: "apt1",
    patientName: "Ahmed Hassan",
    intakeSummary: "Patient reports persistent morning headaches for 2 weeks with dizziness on standing. Home BP readings elevated at ~150/95 mmHg.",
    historySummary: "Male, 36 years old. Known allergy to Penicillin. No prior hospitalizations on record. First visit to this platform.",
    extractedValues: [
      { id: "obs1", patientId: "p1", type: "Blood Pressure", value: "150/95", unit: "mmHg", source: "platform", verified: true, verifiedBy: "doc1", date: "2026-11-27" },
      { id: "obs2", patientId: "p1", type: "Total Cholesterol", value: "220", unit: "mg/dL", source: "platform", verified: true, verifiedBy: "doc1", date: "2026-11-27" },
      { id: "obs3", patientId: "p1", type: "LDL", value: "140", unit: "mg/dL", source: "platform", verified: false, date: "2026-11-27" },
    ],
    riskFlags: ["Elevated BP — confirm in-office reading", "Borderline high LDL and total cholesterol"],
  },
];

// ── Dashboard Stats ────────────────────────────────────────

export const adminStats = {
  totalPatients: 5,
  totalDoctors: 4,
  totalAppointments: 6,
  appointmentsToday: 3,
  completedToday: 1,
  aiJobsToday: 9,
  aiJobsCompleted: 6,
  aiJobsFailed: 1,
  aiJobsProcessing: 1,
  aiJobsQueued: 1,
  activeUsers: 8,
};

export const doctorStats = {
  todayAppointments: 3,
  completedToday: 1,
  pendingReviews: 4,
  unverifiedValues: 3,
};

export const patientStats = {
  upcomingAppointments: 2,
  documentsUploaded: 2,
  unreadNotifications: 2,
};
