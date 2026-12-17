# TransporteOps - Viajes Ipiales Module
## Delivery Documentation

### Production Deployment
- **Service**: viajes-ipiales
- **Environment**: production
- **URL**: https://viajes-ipiales-production.up.railway.app
- **Platform**: Railway.app

### Module Contents
- **Backend**: Express.js (Node.js) API server
- **Database**: SQLite (auto-managed in /tmp/viajes-data)
- **Frontend**: React SPA (compiled to static assets)

### Quick Links
- **Health Check**: https://viajes-ipiales-production.up.railway.app/api/health
- **Dashboard**: https://viajes-ipiales-production.up.railway.app/nuevo-viaje
- **Admin Login**: 
  - Email: admin@bearcargo.local
  - Password: RutaDemo2026!

### Features
- ✓ New trip creation & recording
- ✓ Trip scheduling and programming
- ✓ Trip search and history
- ✓ Photo upload for trips
- ✓ Admin dashboard
- ✓ Session management

### Repository
- GitHub: https://github.com/danielgranizo13-tech/viajes-ipiales
- Branch: master (auto-deploys to production)

### Technical Stack
- **Runtime**: Node.js 24 (Bookworm Slim)
- **Framework**: Express.js v5.2.1
- **Validation**: Zod
- **Frontend Build**: React with TypeScript
- **Package Management**: npm
- **Deployment**: Docker on Railway

### Database Location
- **Local Dev**: `${TEST_DATA_DIR}/viajes.sqlite` (env var)
- **Production**: `/tmp/viajes-data/viajes.sqlite` (Railway tmpfs)

### Troubleshooting
1. **Health check fails**: Wait 2-3 minutes for Railway to finish deploying
2. **502 Bad Gateway**: Service is restarting, wait 30-60 seconds
3. **Login not working**: Clear browser cookies and try again
4. **Photo upload fails**: Check if volume has space (`/tmp/viajes-data`)

### Deployment Process
- Automatic: Push to master → GitHub webhook → Railway redeploy
- Manual: Use Railway dashboard → Deployments → "Redeploy"

---
**Last Updated**: 2026-12-17
**Status**: Ready for delivery ✓
