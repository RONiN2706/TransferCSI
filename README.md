# TransferCSI

A web app for sharing large files with temporary codes. Made for the second Task of Web-Dev domain in CSI Interactions.

## Features

- Email and password authentication
- Chunked uploads with a progress bar and resume
- 10-character sharing codes, valid for 24 hours
- SHA-256 verification of downloaded chunks
- Upload history with new code, revoke and delete actions
- Light and dark themes

## Tech stack

| Layer | Choice |
|---|---|
| Frontend and backend | Next.js, React, TypeScript |
| Authentication | Better Auth |
| Database | Postgres with Drizzle ORM |
| Object storage | Cloudflare R2 |
| Hosting | Vercel |

## Setup

### Prerequisites

- Node.js 20 or later
- A PostgreSQL database
- A Cloudflare account with R2 enabled

### 1. Install

```bash
git clone https://github.com/RONiN2706/TransferCSI.git
npm install
cp .env.example .env
```

### 2. Configure R2

1. Create a private bucket.
2. Create an API token with **Object Read & Write** access to that bucket.
3. Add the contents of `cors.json` under the bucket's **CORS Policy**.
4. Check that a lifecycle rule aborts incomplete multipart uploads.

### 3. Environment variables

this is the env setup I used for the project:
| Variable | Value |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Random secret variable |
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | From the R2 API token |
| `R2_SECRET_ACCESS_KEY` | From the R2 API token |
| `R2_BUCKET` | Bucket name in Cloudflare R2 |

### 4. Run

```bash
npm run db:push   # create the tables
npm run dev       # http://localhost:3000
```

## How it works

**Upload**

1. The browser requests an upload session, and the server opens an R2 multipart upload.
2. For each 8 MiB chunk, the browser computes a SHA-256 hash and sends it to the server.
3. The server stores the hash and returns a presigned URL for that chunk.
4. The browser uploads the chunk directly to R2, three chunks at a time.
5. The server checks the part count and total size, then completes the upload.
6. A sharing code is generated.

**Download**

1. The receiver signs in and enters the code.
2. The server validates it and returns the chunk hashes and a 5-minute signed URL.
3. The browser fetches byte ranges, verifies each against its hash and writes the file.

## Edge cases

| Case | Behaviour |
|---|---|
| Upload interrupted | Selecting the same file again sends only the missing chunks |
| File changed before resuming | Hash mismatch rejects the upload |
| Two identical "start upload" requests | A unique constraint keeps one session; the extra R2 upload is aborted |
| "Complete" called twice, or database update fails after R2 succeeds | The request can safely be repeated |
| Temporary network failure | Each chunk is attempted up to four times with increasing delays |
| Download URL expires mid-transfer | A new URL is requested and the chunk is retried |
| Corrupted chunk | The integrity check fails and the download is not saved as complete |
| Same receiver downloads again | Counted only once |
| More than 5 different receivers | Further receivers are refused |
| Code expired, revoked or replaced | No new download URLs are issued |
| Acting on another user's file | Returns "File not found" |
| Empty file or file over 5 GiB | Rejected |
| Deleting an unfinished upload | The multipart upload is aborted and its records removed |

### Known limitations

- **Memory use:** browsers without the File System Access API, such as Firefox and Safari, hold the whole file in memory. Very large files may fail there.
- **Rate limiting:** limited to code-based downloads (20 per minute per user), and held in memory, so it is not shared between Vercel instances.
- **Revocation delay:** a signed URL that has already been issued works for up to 5 minutes, unless the file is deleted from the R2 bucket.
- **Resume matching:** files are matched by name, size, modification time and type. A different file with the same values is rejected until the old entry is deleted.
- **Accounts:** there is no email verification or password reset (simple implementation, just didn'nt find it very important for a controlled task like this).