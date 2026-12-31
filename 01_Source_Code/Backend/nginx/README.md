# NEXTCIV Local NGINX Load Balancer

Pairs with commit `89e3652` (`start:instance1` on `127.0.0.1:4101`, `start:instance2` on `127.0.0.1:4102`, `start:lb`).

## Prerequisites
1. **Build first:**
   ```powershell
   npm run build
   ```
2. **Set `SESSION_COOKIE_SECRET` in `01_Source_Code/Frontend/.env.local`** (required in `production` / `next start` mode so both `4101` and `4102` accept the same signed session cookies):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Also consider setting `TRUST_PROXY=true` and `PG_POOL_MAX=10` (two instances × 10 = 20 DB connections) in `01_Source_Code/Frontend/.env.local`.

## Start Everything (PowerShell)
1. Terminal 1 — Start both Next.js instances (`4101` & `4102`):
   ```powershell
   npm run start:lb
   ```
2. Terminal 2 — Validate & start NGINX on `http://127.0.0.1:8080`:
   ```powershell
   nginx -t -p 01_Source_Code/Backend/nginx -c nginx.conf
   nginx -p 01_Source_Code/Backend/nginx -c nginx.conf
   ```
3. Optional Terminal 3 — Start local Whisper STT (`127.0.0.1:8001`):
   ```powershell
   npm run dev:stt
   ```
4. Stop NGINX cleanly:
   ```powershell
   nginx -s quit -p 01_Source_Code/Backend/nginx -c nginx.conf
   ```

## Notes
- Responses include `X-Upstream: 127.0.0.1:4101` or `127.0.0.1:4102` so you can confirm round-robin load balancing.
- An optional TLS block on `127.0.0.1:8443` is included (commented) using `01_Source_Code/Frontend/certificates/localhost.pem`.
- In-memory rate limiting (`src/backend/security/rateLimit.ts`) is per Node process, so two instances effectively double the per-route ceiling unless NGINX `limit_req` is added.
