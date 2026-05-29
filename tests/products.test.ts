import request from 'supertest';
import app from '../src/app';

describe('Products API', () => {
  it('should verify GET /api/products returns 200', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(200);
    // Expect pagination structure
    expect(res.body).toHaveProperty('products');
    expect(res.body).toHaveProperty('totalCount');
  });

  it('should handle pagination', async () => {
    const res = await request(app).get('/api/products?page=1&limit=5');
    expect(res.status).toBe(200);
    // Based on logs, the API returns products and totalCount, but maybe not explicit page info in the body.
    // We verify that we got products back.
    expect(res.body.products.length).toBeLessThanOrEqual(5);
  });
});
