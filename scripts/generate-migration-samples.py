"""Generates synthetic demo data for the migration module (no real patients).

Output: sample-data/migration/{patients.csv, labs.csv, imaging.csv, fhir-bundle.json, dicom-*.dcm}
Run:    pip install pydicom numpy && python scripts/generate-migration-samples.py
The scenario is deterministic (seeded) and matches prisma/seed-migration.ts, which creates the
"already on the platform" patients the import is matched against.
"""
import csv, json, os, random, datetime
import numpy as np
import pydicom
from pydicom.dataset import Dataset, FileDataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, CTImageStorage, MRImageStorage, ComputedRadiographyImageStorage, generate_uid

random.seed(151)
OUT = os.path.join(os.path.dirname(__file__), "..", "sample-data", "migration")
os.makedirs(OUT, exist_ok=True)

MALE = ["أحمد", "محمد", "محمود", "مصطفى", "عمر", "يوسف", "كريم", "حسن", "علي", "إبراهيم", "خالد", "طارق", "سامح", "هاني", "وليد"]
FEMALE = ["فاطمة", "مريم", "نورهان", "سارة", "ياسمين", "هبة", "منى", "دينا", "رانيا", "آية", "شيماء", "نادية", "سلمى", "إيمان", "أسماء"]
FATHERS = ["محمد", "أحمد", "عبد الله", "عبد الرحمن", "حسين", "سيد", "جمال", "صلاح", "فتحي", "رمضان", "عادل", "شريف", "سمير"]
FAMILY = ["السيد", "عبد العزيز", "الشافعي", "المصري", "النجار", "حسانين", "عبد الفتاح", "الجمال", "منصور", "سليمان", "رضوان", "البنا"]
GOVS = ["01", "01", "01", "21", "21", "02", "12", "13", "14", "16", "17", "24"]

def nid(dob: datetime.date, male: bool) -> str:
    century = "2" if dob.year < 2000 else "3"
    seq = f"{random.randint(0, 99):02d}{random.randint(0, 9)}"
    g = random.choice([1, 3, 5, 7, 9] if male else [0, 2, 4, 6, 8])
    return f"{century}{dob:%y%m%d}{random.choice(GOVS)}{seq}{g}{random.randint(1, 9)}"

def person(i):
    male = i % 2 == 0
    first = random.choice(MALE if male else FEMALE)
    name = f"{first} {random.choice(FATHERS)} {random.choice(FATHERS)} {random.choice(FAMILY)}"
    dob = datetime.date(1950, 1, 1) + datetime.timedelta(days=random.randint(0, 365 * 55))
    phone = "01" + random.choice("0125") + "".join(random.choice("0123456789") for _ in range(8))
    return {"name": name, "dob": dob, "male": male, "nid": nid(dob, male), "phone": phone, "mrn": f"{240000 + i}"}

people = [person(i) for i in range(48)]

# ── Scenario hooks (kept in sync with prisma/seed-migration.ts) ──
# people[0..2]: already on the platform with the same national ID  -> "matched"
# people[3]:    on the platform WITHOUT national ID, same name/DOB  -> "review" (probabilistic)
# people[4]:    same national ID as a platform patient but a different name -> "review"
SEED = {"same_nid": [people[0], people[1], people[2]], "fuzzy": people[3], "nid_conflict": people[4]}
json.dump({k: ([{**p, "dob": p["dob"].isoformat()} for p in v] if isinstance(v, list) else {**v, "dob": v["dob"].isoformat()})
           for k, v in SEED.items()}, open(os.path.join(OUT, "seed-scenario.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)

ar_digits = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
rows = []
for i, p in enumerate(people[:40]):
    dob = p["dob"].strftime("%d/%m/%Y")  # Egyptian day-first format
    row = {"رقم الملف": p["mrn"], "الرقم القومي": p["nid"], "الاسم": p["name"], "تاريخ الميلاد": dob,
           "النوع": "ذكر" if p["male"] else "أنثى", "الموبايل": p["phone"],
           "فصيلة الدم": random.choice(["A+", "O+", "B+", "AB+", "O-", ""]),
           "الحساسية": random.choice(["", "", "بنسلين", "سلفا", "بنسلين; أسبرين"]),
           "أمراض مزمنة": random.choice(["", "سكر", "ضغط", "سكر; ضغط", "ربو"])}
    if i == 3:   # legacy record: no national ID on file
        row["الرقم القومي"] = ""
        row["اسم"] = None
        row["الاسم"] = p["name"].replace("عبد ", "عبد")  # spelled slightly differently
    if i == 6:   row["الرقم القومي"] = row["الرقم القومي"].translate(ar_digits)  # Arabic-Indic digits
    if i == 7:   row["الرقم القومي"] = row["الرقم القومي"][:12]                 # truncated -> rejected
    if i == 8:   row["الرقم القومي"] = "4" + row["الرقم القومي"][1:]            # bad century -> rejected
    if i == 9:   row["تاريخ الميلاد"] = "01/01/1990"                              # DOB disagrees with NID -> warning
    if i == 10:  row["الموبايل"] = "123"                                          # bad phone -> warning
    row.pop("اسم", None)
    rows.append(row)
# duplicates inside the same export (same patient registered twice)
for j in (11, 12, 13):
    d = dict(rows[j]); d["رقم الملف"] = str(int(d["رقم الملف"]) + 900); rows.append(d)
with open(os.path.join(OUT, "patients.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

# ── labs.csv: hospital-local test codes; "ESR-W" is unknown and must be mapped in the wizard ──
TESTS = [("FBS", 70, 180, "mg/dL"), ("HbA1c", 4.8, 10.5, "%"), ("Hb", 9.5, 16.5, "g/dL"), ("Creat", 0.6, 2.1, "mg/dL"),
         ("سكر تراكمي", 5, 9, "%"), ("SGPT", 10, 80, "U/L"), ("LDL", 70, 190, "mg/dL"), ("TSH", 0.4, 6, "mIU/L"), ("ESR-W", 5, 60, "mm/h")]
labs = []
for p in people[:20]:
    for _ in range(4):
        code, lo, hi, unit = random.choice(TESTS)
        d = datetime.date(2025, 1, 1) + datetime.timedelta(days=random.randint(0, 600))
        labs.append({"MRN": p["mrn"], "National ID": p["nid"] if random.random() < 0.5 else "", "Test": code,
                     "Result": round(random.uniform(lo, hi), 1), "Unit": unit, "Date": d.strftime("%d/%m/%Y")})
labs.append(dict(labs[0]))                                                         # exact duplicate row
labs.append({"MRN": "999999", "National ID": "", "Test": "FBS", "Result": 110, "Unit": "mg/dL", "Date": "05/05/2025"})  # unknown patient
labs.append({"MRN": people[1]["mrn"], "National ID": "", "Test": "Hb", "Result": "N/A", "Unit": "g/dL", "Date": "05/05/2025"})  # not a number
with open(os.path.join(OUT, "labs.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(labs[0].keys())); w.writeheader(); w.writerows(labs)

# ── imaging.csv: RIS export from a radiology center (accession numbers, not all have UIDs) ──
EXAMS = [("CT", "CT Chest without contrast", "CHEST"), ("MRI", "MRI Brain", "HEAD"), ("X-Ray", "Chest X-ray PA", "CHEST"),
         ("سونار", "Abdominal ultrasound", "ABDOMEN"), ("CT", "CT Abdomen & Pelvis with contrast", "ABDOMEN")]
img = []
for k, p in enumerate(people[:12] + people[40:44]):   # 40..43 are new to the platform (radiology-only patients)
    mod, desc, part = random.choice(EXAMS)
    d = datetime.date(2025, 3, 1) + datetime.timedelta(days=random.randint(0, 400))
    img.append({"Accession": f"RAD{70000 + k}", "Study UID": generate_uid() if k % 3 else "", "MRN": p["mrn"],
                "National ID": p["nid"], "Patient Name": p["name"], "Modality": mod, "Exam": desc, "Body Part": part,
                "Exam Date": d.isoformat(), "Report": f"Impression: no acute findings on {desc.lower()}." if k % 2 else ""})
with open(os.path.join(OUT, "imaging.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(img[0].keys())); w.writeheader(); w.writerows(img)

# ── fhir-bundle.json: what a modern HIS exports (FHIR R4 transaction bundle) ──
entries = []
for i, p in enumerate(people[20:30]):
    pid = f"urn:uuid:p-{i}"
    given, *rest = p["name"].split(" ")
    entries.append({"fullUrl": pid, "resource": {
        "resourceType": "Patient", "id": f"p-{i}",
        "identifier": [{"system": "http://eg.gov/national-id", "value": p["nid"]},
                       {"system": "urn:kasr-alainy:mrn", "type": {"coding": [{"code": "MR"}]}, "value": p["mrn"]}],
        "name": [{"use": "official", "text": p["name"]}], "gender": "male" if p["male"] else "female",
        "birthDate": p["dob"].isoformat(), "telecom": [{"system": "phone", "value": p["phone"]}]}})
    for j in range(2):
        code, lo, hi, unit = random.choice(TESTS[:8])
        loinc = {"FBS": "1558-6", "HbA1c": "4548-4", "Hb": "718-7", "Creat": "2160-0", "سكر تراكمي": "4548-4", "SGPT": "1742-6", "LDL": "2089-1", "TSH": "3016-3"}[code]
        entries.append({"fullUrl": f"urn:uuid:o-{i}-{j}", "resource": {
            "resourceType": "Observation", "status": "final",
            "code": {"coding": [{"system": "http://loinc.org", "code": loinc}, {"system": "urn:kasr-alainy:lab", "code": code}], "text": code},
            "subject": {"reference": pid},
            "effectiveDateTime": f"2025-{random.randint(1, 12):02d}-{random.randint(1, 28):02d}T09:30:00+02:00",
            "valueQuantity": {"value": round(random.uniform(lo, hi), 1), "unit": unit}}})
uid = generate_uid()
entries.append({"fullUrl": "urn:uuid:img-1", "resource": {
    "resourceType": "ImagingStudy", "status": "available", "subject": {"reference": "urn:uuid:p-0"},
    "identifier": [{"system": "urn:dicom:uid", "value": f"urn:oid:{uid}"}], "started": "2025-06-12T11:00:00+02:00",
    "modality": [{"system": "http://dicom.nema.org/resources/ontology/DCM", "code": "CT"}],
    "description": "CT Chest HRCT", "numberOfInstances": 240,
    "series": [{"uid": generate_uid(), "modality": {"code": "CT"}, "bodySite": {"display": "Chest"}}]}})
entries.append({"fullUrl": "urn:uuid:rep-1", "resource": {
    "resourceType": "DiagnosticReport", "status": "final", "code": {"text": "CT Chest report"},
    "subject": {"reference": "urn:uuid:p-0"}, "imagingStudy": [{"reference": "urn:uuid:img-1"}],
    "conclusion": "Mild bilateral basal ground-glass opacities. No consolidation or effusion."}})
entries.append({"fullUrl": "urn:uuid:x", "resource": {"resourceType": "MedicationRequest", "status": "active"}})  # unsupported -> skipped
json.dump({"resourceType": "Bundle", "type": "transaction", "entry": entries},
          open(os.path.join(OUT, "fhir-bundle.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)

# ── DICOM files: a CT study with 2 slices, an MR, and a CR whose PatientID is the hospital MRN ──
def dcm(path, p, sop_class, modality, study_uid, desc, part, instance, study_date, patient_id=None):
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = sop_class
    meta.MediaStorageSOPInstanceUID = generate_uid()
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds = FileDataset(path, {}, file_meta=meta, preamble=b"\0" * 128)
    ds.SpecificCharacterSet = "ISO_IR 192"   # UTF-8, so Arabic names survive
    ds.SOPClassUID = sop_class; ds.SOPInstanceUID = meta.MediaStorageSOPInstanceUID
    ds.PatientName = p["name"].replace(" ", "^", 1); ds.PatientID = patient_id or p["nid"]
    ds.PatientBirthDate = p["dob"].strftime("%Y%m%d"); ds.PatientSex = "M" if p["male"] else "F"
    ds.StudyInstanceUID = study_uid; ds.SeriesInstanceUID = generate_uid(); ds.StudyID = "1"
    ds.StudyDate = study_date; ds.StudyTime = "101500"; ds.AccessionNumber = f"RC{random.randint(10000, 99999)}"
    ds.Modality = modality; ds.StudyDescription = desc; ds.BodyPartExamined = part
    ds.SeriesNumber = 1; ds.InstanceNumber = instance
    ds.Rows = ds.Columns = 64; ds.SamplesPerPixel = 1; ds.PhotometricInterpretation = "MONOCHROME2"
    ds.BitsAllocated = 16; ds.BitsStored = 12; ds.HighBit = 11; ds.PixelRepresentation = 0
    yy, xx = np.mgrid[0:64, 0:64]
    img = (np.exp(-((xx - 32) ** 2 + (yy - 32) ** 2) / (200 + 60 * instance)) * 3000).astype(np.uint16)
    ds.PixelData = img.tobytes()
    ds.save_as(path, enforce_file_format=True)

ct_uid = generate_uid()
dcm(os.path.join(OUT, "dicom-ct-001.dcm"), people[0], CTImageStorage, "CT", ct_uid, "CT Brain without contrast", "HEAD", 1, "20251102")
dcm(os.path.join(OUT, "dicom-ct-002.dcm"), people[0], CTImageStorage, "CT", ct_uid, "CT Brain without contrast", "HEAD", 2, "20251102")
dcm(os.path.join(OUT, "dicom-mr-001.dcm"), people[44], MRImageStorage, "MR", generate_uid(), "MRI Lumbar spine", "LSPINE", 1, "20251015")
dcm(os.path.join(OUT, "dicom-cr-001.dcm"), people[5], ComputedRadiographyImageStorage, "CR", generate_uid(), "Chest X-ray PA", "CHEST", 1, "20250920", patient_id=people[5]["mrn"])
print("written to", os.path.abspath(OUT)); print(sorted(os.listdir(OUT)))
