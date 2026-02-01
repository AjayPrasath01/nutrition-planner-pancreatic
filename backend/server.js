import express from "express";
import cors from "cors";
import { pool } from "./db.js";


const app = express();
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map(origin => origin.trim())
  : ["http://localhost:5173", "http://127.0.0.1:5173"];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.length === 0) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    }
  })
);
app.options("*", cors());
app.use(express.json());

const asyncHandler = fn => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};


// Get foods
app.get("/foods", asyncHandler(async (req, res) => {
  const result = await pool.query("SELECT * FROM foods ORDER BY name");
  res.json(result.rows);
}));


// Add food
app.post("/foods", asyncHandler(async (req, res) => {
  const { name, grams, calories, carbs, protein, fat, fiber, notes } = req.body;
  if (!name) {
    return res.status(400).json({ error: "Name is required" });
  }

  const result = await pool.query(
    "INSERT INTO foods(name,grams,calories,carbs,protein,fat,fiber,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
    [name, grams, calories, carbs, protein, fat, fiber, notes]
  );
  res.status(201).json(result.rows[0]);
}));

// Update food
app.put("/foods/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, grams, calories, carbs, protein, fat, fiber, notes } = req.body;
  if (!name) {
    return res.status(400).json({ error: "Name is required" });
  }

  const result = await pool.query(
    "UPDATE foods SET name=$1, grams=$2, calories=$3, carbs=$4, protein=$5, fat=$6, fiber=$7, notes=$8 WHERE id=$9 RETURNING *",
    [name, grams, calories, carbs, protein, fat, fiber, notes, id]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: "Food not found" });
  }
  res.json(result.rows[0]);
}));

// Delete food
app.delete("/foods/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await pool.query(
    "DELETE FROM foods WHERE id=$1 RETURNING id",
    [id]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: "Food not found" });
  }
  res.sendStatus(204);
}));


// Save daily meals (multiple foods per meal)
app.post("/log", asyncHandler(async (req, res) => {
  const { date, meals } = req.body;
  if (!date || !Array.isArray(meals)) {
    return res.status(400).json({ error: "Date and meals are required" });
  }
  if (meals.length > 10) {
    return res.status(400).json({ error: "Max 10 meals per day" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Upsert the daily log entry so the date is unique
    const log = await client.query(
      "INSERT INTO daily_logs(log_date) VALUES($1) ON CONFLICT (log_date) DO UPDATE SET log_date=EXCLUDED.log_date RETURNING id",
      [date]
    );

    const logId = log.rows[0].id;

    // Remove old meals/items so the log is fully replaced
    await client.query(
      "DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE daily_log_id=$1)",
      [logId]
    );
    await client.query("DELETE FROM meals WHERE daily_log_id=$1", [logId]);

    for (const meal of meals) {
      const items = Array.isArray(meal.items) ? meal.items : [];
      const cleanItems = items.filter(item => item.food_id);
      if (cleanItems.length === 0) continue;

      const mealRes = await client.query(
        "INSERT INTO meals(daily_log_id, meal_no) VALUES($1,$2) RETURNING id",
        [logId, meal.meal_no]
      );

      const mealId = mealRes.rows[0].id;

      for (const item of cleanItems) {
        await client.query(
          "INSERT INTO meal_items(meal_id,food_id,quantity,rating,notes) VALUES($1,$2,$3,$4,$5)",
          [
            mealId,
            item.food_id,
            item.quantity,
            item.rating,
            item.notes || null
          ]
        );
      }
    }

    await client.query("COMMIT");
    res.sendStatus(200);
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "Failed to save log" });
  } finally {
    client.release();
  }
}));

// Get a saved log for a date
app.get("/log", asyncHandler(async (req, res) => {
  const { date } = req.query;
  if (!date) {
    return res.status(400).json({ error: "Date is required" });
  }

  const logResult = await pool.query(
    "SELECT id, log_date FROM daily_logs WHERE log_date=$1",
    [date]
  );
  if (logResult.rowCount === 0) {
    return res.json({ date, meals: [] });
  }

  const logId = logResult.rows[0].id;
  const mealsResult = await pool.query(
    "SELECT id, meal_no FROM meals WHERE daily_log_id=$1 ORDER BY meal_no",
    [logId]
  );

  const mealIds = mealsResult.rows.map(row => row.id);
  const itemsResult = mealIds.length
    ? await pool.query(
        "SELECT meal_id, food_id, quantity FROM meal_items WHERE meal_id = ANY($1::int[])",
        [mealIds]
      )
    : { rows: [] };

  const itemsByMeal = itemsResult.rows.reduce((acc, row) => {
    if (!acc[row.meal_id]) acc[row.meal_id] = [];
    acc[row.meal_id].push({
      food_id: row.food_id,
      grams: row.quantity
    });
    return acc;
  }, {});

  const meals = mealsResult.rows.map(meal => ({
    meal_no: meal.meal_no,
    items: itemsByMeal[meal.id] || []
  }));

  res.json({ date, meals });
}));

// Get all saved log dates
app.get("/log/dates", asyncHandler(async (req, res) => {
  const result = await pool.query(
    "SELECT log_date FROM daily_logs ORDER BY log_date DESC"
  );
  res.json(result.rows.map(row => row.log_date));
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Server error" });
});


const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log("Backend running on", PORT));