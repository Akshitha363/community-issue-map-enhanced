# Deployment Guide — Community Issue Map

## Cloud Architecture
- **Database:** MongoDB Atlas (replica set cluster — supports transactions natively)
- **Backend:** Render Web Service ([render.yaml](../render.yaml)) or Docker ([backend/Dockerfile](../backend/Dockerfile))
- **Frontend:** Vercel Next.js project ([frontend/vercel.json](../frontend/vercel.json)) or Docker ([frontend/Dockerfile](../frontend/Dockerfile))
- **Media Storage:** Local disk fallback is built-in; for persistent cloud media on ephemeral containers (like Render), attach a persistent disk or implement the Cloudinary adapter using `CLOUDINARY_*` placeholders.

## Steps
1. Create a MongoDB Atlas cluster, database user, and IP allowlist. Copy the `mongodb+srv://...` connection string.
2. Deploy `backend/` to Render with `MONGODB_URI`, generated `JWT_SECRET`, `CORS_ORIGINS` (exact Vercel origin), `COOKIE_SECURE=true`. Verify `GET /api/v1/health`.
3. Deploy `frontend/` to Vercel with root directory `frontend` and `NEXT_PUBLIC_API_URL=https://<your-api>/api/v1`.
4. Confirm login, CORS, Socket.IO connection, map loading, report submission, moderation, and coordinator resolution end to end.
