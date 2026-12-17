# HR Policy Buddy — Version 1

A free-to-host HR policy Q&A website. Employees ask questions in simple language. The assistant answers using only policy text uploaded by the HR admin, and refers unsupported questions to HR.

## What is included

- `index.html`, `styles.css`, `app.js`: GitHub Pages website.
- `worker.js`: Cloudflare Worker API (admin authentication, policy storage, policy-grounded AI answers).
- `wrangler.toml`: Cloudflare deployment configuration.

## Important before you publish

This is a starter implementation, not a certified HR/legal system. Test it with sample policies and tricky questions before employees use it. Do not upload employee personal data, salary sheets, medical information, disciplinary records, or confidential individual case files. Upload only approved general policies.

Version 1 supports text-searchable PDFs and DOCX files up to 8 MB each and 180,000 extracted characters. Scanned/image-only PDFs need OCR before upload. Policy text is extracted in the browser and stored in Cloudflare KV. The original document is not stored.

The AI provider receives the employee's question and selected policy excerpts. Review the provider's current privacy, retention, and free-tier terms before using real company policies. Free-tier limits and availability can change.

## Architecture

- Frontend: GitHub Pages (static HTML/CSS/JS).
- Backend: Cloudflare Workers.
- Policy storage: Cloudflare Workers KV.
- AI: Gemini API, called only from the Worker. The API key is never placed in GitHub Pages code.

## Deployment

### 1. Create the GitHub website

1. Create a new public GitHub repository, for example `hr-policy-buddy`.
2. Upload `index.html`, `styles.css`, and `app.js` to the repository root.
3. In `app.js`, keep `API_BASE` blank for now. You will update it after deploying the Worker.
4. Open **Settings → Pages**.
5. Under Build and deployment, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
6. Your site will be published at `https://YOURUSERNAME.github.io/hr-policy-buddy/` (or your custom domain).

### 2. Create the Cloudflare backend

1. Create/sign in to a Cloudflare account.
2. Install Node.js (LTS) on your computer.
3. Open Terminal and install Wrangler:

   ```bash
   npm install -g wrangler
   wrangler login
   ```

4. Create a KV namespace:

   ```bash
   wrangler kv namespace create POLICIES
   ```

5. Copy the namespace ID from the command output into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.
6. In `wrangler.toml`, change `ALLOWED_ORIGIN` to your exact GitHub Pages origin, for example `https://YOURUSERNAME.github.io`. Do not add the repository path or a trailing slash.
7. From the project folder, set secrets:

   ```bash
   wrangler secret put ADMIN_PASSWORD
   wrangler secret put TOKEN_SECRET
   wrangler secret put GEMINI_API_KEY
   ```

   - `ADMIN_PASSWORD`: choose a long, unique password. Do not reuse your GitHub password.
   - `TOKEN_SECRET`: use a long random secret (at least 32 characters). You can generate one with `openssl rand -hex 32`.
   - `GEMINI_API_KEY`: create an API key in Google AI Studio. Check current availability, quotas, and terms for your account/region.

8. Deploy:

   ```bash
   wrangler deploy
   ```

9. Copy the Worker URL from the output, such as `https://hr-policy-buddy-api.YOURSUBDOMAIN.workers.dev`.

### 3. Connect GitHub Pages to the backend

1. Open `app.js`.
2. Replace:

   ```js
   const API_BASE = "YOUR_CLOUDFLARE_WORKER_URL";
   ```

   with your actual Worker URL:

   ```js
   const API_BASE = "https://hr-policy-buddy-api.YOURSUBDOMAIN.workers.dev";
   ```

3. Commit and push the change to GitHub.
4. Wait for GitHub Pages to redeploy.
5. Open the site and test a chat question. Then click **HR Admin**, sign in, and upload a test policy.

### 4. Update the backend later

After changing `worker.js` or `wrangler.toml`, run:

```bash
wrangler deploy
```

Secrets can be updated with `wrangler secret put SECRET_NAME`.

## Security notes

- Admin password and signing secret are stored as Cloudflare Worker secrets, not in the public repository.
- Admin sessions expire after 8 hours. Sign out when finished.
- The admin login is a single shared admin credential for Version 1. Anyone who has that password can manage policies.
- Keep the GitHub repository free of API keys, admin passwords, real policy text, and employee information.
- The site uses HTTPS when hosted on GitHub Pages and Cloudflare Workers.
- Cloudflare KV is not a full document-management system or audit log. Keep your authoritative policy files in your company's approved document repository and retain backups.
- Consider adding rate limiting, audit logs, stronger identity-based access, policy approval workflows, and version history before a wider company rollout.

## Test checklist

1. Upload a text-searchable sample leave policy.
2. Ask a question whose answer is explicitly in the policy. Check that the answer cites the policy name.
3. Ask something not covered, such as "Can I get a salary increase next month?" It should refer the employee to HR.
4. Ask a question with a number/date not in the policy. It must not invent one.
5. Sign out and confirm the admin panel requires the password again.
6. Try an incorrect password.
7. Remove a test policy and confirm it no longer appears in the library.

## Troubleshooting

- **"Website isn't connected yet"**: update `API_BASE` in `app.js`.
- **CORS error**: set `ALLOWED_ORIGIN` to the exact origin shown in the browser address bar before the first slash after the domain, then redeploy.
- **Admin sign-in fails**: check `ADMIN_PASSWORD` and `TOKEN_SECRET` Worker secrets.
- **AI service isn't configured**: set `GEMINI_API_KEY`.
- **Upload says it cannot extract text**: the PDF may be scanned/image-only. OCR it first or upload a text-based DOCX.
- **No policy answer**: check that the uploaded policy text actually contains the answer and test with a narrower question.

## Cost

GitHub Pages and Cloudflare Workers/KV have free tiers, but quotas and terms can change. Gemini API availability and quotas can also change. Usage beyond free limits may require payment. Check current pricing before public or company-wide use.
