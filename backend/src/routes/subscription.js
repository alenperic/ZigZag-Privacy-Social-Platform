const Stripe = require('stripe');
const Joi = require('joi');
const db = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

const EARLY_BIRD_PRICE = parseInt(process.env.EARLY_BIRD_PRICE) || 100; // $1.00 in cents
const STANDARD_PRICE = parseInt(process.env.STANDARD_PRICE) || 500; // $5.00 in cents
const EARLY_BIRD_LIMIT = parseInt(process.env.EARLY_BIRD_USER_LIMIT) || 1000;

async function routes(fastify, options) {
  // Create Stripe customer and subscription
  fastify.post('/checkout', {
    preHandler: authenticate,
    schema: {
      body: Joi.object({
        priceId: Joi.string().optional(),
        paymentMethodId: Joi.string().required()
      })
    }
  }, async (request, reply) => {
    const { paymentMethodId } = request.body;
    const userId = request.user.id;
    
    try {
      // Get user details
      const userResult = await db.query(
        'SELECT email, is_early_bird, stripe_customer_id, subscription_status FROM users WHERE id = $1',
        [userId]
      );
      
      const user = userResult.rows[0];
      
      if (user.subscription_status === 'active') {
        reply.code(400);
        throw new Error('User already has an active subscription');
      }
      
      let customerId = user.stripe_customer_id;
      
      // Create Stripe customer if doesn't exist
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: user.email,
          metadata: {
            userId: userId,
            isEarlyBird: user.is_early_bird.toString()
          }
        });
        customerId = customer.id;
        
        // Update user with customer ID
        await db.query(
          'UPDATE users SET stripe_customer_id = $1 WHERE id = $2',
          [customerId, userId]
        );
      }
      
      // Attach payment method to customer
      await stripe.paymentMethods.attach(paymentMethodId, {
        customer: customerId,
      });
      
      // Set as default payment method
      await stripe.customers.update(customerId, {
        invoice_settings: {
          default_payment_method: paymentMethodId,
        },
      });
      
      // Determine price based on early bird status
      const price = user.is_early_bird ? EARLY_BIRD_PRICE : STANDARD_PRICE;
      const planType = user.is_early_bird ? 'early_bird' : 'standard';
      
      // Create price object in Stripe if it doesn't exist
      let priceObject;
      try {
        const prices = await stripe.prices.list({
          product: process.env.STRIPE_PRODUCT_ID,
          unit_amount: price,
          currency: 'usd',
          recurring: { interval: 'month' },
          active: true,
          limit: 1
        });
        
        if (prices.data.length > 0) {
          priceObject = prices.data[0];
        } else {
          priceObject = await stripe.prices.create({
            product: process.env.STRIPE_PRODUCT_ID,
            unit_amount: price,
            currency: 'usd',
            recurring: { interval: 'month' },
            nickname: `${planType}_monthly`
          });
        }
      } catch (error) {
        // If product doesn't exist, create it
        const product = await stripe.products.create({
          name: 'Privacy Social Platform',
          description: 'Monthly subscription to Privacy Social Platform'
        });
        
        priceObject = await stripe.prices.create({
          product: product.id,
          unit_amount: price,
          currency: 'usd',
          recurring: { interval: 'month' },
          nickname: `${planType}_monthly`
        });
      }
      
      // Create subscription
      const subscription = await stripe.subscriptions.create({
        customer: customerId,
        items: [{ price: priceObject.id }],
        payment_behavior: 'default_incomplete',
        payment_settings: { save_default_payment_method: 'on_subscription' },
        expand: ['latest_invoice.payment_intent'],
        metadata: {
          userId: userId,
          planType: planType
        }
      });
      
      // Update user subscription status
      await db.query(
        `UPDATE users 
         SET subscription_status = 'active', 
             subscription_plan = $1, 
             stripe_subscription_id = $2
         WHERE id = $3`,
        [planType, subscription.id, userId]
      );
      
      // Record subscription history
      await db.query(
        `INSERT INTO subscription_history 
         (user_id, stripe_subscription_id, plan_type, status, amount_cents, period_start, period_end)
         VALUES ($1, $2, $3, 'active', $4, to_timestamp($5), to_timestamp($6))`,
        [
          userId,
          subscription.id,
          planType,
          price,
          subscription.current_period_start,
          subscription.current_period_end
        ]
      );
      
      return {
        subscriptionId: subscription.id,
        clientSecret: subscription.latest_invoice.payment_intent.client_secret,
        planType,
        amount: price,
        currency: 'usd'
      };
    } catch (error) {
      fastify.log.error('Subscription creation error:', error);
      throw error;
    }
  });

  // Get subscription status
  fastify.get('/status', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `SELECT subscription_status, subscription_plan, is_early_bird, 
                stripe_customer_id, stripe_subscription_id
         FROM users WHERE id = $1`,
        [userId]
      );
      
      const user = result.rows[0];
      
      let subscriptionDetails = null;
      
      if (user.stripe_subscription_id) {
        try {
          const subscription = await stripe.subscriptions.retrieve(user.stripe_subscription_id);
          subscriptionDetails = {
            id: subscription.id,
            status: subscription.status,
            currentPeriodStart: new Date(subscription.current_period_start * 1000),
            currentPeriodEnd: new Date(subscription.current_period_end * 1000),
            cancelAtPeriodEnd: subscription.cancel_at_period_end
          };
        } catch (stripeError) {
          fastify.log.error('Error fetching Stripe subscription:', stripeError);
        }
      }
      
      return {
        subscriptionStatus: user.subscription_status,
        subscriptionPlan: user.subscription_plan,
        isEarlyBird: user.is_early_bird,
        subscriptionDetails
      };
    } catch (error) {
      throw error;
    }
  });

  // Cancel subscription
  fastify.post('/cancel', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const userResult = await db.query(
        'SELECT stripe_subscription_id FROM users WHERE id = $1',
        [userId]
      );
      
      const user = userResult.rows[0];
      
      if (!user.stripe_subscription_id) {
        reply.code(400);
        throw new Error('No active subscription found');
      }
      
      // Cancel subscription at period end
      const subscription = await stripe.subscriptions.update(user.stripe_subscription_id, {
        cancel_at_period_end: true
      });
      
      return {
        message: 'Subscription will be cancelled at the end of the current billing period',
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        currentPeriodEnd: new Date(subscription.current_period_end * 1000)
      };
    } catch (error) {
      throw error;
    }
  });

  // Reactivate subscription
  fastify.post('/reactivate', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const userResult = await db.query(
        'SELECT stripe_subscription_id FROM users WHERE id = $1',
        [userId]
      );
      
      const user = userResult.rows[0];
      
      if (!user.stripe_subscription_id) {
        reply.code(400);
        throw new Error('No subscription found');
      }
      
      // Reactivate subscription
      const subscription = await stripe.subscriptions.update(user.stripe_subscription_id, {
        cancel_at_period_end: false
      });
      
      return {
        message: 'Subscription reactivated successfully',
        cancelAtPeriodEnd: subscription.cancel_at_period_end
      };
    } catch (error) {
      throw error;
    }
  });

  // Stripe webhook handler
  fastify.post('/webhook', {
    config: {
      rawBody: true
    }
  }, async (request, reply) => {
    const sig = request.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    
    let event;
    
    try {
      event = stripe.webhooks.constructEvent(request.rawBody, sig, webhookSecret);
    } catch (err) {
      fastify.log.error('Webhook signature verification failed:', err.message);
      reply.code(400);
      throw new Error('Webhook signature verification failed');
    }
    
    try {
      switch (event.type) {
        case 'invoice.payment_succeeded':
          await handlePaymentSucceeded(event.data.object);
          break;
        case 'invoice.payment_failed':
          await handlePaymentFailed(event.data.object);
          break;
        case 'customer.subscription.deleted':
          await handleSubscriptionDeleted(event.data.object);
          break;
        default:
          fastify.log.info(`Unhandled event type: ${event.type}`);
      }
      
      reply.code(200);
      return { received: true };
    } catch (error) {
      fastify.log.error('Webhook handler error:', error);
      reply.code(500);
      throw error;
    }
  });
}

async function handlePaymentSucceeded(invoice) {
  const subscriptionId = invoice.subscription;
  
  // Update subscription status
  await db.query(
    'UPDATE users SET subscription_status = \'active\' WHERE stripe_subscription_id = $1',
    [subscriptionId]
  );
  
  // Record payment in subscription history
  await db.query(
    `UPDATE subscription_history 
     SET status = 'active' 
     WHERE stripe_subscription_id = $1 AND status = 'pending'`,
    [subscriptionId]
  );
}

async function handlePaymentFailed(invoice) {
  const subscriptionId = invoice.subscription;
  
  // Update subscription status
  await db.query(
    'UPDATE users SET subscription_status = \'past_due\' WHERE stripe_subscription_id = $1',
    [subscriptionId]
  );
}

async function handleSubscriptionDeleted(subscription) {
  // Update user subscription status
  await db.query(
    `UPDATE users 
     SET subscription_status = 'cancelled', 
         stripe_subscription_id = NULL 
     WHERE stripe_subscription_id = $1`,
    [subscription.id]
  );
  
  // Update subscription history
  await db.query(
    `UPDATE subscription_history 
     SET status = 'cancelled' 
     WHERE stripe_subscription_id = $1`,
    [subscription.id]
  );
}

module.exports = routes;