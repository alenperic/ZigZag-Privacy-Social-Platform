const { build } = require('fastify');
const tap = require('tap');

const buildApp = async () => {
  const app = build({ logger: false });
  
  // Register routes (simplified for testing)
  await app.register(require('../src/routes/auth'), { prefix: '/api/auth' });
  
  return app;
};

tap.test('Auth Routes', async (t) => {
  const app = await buildApp();

  t.test('POST /api/auth/signup', async (t) => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: {
        email: 'test@example.com',
        username: 'testuser',
        password: 'TestPass123!',
        displayName: 'Test User'
      }
    });

    t.equal(response.statusCode, 201);
    const data = JSON.parse(response.body);
    t.ok(data.user);
    t.ok(data.token);
    t.equal(data.user.email, 'test@example.com');
  });

  t.test('POST /api/auth/login', async (t) => {
    // First create a user
    await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: {
        email: 'login@example.com',
        username: 'loginuser',
        password: 'TestPass123!',
        displayName: 'Login User'
      }
    });

    // Then test login
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'login@example.com',
        password: 'TestPass123!'
      }
    });

    t.equal(response.statusCode, 200);
    const data = JSON.parse(response.body);
    t.ok(data.user);
    t.ok(data.token);
  });

  t.test('POST /api/auth/login with invalid credentials', async (t) => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'invalid@example.com',
        password: 'wrongpassword'
      }
    });

    t.equal(response.statusCode, 401);
  });

  await app.close();
});