# File storage (T-007)

Uploaded files (lab results, reports, scans) never sit under `/public`. They go to an object store, chosen by `STORAGE_DRIVER`:

| Driver | When | Settings |
|---|---|---|
| `local` (default) | One server, demos, development | `UPLOAD_DIR` (default `./uploads`) |
| `s3` | More than one app server, or production | `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` |

The `s3` driver works with any S3-compatible service: AWS S3, Cloudflare R2, MinIO, DigitalOcean Spaces. Requests are signed with AWS Signature Version 4, written in `src/lib/sigv4.ts` and checked against the worked examples in the AWS documentation, so no storage SDK is installed. Every upload asks the bucket to encrypt the file (`x-amz-server-side-encryption: AES256`). Keep the bucket private, with public access blocked.

Examples:

```bash
# MinIO on the same network
STORAGE_DRIVER=s3 S3_ENDPOINT=http://minio:9000 S3_BUCKET=telehealth S3_FORCE_PATH_STYLE=true \
S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=...

# AWS S3 in Frankfurt
STORAGE_DRIVER=s3 S3_ENDPOINT=https://s3.eu-central-1.amazonaws.com S3_REGION=eu-central-1 S3_BUCKET=telehealth-prod \
S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=...
```

## Signed links

`GET /api/documents/{id}/link` checks that the caller may see the file, writes an audit entry and returns a link that works for 5 minutes without a session. The phone app uses it to open a result in its viewer.

- With `s3`, the link is a presigned link to the bucket, so the file doesn't pass through the app server.
- With `local`, the link is `/api/files/{token}?exp=&sig=`, signed with `FILE_LINK_SECRET` (or `SESSION_SECRET` when that isn't set). Changing the name, the file or the expiry breaks the signature.

`GET /api/documents/{id}/file` still streams the file through the app for the web viewer.

## Moving existing files to a bucket

The keys stay the same (`YYYY-MM/<uuid>.<ext>`), so copying the `uploads` folder into the bucket root is enough, for example `mc mirror ./uploads minio/telehealth` or `aws s3 sync ./uploads s3://telehealth-prod`, then switch `STORAGE_DRIVER`.

## Not done here

- The `s3` driver is tested against the AWS signing examples and a fake bucket, not a real one. Try it against a MinIO or R2 bucket before the pilot.
- DICOM import still stages files in a local folder while it parses them; only finished uploads go to the store.
