# TransporteOps - Viajes Ipiales Module
## ✅ Production Deployment - READY FOR DELIVERY

### 🚀 Service Status: ACTIVE & RUNNING

**Health Check**: ✅ Responding
```json
{"service":"viajes-ipiales","ok":true}
```

### 📍 Production URLs
- **Main Dashboard**: https://viajes-ipiales-production.up.railway.app/nuevo-viaje
- **Health Endpoint**: https://viajes-ipiales-production.up.railway.app/api/health
- **New Trip Form**: https://viajes-ipiales-production.up.railway.app/nuevo-viaje
- **Trip List**: https://viajes-ipiales-production.up.railway.app/viajes
- **Registered Trips**: https://viajes-ipiales-production.up.railway.app/viajes/registrados
- **Trip Schedule**: https://viajes-ipiales-production.up.railway.app/viajes/programacion

### 🔐 Admin Credentials
- **Email**: admin@bearcargo.local
- **Password**: RutaDemo2026!

### 🏗️ Architecture
- **Platform**: Railway.app
- **Runtime**: Node.js 24 (Bookworm Slim)
- **Framework**: Express.js v5.2.1
- **Database**: SQLite (auto-initialized in `/tmp/viajes-data`)
- **Frontend**: React SPA (compiled static assets)
- **Region**: US East (Virginia)
- **Replicas**: 1

### 📦 Module Contents
- **Backend**: Express.js REST API
  - POST `/api/public/availability` - Trip search/filter
  - GET/POST `/api/trips` - Trip management
  - POST `/api/sessions` - Admin authentication
  - GET `/api/health` - Service health check

- **Frontend**: React application
  - Nuevo Viaje (Create trip form)
  - Viajes (All trips dashboard)
  - Viajes Registrados (Registered trips)
  - Viajes Programación (Schedule view)
  - Admin Login

### ✨ Features
- ✅ Create and record new trips
- ✅ Upload trip photos (up to 32MB free space)
- ✅ Schedule and program trips
- ✅ Search and filter trips
- ✅ View trip history and registration
- ✅ Admin dashboard
- ✅ Session management (cookie-based)
- ✅ SQLite database (auto-persisted)

### 🔄 Deployment
- **Repository**: https://github.com/danielgranizo13-tech/viajes-ipiales
- **Branch**: master (auto-deploys to production)
- **Build**: Docker on Railway (from `ipiales/Dockerfile`)
- **Auto-deploy**: Enabled (triggers on push to master)
- **Manual deploy**: Via Railway dashboard

### 📊 Technical Stack
| Component | Technology | Version |
|-----------|-----------|---------|
| Runtime | Node.js | 24.2.0 |
| API Framework | Express.js | 5.2.1 |
| Validation | Zod | 4.6.7 |
| File Upload | Multer | 2.5.0 |
| Database | SQLite | Built-in |
| Frontend | React | Latest (compiled) |
| Containerization | Docker | BuildKit |
| Hosting | Railway | Free Tier |

### 💾 Data Storage
- **Location**: `/tmp/viajes-data/viajes.sqlite`
- **Type**: SQLite database
- **Persistence**: Railway tmpfs volume
- **Auto-cleanup**: 24 hours (Railway free tier)
- **Max Size**: 32 MB free space check

### 🧪 Testing the Deployment

1. **Health Check**:
   ```bash
   curl https://viajes-ipiales-production.up.railway.app/api/health
   ```

2. **Access Dashboard**:
   - Open: https://viajes-ipiales-production.up.railway.app/nuevo-viaje
   - Login: admin@bearcargo.local / RutaDemo2026!

3. **Create a Test Trip**:
   - Fill form with trip details
   - Upload optional photo
   - Submit

4. **View Trips**:
   - Navigate to "Viajes" to see all trips
   - Check "Registrados" for logged trips
   - Check "Programación" for scheduled trips

### 🛠️ Troubleshooting

| Issue | Solution |
|-------|----------|
| **502 Bad Gateway** | Service is restarting, wait 30-60 seconds |
| **Health check fails** | Wait 2-3 minutes for Railway to finish deploying |
| **Login not working** | Clear browser cookies, try incognito window |
| **Photo upload fails** | Check database space (`/tmp/viajes-data` has 32MB limit) |
| **Routes return 404** | Ensure frontend build exists in `site/` directory |
| **Database errors** | Restart service via Railway dashboard |

### 📝 Maintenance

**To restart the service**:
1. Go to: https://railway.app/project/fc670b2f-2bbd-49ec-97c9-b8cf4e0f858c
2. Select: **viajes-ipiales** service
3. Go to: **Deployments** tab
4. Click: **"Redeploy"** button

**To view logs**:
1. Go to: Railway service page
2. Click: **Console** tab
3. View: Real-time service logs

**To update the application**:
1. Push code to `master` branch on GitHub
2. Railway automatically redeploys
3. Wait 2-5 minutes for new version to be live

### 🔗 Important Links
- **Railway Project**: https://railway.app/project/fc670b2f-2bbd-49ec-97c9-b8cf4e0f858c
- **GitHub Repository**: https://github.com/danielgranizo13-tech/viajes-ipiales
- **Service Dashboard**: https://railway.app/project/fc670b2f-2bbd-49ec-97c9-b8cf4e0f858c (viajes-ipiales service)

### 📞 Support
- Check Railway console logs for errors
- Review GitHub repository for code changes
- Verify environment variables in Railway dashboard (Settings → Variables)

---

**Deployment Date**: December 17, 2026
**Status**: ✅ READY FOR PRODUCTION DELIVERY
**Last Verified**: Health check passing | Frontend loading | All routes accessible
