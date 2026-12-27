-- Sign-in and invitations look people up by lowercase email. Without this
-- check, "Rana@example.test" and "rana@example.test" could be two accounts.
UPDATE "users" SET "email" = lower("email") WHERE "email" <> lower("email");

ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));
