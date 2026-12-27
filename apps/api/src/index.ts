import express from "express";
import { createVenueSchema, type BookingStatus } from "@converge/shared";

const app = express();
app.use(express.json());

const exampleStatus: BookingStatus = "rejected";

app.get("/health", (_req, res) => {
  res.json({ ok: true, exampleStatus });
});

app.post("/venues/check", (req, res) => {
  const result = createVenueSchema.safeParse(req.body);
  if (!result.success) {
    res.status(422).json(result.error.issues);
    return;
  }
  res.json(result.data);
});

app.listen(3000, () => console.log("API on http://localhost:3000"));