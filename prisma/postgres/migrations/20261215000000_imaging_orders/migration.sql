-- CreateTable
CREATE TABLE "ImagingOrder" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "modality" TEXT NOT NULL,
    "bodyPart" TEXT NOT NULL,
    "clinicalQuestion" TEXT NOT NULL,
    "urgency" TEXT NOT NULL DEFAULT 'routine',
    "contrast" BOOLEAN NOT NULL DEFAULT false,
    "safetyWarnings" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'requested',
    "studyId" TEXT,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImagingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ImagingOrder_number_key" ON "ImagingOrder"("number");

-- CreateIndex
CREATE UNIQUE INDEX "ImagingOrder_studyId_key" ON "ImagingOrder"("studyId");

-- CreateIndex
CREATE INDEX "ImagingOrder_patientId_createdAt_idx" ON "ImagingOrder"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "ImagingOrder_doctorId_status_idx" ON "ImagingOrder"("doctorId", "status");

-- AddForeignKey
ALTER TABLE "ImagingOrder" ADD CONSTRAINT "ImagingOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "PatientProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImagingOrder" ADD CONSTRAINT "ImagingOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImagingOrder" ADD CONSTRAINT "ImagingOrder_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ImagingStudy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

