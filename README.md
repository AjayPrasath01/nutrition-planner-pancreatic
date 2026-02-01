# Nutrition Meal Planner

Full-stack meal logging app for pancreatic cancer patients with up to 10 meals per day and multiple items per meal.

## Folder Structure

```
/backend
  server.js
  db.js
  schema.sql
/frontend
  /src
    App.jsx
    main.jsx
  package.json
```

## SQL Schema

Run the SQL in `backend/schema.sql` on your PostgreSQL database:

```sql
-- See backend/schema.sql for the full schema
```

If you already created the tables, run this once to allow decimal macros:

```sql
ALTER TABLE foods
  ADD COLUMN grams NUMERIC(10,2),
  ALTER COLUMN calories TYPE NUMERIC(10,2),
  ALTER COLUMN carbs TYPE NUMERIC(10,2),
  ALTER COLUMN protein TYPE NUMERIC(10,2),
  ALTER COLUMN fat TYPE NUMERIC(10,2),
  ALTER COLUMN fiber TYPE NUMERIC(10,2);
```

## API Endpoints

- `GET /foods`
- `POST /foods`
- `PUT /foods/:id`
- `DELETE /foods/:id`
- `POST /log`

## Environment Variables

Backend:

- `DATABASE_URL` (PostgreSQL connection string)
- `PORT` (optional)

Frontend:

- `VITE_API_URL` (e.g. `http://localhost:4000`)

## Run Locally

1. Create a PostgreSQL database and run `backend/schema.sql`.
2. Backend:
   - `cd backend`
   - `npm install`
   - `export DATABASE_URL="postgres://user:pass@localhost:5432/dbname"`
   - `npm start`
3. Frontend:
   - `cd frontend`
   - `npm install`
   - `export VITE_API_URL="http://localhost:4000"`
   - `npm run dev`

Open the Vite URL shown in the terminal.
Use the Admin tab to add foods or upload `sample-foods.csv`.

## Deploy to Render

Backend (Web Service):
1. Create a new Web Service from the `backend` folder.
2. Build command: `npm install`
3. Start command: `npm start`
4. Add environment variable `DATABASE_URL` using Render PostgreSQL.

Frontend (Static Site):
1. Create a new Static Site from the `frontend` folder.
2. Build command: `npm install && npm run build`
3. Publish directory: `dist`
4. Add environment variable `VITE_API_URL` pointing to the backend URL.

Database:
1. Create a Render PostgreSQL instance.
2. Run `backend/schema.sql` using a SQL client (psql, DBeaver, etc).
# nutrition-planner-pancreatic
