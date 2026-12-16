declare namespace NodeJS {
  interface ProcessEnv {
    DATABASE_URL: string;
    REDIS_URL: string;
    APP_URL: string;
    MAILPIT_URL?: string;
    TRUST_PROXY?: string;
    PORT?: string;
  }
}
