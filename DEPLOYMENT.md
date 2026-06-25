# Deployment Guide

This guide covers deploying the Lead Tracker application for public use.

## Option 1: Railway (Recommended - Easiest)

Railway provides PostgreSQL, Redis, and Node.js hosting in one platform with a generous free tier.

### Step 1: Prepare for Deployment

1. **Create a Railway account** at [railway.app](https://railway.app)

2. **Initialize Git repository** in your project:
```bash
cd C:\Users\prass\CascadeProjects\lead-tracker
git init
git add .
git commit -m "Initial commit"
```

3. **Push to GitHub**:
   - Create a new repository on GitHub
   - Push your code:
```bash
git remote add origin https://github.com/your-username/lead-tracker.git
git branch -M main
git push -u origin main
```

### Step 2: Deploy Backend on Railway

1. Go to Railway and click **"New Project"**
2. Select **"Deploy from GitHub repo"**
3. Choose your `lead-tracker` repository
4. Railway will detect it as a Node.js project

### Step 3: Add Services

1. **Add PostgreSQL**:
   - Click **"New Service"** → **"Database"** → **"PostgreSQL"**
   - Railway will provide a DATABASE_URL in the environment variables

2. **Add Redis**:
   - Click **"New Service"** → **"Database"** → **"Redis"**
   - Railway will provide REDIS_URL in environment variables

### Step 4: Configure Environment Variables

In your Railway project settings, add these environment variables:

```
DATABASE_URL = (auto-filled by Railway PostgreSQL)
REDIS_URL = (auto-filled by Railway Redis)
GMAIL_EMAIL = your-email@gmail.com
GMAIL_APP_PASSWORD = your-app-password
PORT = 5000
```

### Step 5: Update Backend for Railway

Modify `backend/server.js` to use Railway's Redis URL:

```javascript
const redis = new IORedis(process.env.REDIS_URL || {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT) || 6379,
});
```

Also add a `backend/.gitignore` file:
```
node_modules
.env
```

### Step 6: Run Database Migration

In Railway, open your backend service and go to the console:
```bash
npx prisma migrate deploy
npx prisma generate
```

### Step 7: Deploy Frontend on Vercel

1. **Create Vercel account** at [vercel.com](https://vercel.com)

2. **Install Vercel CLI** (optional):
```bash
npm i -g vercel
```

3. **Deploy frontend**:
```bash
cd frontend
vercel
```

Or use Vercel dashboard:
- Import your GitHub repository
- Set root directory to `frontend`
- Deploy

### Step 8: Update Frontend API URL

In `frontend/vite.config.js`, update the proxy for production:

```javascript
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  // Add this for production
  define: {
    'process.env.API_URL': JSON.stringify(process.env.API_URL || 'https://your-backend-url.railway.app'),
  },
});
```

Or update `frontend/src/App.jsx` to use environment variable:
```javascript
const API_BASE = import.meta.env.VITE_API_URL || '/api/leads';
```

Then in Vercel, add environment variable:
```
VITE_API_URL = https://your-backend-url.railway.app/api/leads
```

---

## Option 2: Render (Alternative)

Render is similar to Railway with good free tier support.

### Deploy Backend on Render

1. **Create Render account** at [render.com](https://render.com)

2. **Create PostgreSQL Database**:
   - Dashboard → New → PostgreSQL
   - Copy the internal database URL

3. **Create Redis Instance**:
   - Dashboard → New → Redis
   - Copy the Redis URL

4. **Create Web Service**:
   - Dashboard → New → Web Service
   - Connect your GitHub repository
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm run dev` or `node server.js`

5. **Add Environment Variables**:
```
DATABASE_URL = (from PostgreSQL)
REDIS_URL = (from Redis)
GMAIL_EMAIL = your-email@gmail.com
GMAIL_APP_PASSWORD = your-app-password
PORT = 5000
```

6. **Run Migration**:
   - In Render web service → Shell
   - Run: `npx prisma migrate deploy && npx prisma generate`

### Deploy Frontend on Vercel

Same as Option 1, Step 7-8.

---

## Option 3: DigitalOcean App Platform

For more control and scalability.

### Deploy on DigitalOcean

1. **Create DigitalOcean account** at [digitalocean.com](https://digitalocean.com)

2. **Create App**:
   - Dashboard → Apps → Create App
   - Connect GitHub repository
   - Add components:
     - Backend service (Node.js)
     - PostgreSQL database
     - Redis database

3. **Configure Environment Variables**:
```
DATABASE_URL = (from PostgreSQL)
REDIS_URL = (from Redis)
GMAIL_EMAIL = your-email@gmail.com
GMAIL_APP_PASSWORD = your-app-password
PORT = 5000
```

4. **Deploy** and run migrations in the console.

---

## Important Notes

### Gmail SMTP
- Use Gmail App Password (not regular password)
- Enable 2-factor authentication on your Google account
- Generate app password at: Google Account → Security → App Passwords

### Database Migrations
- Always run `npx prisma migrate deploy` after deployment
- For Railway/Render, run this in the service console/shell

### Redis Connection
- Railway provides `REDIS_URL` environment variable
- Render provides `REDIS_URL` environment variable
- Update your code to use these URLs

### Frontend API URL
- In development, use proxy (localhost:5000)
- In production, use full backend URL
- Set `VITE_API_URL` environment variable in Vercel

### Free Tier Limits
- Railway: $5 free credit/month, then pay-as-you-go
- Render: Free tier available with spin-down on inactivity
- DigitalOcean: Free trial available, then paid

---

## Quick Start (Railway + Vercel)

1. Push code to GitHub
2. Create Railway project with PostgreSQL + Redis
3. Deploy backend from GitHub
4. Add environment variables
5. Run `npx prisma migrate deploy` in Railway console
6. Deploy frontend to Vercel
7. Add `VITE_API_URL` to Vercel with your Railway backend URL
8. Done!
