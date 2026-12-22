const fs = require('fs');
const fsp = require('fs/promises');
const request = require('supertest');
const fileHelper = require('../utils/fileHelper');

jest.mock('../database/mysqlDb', () => {
  const actual = jest.requireActual('../database/mysqlDb');
  return {
    ...actual,
    ping: jest.fn(async () => true),
    getDbStatus: jest.fn(() => ({ mode: 'mysql', connected: true, database: 'test_db', host: 'localhost' })),
    getStaffById: jest.fn(async (id) => (id === 1 ? { id: 1, name: 'Admin', role: 'admin', status: 'active' } : null)),
    getCustomerById: jest.fn(async (id) => (id === 10 ? { id: 10, name: 'Guest', email: 'guest@example.com', role: 'customer', status: 'active' } : null)),
    isTokenRevoked: jest.fn(async () => false)
  };
});

const authService = require('../services/authService');
const { createApp } = require('../app');

// Valid 1x1 PNG binary buffer
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Module 6: File Handling, fs.promises, Buffers & Multer Uploads', () => {
  let app;
  let adminToken;
  let customerToken;

  beforeAll(async () => {
    await fileHelper.ensureUploadDirs();
    app = createApp();
    adminToken = authService.signAccessToken({ id: 1, name: 'Admin', role: 'admin' });
    customerToken = authService.signAccessToken({ id: 10, name: 'Guest', role: 'customer' });
  });

  afterAll(async () => {
    await fsp.rm(fileHelper.getUploadRoot(), { recursive: true, force: true });
  });

  test('fileHelper rejects unsafe path traversal and inspects Buffer signatures', async () => {
    expect(() => fileHelper.resolveSafeUploadPath('documents', '../.env')).toThrow(/Invalid filename/);
    expect(() => fileHelper.resolveSafeUploadPath('secrets', 'test.txt')).toThrow(/Invalid file category/);

    const pngInfo = fileHelper.inspectBuffer(VALID_PNG_BUFFER);
    expect(pngInfo.detectedType).toBe('image/png');
    expect(pngInfo.hexPreview.startsWith('89504e47')).toBe(true);

    const exeInfo = fileHelper.inspectBuffer(Buffer.from('MZ\x90\x00'));
    expect(exeInfo.detectedType).toBe('executable/blocked');
  });

  test('Valid PNG image upload succeeds, serves statically, inspects via API, and deletes cleanly', async () => {
    const uploadRes = await request(app)
      .post('/api/files/menu-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', VALID_PNG_BUFFER, { filename: 'mandi-dish.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.file.url).toMatch(/^\/uploads\/images\/mandi-dish-.*\.png$/);
    expect(uploadRes.body.file.signature.detectedType).toBe('image/png');

    const filename = uploadRes.body.file.filename;

    // Read metadata & buffer inspection
    const readRes = await request(app)
      .get(`/api/files/images/${filename}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.bufferInspection.detectedType).toBe('image/png');

    // Static serving
    const staticRes = await request(app).get(`/uploads/images/${filename}`);
    expect(staticRes.status).toBe(200);

    // Delete file
    const delRes = await request(app)
      .delete(`/api/files/images/${filename}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(fileHelper.resolveSafeUploadPath('images', filename))).toBe(false);
  });

  test('Rejects spoofed executable masquerading as PNG and rejects unauthorized roles', async () => {
    const fakePng = Buffer.from('MZ\x90\x00ThisIsAnExecutablePayload');
    const spoofRes = await request(app)
      .post('/api/files/menu-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', fakePng, { filename: 'malware.png', contentType: 'image/png' });
    expect(spoofRes.status).toBe(400);
    expect(spoofRes.body.error).toMatch(/do not match allowed file types/i);

    const exeDocRes = await request(app)
      .post('/api/files/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('document', Buffer.from('MZ'), { filename: 'evil.exe', contentType: 'application/x-msdownload' });
    expect(exeDocRes.status).toBe(400);

    const forbidden = await request(app)
      .get('/api/files')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);
  });

  test('Text document lifecycle: create -> read -> append update -> delete', async () => {
    const createRes = await request(app)
      .post('/api/files/documents/create')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filename: 'sop-kitchen.txt', content: 'Line 1: Prep Mandi' });
    expect(createRes.status).toBe(201);

    const updateRes = await request(app)
      .put('/api/files/documents/sop-kitchen.txt')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ content: '\nLine 2: Serve Hot', append: true });
    expect(updateRes.status).toBe(200);

    const readRes = await request(app)
      .get('/api/files/documents/sop-kitchen.txt')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.bufferInspection.utf8Preview).toContain('Line 2: Serve Hot');

    const delRes = await request(app)
      .delete('/api/files/documents/sop-kitchen.txt')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});
