# Personalized Travel Itinerary Planner — SkillWallet Edition

A full-stack starter aligned with the SkillWallet brief:
- React + Vite frontend
- FastAPI backend
- Supabase authentication and database
- Groq AI itinerary generation (optional until API key is configured)
- Unsplash image support (optional)
- Vercel frontend and Render backend deployment configuration

## Important
This is a complete project scaffold, not a pre-deployed website. You must create your own Supabase, Groq, Unsplash, Vercel, Render and GitHub accounts/keys where needed. Never share API keys publicly or commit `.env` files.

## Folder structure
- `frontend/` — React + Vite website
- `backend/` — FastAPI service
- `supabase/schema.sql` — database tables and row-level security
- `render.yaml` — Render deployment blueprint
- `frontend/vercel.json` — Vercel SPA routing
- `.env.example` — configuration template

## 1. Supabase setup
1. Create a project at https://supabase.com.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Project Settings → API, copy the Project URL and anon/public key.
4. Put them in `frontend/.env` using `frontend/.env.example`.
5. Copy the service_role key only into `backend/.env`. Never put it in frontend code.
6. In Authentication → URL Configuration, add your Vercel URL to Site URL / Redirect URLs after deployment.

The app supports Supabase email/password sign-up and sign-in. Trips are saved per signed-in user. The database has row-level security policies.

## 2. Groq AI setup
1. Create an API key at https://console.groq.com.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set `GROQ_API_KEY`. The default model is `llama-3.3-70b-versatile`.
4. Without a key, the backend returns a clearly labelled demo itinerary so the app can still be tested.

## 3. Unsplash images (optional)
Create an Unsplash developer application at https://unsplash.com/developers and set `VITE_UNSPLASH_ACCESS_KEY` in `frontend/.env`.
If not configured, the app uses safe fallback image URLs.

## 4. Run locally (computer with Node.js and Python)
Backend:
```bash
cd backend
python -m venv .venv
# activate the environment, then:
pip install -r requirements.txt
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```
Frontend, in another terminal:
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```
Open the Vite URL shown in the terminal. Set `VITE_API_URL=http://localhost:8000` in `frontend/.env` if needed.

## 5. Deploy
### Backend on Render
1. Push this folder to a GitHub repository.
2. In Render, create a new Blueprint and select the repository (or create a Web Service).
3. `render.yaml` configures the FastAPI service.
4. Add these environment variables in Render:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET` (optional; service uses Supabase user lookup)
   - `GROQ_API_KEY`
   - `FRONTEND_ORIGIN` (your Vercel URL)
5. Copy the Render service URL.

### Frontend on Vercel
1. Import the same GitHub repository in Vercel.
2. Set Root Directory to `frontend`.
3. Build command: `npm run build`
4. Output directory: `dist`
5. Add environment variables:
   - `VITE_API_URL` = your Render service URL
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_UNSPLASH_ACCESS_KEY` (optional)
6. Deploy, then add the Vercel URL to `FRONTEND_ORIGIN` in Render and to Supabase Auth redirect settings.

## Notes about SkillWallet brief
- The brief's technical architecture specifies Vercel, Render, Supabase, Groq and Unsplash.
- The brief also mentions three Transformer models and `.keras` / `.pkl` files in system requirements, but does not identify model names, files, or a concrete inference workflow. This starter does not invent or load those unspecified models. The Groq integration is the generative-AI path described in the architecture.
- Render free services may sleep when idle; the first request after inactivity can be slower. Check current provider limits before deployment.
