-- Runs once, when the Postgres container is first created.
-- A separate database for the automated tests, so tests never wipe dev data.
CREATE DATABASE phl_test OWNER phl;
