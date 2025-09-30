const { createClient } = require('redis');
require('dotenv').config();

const redis = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redis.on('error', (err) => {
  console.error('💥 Redis Client Error', err);
});

redis.on('connect', () => {
  console.log('🔴 Connected to Redis');
});

redis.connect();

module.exports = redis;