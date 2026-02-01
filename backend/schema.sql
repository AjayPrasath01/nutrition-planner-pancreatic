CREATE TABLE foods (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  grams NUMERIC(10,2),
  calories NUMERIC(10,2),
  carbs NUMERIC(10,2),
  protein NUMERIC(10,2),
  fat NUMERIC(10,2),
  fiber NUMERIC(10,2),
  notes TEXT
);


CREATE TABLE daily_logs (
  id SERIAL PRIMARY KEY,
  log_date DATE UNIQUE
);


-- Each day has many meals
CREATE TABLE meals (
  id SERIAL PRIMARY KEY,
  daily_log_id INT REFERENCES daily_logs(id) ON DELETE CASCADE,
  meal_no INT NOT NULL CHECK (meal_no BETWEEN 1 AND 10),
  UNIQUE (daily_log_id, meal_no)
);


-- Each meal can have many food items
CREATE TABLE meal_items (
  id SERIAL PRIMARY KEY,
  meal_id INT REFERENCES meals(id) ON DELETE CASCADE,
  food_id INT REFERENCES foods(id),
  quantity NUMERIC(10,2),
  rating INT CHECK (rating BETWEEN 1 AND 5),
  notes TEXT
);

ALTER TABLE foods
  ALTER COLUMN calories TYPE NUMERIC(10,2),
  ALTER COLUMN carbs TYPE NUMERIC(10,2),
  ALTER COLUMN protein TYPE NUMERIC(10,2),
  ALTER COLUMN fat TYPE NUMERIC(10,2),
  ALTER COLUMN fiber TYPE NUMERIC(10,2);
  
ALTER TABLE foods ADD COLUMN grams NUMERIC(10,2);