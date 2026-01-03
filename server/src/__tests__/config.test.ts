import config from '../config';

describe('Configuration', () => {
  describe('config object', () => {
    it('should have default port', () => {
      expect(config.port).toBeDefined();
      expect(typeof config.port).toBe('number');
    });

    it('should have mongodb configuration', () => {
      expect(config.mongodb).toBeDefined();
      expect(config.mongodb.uri).toBeDefined();
      expect(config.mongodb.options).toBeDefined();
    });

    it('should have jwt configuration', () => {
      expect(config.jwt).toBeDefined();
      expect(config.jwt.secret).toBeDefined();
      expect(config.jwt.expiresIn).toBeDefined();
    });

    it('should have encryption configuration', () => {
      expect(config.encryption).toBeDefined();
      expect(config.encryption.algorithm).toBe('aes-256-gcm');
      expect(config.encryption.keyLength).toBe(32);
      expect(config.encryption.ivLength).toBe(16);
    });

    it('should have rate limit configuration', () => {
      expect(config.rateLimit).toBeDefined();
      expect(config.rateLimit.windowMs).toBeGreaterThan(0);
      expect(config.rateLimit.max).toBeGreaterThan(0);
    });

    it('should have cors configuration', () => {
      expect(config.cors).toBeDefined();
      expect(config.cors.origin).toBeDefined();
    });
  });
});
