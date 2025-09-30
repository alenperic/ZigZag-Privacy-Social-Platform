#!/bin/bash

# ZigZag Platform Startup Script
echo "🎯 Starting ZigZag Privacy-First Social Platform..."
echo "=================================="

# Get current IP address
IP_ADDRESS=$(hostname -I | awk '{print $1}')
echo "📡 Detected IP Address: $IP_ADDRESS"

# Update API URL in docker-compose if needed
sed -i "s/NEXT_PUBLIC_API_URL=http:\/\/[0-9.]*:7492/NEXT_PUBLIC_API_URL=http:\/\/$IP_ADDRESS:7492/" docker-compose.yml

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cp .env.example .env
    echo "⚠️  Please edit .env file with your Stripe keys and other secrets"
fi

# Start the platform
echo "🚀 Starting all services..."
docker-compose up -d

# Wait for services to start
echo "⏳ Waiting for services to initialize..."
sleep 15

# Check service health
echo "🏥 Checking service health..."

# Check if backend is running
if curl -f -s http://$IP_ADDRESS:7492/health > /dev/null; then
    echo "✅ Backend: Running"
else
    echo "❌ Backend: Not responding"
fi

# Check if AI service is running
if curl -f -s http://$IP_ADDRESS:7653/health > /dev/null; then
    echo "✅ AI Service: Running"
else
    echo "❌ AI Service: Not responding"
fi

echo ""
echo "🎉 ZigZag Platform is starting up!"
echo "=================================="
echo "📱 Frontend (ZigZag Web App):     http://$IP_ADDRESS:7381"
echo "🔧 Backend API:                   http://$IP_ADDRESS:7492"
echo "🤖 AI Service:                    http://$IP_ADDRESS:7653"
echo "🐰 RabbitMQ Management:           http://$IP_ADDRESS:7574"
echo "🤖 Ollama API:                    http://$IP_ADDRESS:7829"
echo ""
echo "🌐 Access from any device on your network using the IP: $IP_ADDRESS"
echo ""
echo "📋 Service Status:"
echo "   - View logs: docker-compose logs -f"
echo "   - Stop platform: docker-compose down"
echo "   - Restart: docker-compose restart"
echo ""
echo "🔧 Next Steps:"
echo "   1. Wait 2-3 minutes for all services to fully start"
echo "   2. Visit http://$IP_ADDRESS:7381 to access ZigZag"
echo "   3. Create an account and start posting!"
echo ""
echo "⚠️  Note: Make sure ports 7381, 7492, 7653 are open on your firewall"
echo "    for network access from other devices."