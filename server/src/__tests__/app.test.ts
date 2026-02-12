import request from 'supertest';
import App from '../app';

describe('App', () => {
  let app: App;

  beforeAll(() => {
    app = new App();
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app.app)
        .get('/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'OK');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('environment');
      expect(response.body).toHaveProperty('database');
    });
  });

  describe('API Test Endpoint', () => {
    it('should return test message', async () => {
      const response = await request(app.app)
        .get('/api/test')
        .expect(200);

      expect(response.body).toHaveProperty('message', 'Blood Donation Platform API is running!');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('404 Handler', () => {
    it('should return 404 for non-existent routes', async () => {
      const response = await request(app.app)
        .get('/non-existent-route')
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Route not found');
      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('path', '/non-existent-route');
    });
  });
});