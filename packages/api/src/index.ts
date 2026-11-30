import express from "express";

// Bare-bones API. Next steps (see README): auth routes, clinic-resolution
// middleware (X-Clinic-Id header -> findActiveMembership -> runWithScope),
// then entry and assignment routes using the scoped client `db`.

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

const port = Number(process.env.API_PORT ?? 3000);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
