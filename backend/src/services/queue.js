const amqp = require('amqplib');
require('dotenv').config();

class QueueService {
  constructor() {
    this.connection = null;
    this.channel = null;
    this.queues = {
      POST_SCORING: 'post_scoring',
      SCAM_DETECTION: 'scam_detection',
      IMPERSONATION_CHECK: 'impersonation_check'
    };
  }

  async connect() {
    try {
      this.connection = await amqp.connect(
        process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672'
      );
      this.channel = await this.connection.createChannel();
      
      // Declare queues
      for (const queue of Object.values(this.queues)) {
        await this.channel.assertQueue(queue, { durable: true });
      }
      
      console.log('🐰 Connected to RabbitMQ');
    } catch (error) {
      console.error('💥 Failed to connect to RabbitMQ:', error);
      throw error;
    }
  }

  async addToQueue(queueName, data) {
    if (!this.channel) {
      await this.connect();
    }
    
    const message = Buffer.from(JSON.stringify(data));
    return this.channel.sendToQueue(queueName, message, { persistent: true });
  }

  async addPostForScoring(postId, content, userId) {
    return this.addToQueue(this.queues.POST_SCORING, {
      postId,
      content,
      userId,
      timestamp: new Date().toISOString()
    });
  }

  async addForScamDetection(postId, content, links = []) {
    return this.addToQueue(this.queues.SCAM_DETECTION, {
      postId,
      content,
      links,
      timestamp: new Date().toISOString()
    });
  }

  async addForImpersonationCheck(userId, username, profileImageUrl) {
    return this.addToQueue(this.queues.IMPERSONATION_CHECK, {
      userId,
      username,
      profileImageUrl,
      timestamp: new Date().toISOString()
    });
  }

  async close() {
    if (this.connection) {
      await this.connection.close();
    }
  }
}

module.exports = new QueueService();