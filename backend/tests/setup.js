const { Pool } = require('pg');

// Test database setup
const testDB = new Pool({
  connectionString: process.env.TEST_DATABASE_URL || 'postgresql://postgres:password@localhost:5432/privacy_social_test',
  ssl: false
});

// Global test setup
beforeAll(async () => {
  // Create test database tables
  console.log('Setting up test database...');
});

afterAll(async () => {
  // Clean up test database
  await testDB.end();
  console.log('Test database cleaned up');
});

// Clean up between tests
afterEach(async () => {
  // Clear test data
  await testDB.query('TRUNCATE TABLE posts, users, comments, likes, follows, reports RESTART IDENTITY CASCADE');
});

module.exports = { testDB };