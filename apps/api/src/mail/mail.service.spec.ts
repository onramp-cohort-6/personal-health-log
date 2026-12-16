import { MailService } from './mail.service';

describe('MailService', () => {
  const original = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it('refuses to start in production without an email provider', () => {
    process.env.NODE_ENV = 'production';
    expect(() => new MailService()).toThrow(/No email provider/);
  });

  it('starts in development', () => {
    process.env.NODE_ENV = 'development';
    expect(() => new MailService()).not.toThrow();
  });
});
