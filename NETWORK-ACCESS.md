# 🌐 Network Access Guide for ZigZag Platform

## 🚀 Quick Start

The ZigZag platform is now configured to run on **random ports** and be accessible from **any device on your network**!

### 📋 Port Configuration

| Service | External Port | Internal Port | Purpose |
|---------|---------------|---------------|---------|
| **Frontend** | `7381` | `3000` | ZigZag Web App |
| **Backend API** | `7492` | `4000` | REST API Server |
| **AI Service** | `7653` | `8000` | AI Content Scoring |
| **Ollama** | `7829` | `11434` | Local AI Models |
| **PostgreSQL** | `7264` | `5432` | Database |
| **Redis** | `7951` | `6379` | Cache |
| **RabbitMQ** | `7483` | `5672` | Message Queue |
| **RabbitMQ UI** | `7574` | `15672` | Queue Management |

## 🎯 Starting the Platform

### Option 1: Quick Start Script
```bash
cd /home/alen/Projects/privacy-social-platform
./start-zigzag.sh
```

### Option 2: Manual Start
```bash
cd /home/alen/Projects/privacy-social-platform
docker-compose up -d
```

## 🔗 Access URLs

### From Your Local Machine:
- **ZigZag App**: http://localhost:7381
- **API**: http://localhost:7492
- **AI Service**: http://localhost:7653

### From Other Devices on Network:
- **ZigZag App**: http://192.168.0.185:7381
- **API**: http://192.168.0.185:7492
- **AI Service**: http://192.168.0.185:7653
- **RabbitMQ Management**: http://192.168.0.185:7574

> **Note**: Replace `192.168.0.185` with your actual IP address (shown when you run the startup script)

## 📱 Connecting from Mobile Devices

1. **Ensure devices are on the same WiFi network**
2. **Open your mobile browser**
3. **Visit**: http://192.168.0.185:7381
4. **Create an account and start using ZigZag!**

## 🔥 Firewall Configuration

If you can't access from other devices, you may need to open firewall ports:

### Ubuntu/Debian:
```bash
sudo ufw allow 7381
sudo ufw allow 7492
sudo ufw allow 7653
```

### CentOS/RHEL:
```bash
sudo firewall-cmd --permanent --add-port=7381/tcp
sudo firewall-cmd --permanent --add-port=7492/tcp
sudo firewall-cmd --permanent --add-port=7653/tcp
sudo firewall-cmd --reload
```

### Windows:
1. Open Windows Defender Firewall
2. Click "Advanced settings"
3. Create new Inbound Rules for ports 7381, 7492, 7653

## 🐳 Service Management

### View logs:
```bash
docker-compose logs -f
```

### Stop platform:
```bash
docker-compose down
```

### Restart specific service:
```bash
docker-compose restart frontend
docker-compose restart backend
docker-compose restart ai-service
```

### Check service status:
```bash
docker-compose ps
```

## 🧪 Testing Network Access

### Test from another device:
```bash
# Test if API is accessible
curl http://192.168.0.185:7492/health

# Test if AI service is accessible  
curl http://192.168.0.185:7653/health
```

### Expected responses:
```json
// Backend health
{
  "status": "healthy",
  "timestamp": "2024-01-01T12:00:00.000Z"
}

// AI service health
{
  "status": "healthy",
  "services": {
    "ollama": true,
    "redis": true
  }
}
```

## 🔧 Troubleshooting

### Can't access from other devices?
1. **Check firewall settings** (see above)
2. **Verify IP address**: Run `hostname -I` to get current IP
3. **Check network connectivity**: Ping the host from another device
4. **Verify services are running**: `docker-compose ps`

### Services not starting?
1. **Check logs**: `docker-compose logs -f [service-name]`
2. **Restart services**: `docker-compose restart`
3. **Rebuild if needed**: `docker-compose up --build`

### Performance issues?
1. **Check system resources**: `docker stats`
2. **Monitor service health**: Visit health endpoints
3. **Check AI model status**: http://192.168.0.185:7653/ai/models

## 🎯 Production Deployment

For production deployment with custom domain:

1. **Update environment variables**:
   ```bash
   NEXT_PUBLIC_API_URL=https://api.yourdomain.com
   ```

2. **Use Nginx reverse proxy**:
   ```bash
   docker-compose --profile production up -d
   ```

3. **Configure SSL certificates** in `infrastructure/nginx/ssl/`

## 🚀 Next Steps

1. **Visit**: http://192.168.0.185:7381
2. **Create an account** (first 1,000 users get Early Bird pricing!)
3. **Start posting** ZigZags, images, videos, and blogs
4. **Explore AI-powered content scoring**
5. **Test scam detection and privacy features**

## 📞 Support

If you encounter issues:
- Check the logs: `docker-compose logs -f`
- Restart services: `docker-compose restart`
- Review the main README.md for detailed setup instructions

---

**🎉 Enjoy your privacy-first social media platform with AI-powered content scoring!**