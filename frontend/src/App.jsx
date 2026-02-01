import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

const createEmptyItem = () => ({
  food_id: "",
  grams: 100
});

const createMeal = meal_no => ({
  meal_no,
  items: [createEmptyItem()]
});

const numberOrZero = value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const format = value => {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 100) / 100;
  return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2);
};

const formatDate = value => {
  if (!value) return "";
  const dateObj = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dateObj.getTime())) return "";
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseCsv = text => {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"' && next === '"') {
      current += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current.trim());
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (current.length > 0 || row.length > 0) {
        row.push(current.trim());
        rows.push(row);
      }
      current = "";
      row = [];
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    rows.push(row);
  }

  return rows;
};

const buildLinePath = points => {
  if (points.length === 0) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
};

export default function App() {
  const [date, setDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [foods, setFoods] = useState([]);
  const [meals, setMeals] = useState(
    Array.from({ length: 10 }, (_, i) => createMeal(i + 1))
  );
  const [view, setView] = useState("planner");
  const [savedDates, setSavedDates] = useState([]);
  const [loadingLog, setLoadingLog] = useState(false);
  const [insightData, setInsightData] = useState([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [tooltip, setTooltip] = useState({
    visible: false,
    x: 0,
    y: 0,
    text: "",
    metricKey: ""
  });
  const [foodForm, setFoodForm] = useState({
    name: "",
    grams: "",
    calories: "",
    carbs: "",
    protein: "",
    fat: "",
    fiber: "",
    notes: ""
  });
  const [editFoodId, setEditFoodId] = useState(null);
  const [editFoodForm, setEditFoodForm] = useState({
    name: "",
    grams: "",
    calories: "",
    carbs: "",
    protein: "",
    fat: "",
    fiber: "",
    notes: ""
  });
  const [csvRows, setCsvRows] = useState([]);
  const [csvStatus, setCsvStatus] = useState("");

  useEffect(() => {
    const fetchFoods = async () => {
      const res = await axios.get(`${API}/foods`);
      setFoods(res.data);
    };
    fetchFoods();
  }, []);

  const resetMeals = () => {
    setMeals(Array.from({ length: 10 }, (_, i) => createMeal(i + 1)));
  };

  const fetchSavedDates = async () => {
    const res = await axios.get(`${API}/log/dates`);
    const normalized = (res.data || [])
      .map(dateValue => formatDate(dateValue))
      .filter(Boolean);
    setSavedDates(normalized);
  };

  const calculateTotals = mealsData => {
    return mealsData.reduce(
      (acc, meal) => {
        const items = Array.isArray(meal.items) ? meal.items : [];
        items.forEach(item => {
          const food = foods.find(f => String(f.id) === String(item.food_id));
          if (!food) return;
          const grams = numberOrZero(item.grams ?? item.quantity);
          const factor = grams / 100;
          acc.calories += numberOrZero(food.calories) * factor;
          acc.protein += numberOrZero(food.protein) * factor;
          acc.carbs += numberOrZero(food.carbs) * factor;
          acc.fat += numberOrZero(food.fat) * factor;
          acc.fiber += numberOrZero(food.fiber) * factor;
        });
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
  };

  const fetchInsights = async () => {
    if (savedDates.length === 0) {
      setInsightData([]);
      return;
    }
    setLoadingInsights(true);
    try {
      const responses = await Promise.all(
        savedDates.map(savedDate =>
          axios.get(`${API}/log`, { params: { date: savedDate } })
        )
      );
      const data = responses.map(res => {
        const logMeals = Array.isArray(res.data.meals) ? res.data.meals : [];
        return {
          date: res.data.date || "",
          totals: calculateTotals(logMeals)
        };
      });
      setInsightData(data);
    } finally {
      setLoadingInsights(false);
    }
  };

  const fetchLogForDate = async targetDate => {
    setLoadingLog(true);
    try {
      const res = await axios.get(`${API}/log`, { params: { date: targetDate } });
      const logMeals = Array.isArray(res.data.meals) ? res.data.meals : [];
      const normalized = Array.from({ length: 10 }, (_, i) => {
        const mealNo = i + 1;
        const existing = logMeals.find(meal => meal.meal_no === mealNo);
        if (!existing) return createMeal(mealNo);
        const items = Array.isArray(existing.items) ? existing.items : [];
        return {
          meal_no: mealNo,
          items: items.length
            ? items.map(item => ({
                food_id: item.food_id,
                grams: item.grams ?? 100
              }))
            : [createEmptyItem()]
        };
      });
      setMeals(normalized);
    } catch (err) {
      resetMeals();
    } finally {
      setLoadingLog(false);
    }
  };

  useEffect(() => {
    fetchSavedDates();
  }, []);

  useEffect(() => {
    if (view === "planner") {
      fetchLogForDate(date);
    }
  }, [date, view]);

  useEffect(() => {
    if (view === "insights") {
      fetchInsights();
    }
  }, [view, savedDates, foods]);

  const updateItem = (mealIndex, itemIndex, field, value) => {
    setMeals(prev => {
      const next = prev.map(meal => ({
        ...meal,
        items: meal.items.map(item => ({ ...item }))
      }));
      next[mealIndex].items[itemIndex][field] = value;
      return next;
    });
  };

  const addItem = mealIndex => {
    setMeals(prev => {
      const next = prev.map(meal => ({
        ...meal,
        items: meal.items.map(item => ({ ...item }))
      }));
      next[mealIndex].items.push(createEmptyItem());
      return next;
    });
  };

  const removeItem = (mealIndex, itemIndex) => {
    setMeals(prev => {
      const next = prev.map(meal => ({
        ...meal,
        items: meal.items.map(item => ({ ...item }))
      }));
      next[mealIndex].items.splice(itemIndex, 1);
      if (next[mealIndex].items.length === 0) {
        next[mealIndex].items.push(createEmptyItem());
      }
      return next;
    });
  };

  // Precompute totals so the UI stays responsive
  const totalsByMeal = useMemo(() => {
    return meals.map(meal => {
      return meal.items.reduce(
        (acc, item) => {
          const food = foods.find(f => String(f.id) === String(item.food_id));
          if (!food) return acc;
          const grams = numberOrZero(item.grams);
          const factor = grams / 100;
          acc.calories += numberOrZero(food.calories) * factor;
          acc.protein += numberOrZero(food.protein) * factor;
          acc.carbs += numberOrZero(food.carbs) * factor;
          acc.fat += numberOrZero(food.fat) * factor;
          acc.fiber += numberOrZero(food.fiber) * factor;
          return acc;
        },
        { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
      );
    });
  }, [foods, meals]);

  const dailyTotals = useMemo(() => {
    return totalsByMeal.reduce(
      (acc, mealTotals) => {
        acc.calories += mealTotals.calories;
        acc.protein += mealTotals.protein;
        acc.carbs += mealTotals.carbs;
        acc.fat += mealTotals.fat;
        acc.fiber += mealTotals.fiber;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
  }, [totalsByMeal]);

  const saveDay = async () => {
    await axios.post(`${API}/log`, {
      date,
      meals: meals.map(meal => ({
        ...meal,
        items: meal.items.map(item => ({
          food_id: item.food_id,
          quantity: numberOrZero(item.grams),
          rating: null,
          notes: null
        }))
      }))
    });
    await fetchSavedDates();
    alert("Saved");
  };

  const refreshFoods = async () => {
    const res = await axios.get(`${API}/foods`);
    setFoods(res.data);
  };

  const updateFoodForm = (field, value) => {
    setFoodForm(prev => ({ ...prev, [field]: value }));
  };

  const updateEditFoodForm = (field, value) => {
    setEditFoodForm(prev => ({ ...prev, [field]: value }));
  };

  const addFood = async () => {
    if (!foodForm.name.trim()) {
      alert("Food name is required.");
      return;
    }

    await axios.post(`${API}/foods`, {
      name: foodForm.name.trim(),
      grams: numberOrZero(foodForm.grams),
      calories: numberOrZero(foodForm.calories),
      carbs: numberOrZero(foodForm.carbs),
      protein: numberOrZero(foodForm.protein),
      fat: numberOrZero(foodForm.fat),
      fiber: numberOrZero(foodForm.fiber),
      notes: foodForm.notes.trim()
    });

    setFoodForm({
      name: "",
      grams: "",
      calories: "",
      carbs: "",
      protein: "",
      fat: "",
      fiber: "",
      notes: ""
    });
    await refreshFoods();
    alert("Food added");
  };

  const startEditFood = food => {
    setEditFoodId(food.id);
    setEditFoodForm({
      name: food.name || "",
      grams: food.grams ?? "",
      calories: food.calories ?? "",
      carbs: food.carbs ?? "",
      protein: food.protein ?? "",
      fat: food.fat ?? "",
      fiber: food.fiber ?? "",
      notes: food.notes || ""
    });
  };

  const cancelEditFood = () => {
    setEditFoodId(null);
    setEditFoodForm({
      name: "",
      grams: "",
      calories: "",
      carbs: "",
      protein: "",
      fat: "",
      fiber: "",
      notes: ""
    });
  };

  const saveEditFood = async () => {
    if (!editFoodId) return;
    if (!editFoodForm.name.trim()) {
      alert("Food name is required.");
      return;
    }

    await axios.put(`${API}/foods/${editFoodId}`, {
      name: editFoodForm.name.trim(),
      grams: numberOrZero(editFoodForm.grams),
      calories: numberOrZero(editFoodForm.calories),
      carbs: numberOrZero(editFoodForm.carbs),
      protein: numberOrZero(editFoodForm.protein),
      fat: numberOrZero(editFoodForm.fat),
      fiber: numberOrZero(editFoodForm.fiber),
      notes: editFoodForm.notes.trim()
    });
    await refreshFoods();
    cancelEditFood();
  };

  const deleteFood = async id => {
    const confirmed = window.confirm("Delete this food?");
    if (!confirmed) return;
    await axios.delete(`${API}/foods/${id}`);
    await refreshFoods();
  };

  const handleCsvUpload = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCsv(text);
    if (rows.length === 0) {
      setCsvStatus("No rows found in CSV.");
      setCsvRows([]);
      return;
    }

    const header = rows[0].map(col => col.toLowerCase());
    const dataRows = rows.slice(1);
    const getIndex = name =>
      header.findIndex(col => col.replace(/\s+/g, " ").includes(name));

    const nameIndex = getIndex("food name");
    const categoryIndex = getIndex("category");
    const portionIndex = getIndex("portion");
    const gramsIndex = getIndex("grams");
    const kcalIndex = getIndex("kcal");
    const carbsIndex = getIndex("carbs");
    const proteinIndex = getIndex("protein");
    const fatIndex = getIndex("fat");
    const fiberIndex = getIndex("fiber");
    const notesIndex = getIndex("notes");

    const items = dataRows
      .map(row => {
        const name = row[nameIndex] || "";
        const category = row[categoryIndex] || "";
        const portion = row[portionIndex] || "";
        const grams = row[gramsIndex] || "";
        const notes = row[notesIndex] || "";
        const extra = [
          category ? `Category: ${category}` : "",
          portion ? `Portion: ${portion}` : ""
        ]
          .filter(Boolean)
          .join(" | ");
        return {
          name: name.trim(),
          grams: numberOrZero(grams),
          calories: numberOrZero(row[kcalIndex]),
          carbs: numberOrZero(row[carbsIndex]),
          protein: numberOrZero(row[proteinIndex]),
          fat: numberOrZero(row[fatIndex]),
          fiber: numberOrZero(row[fiberIndex]),
          notes: [notes, extra].filter(Boolean).join(" | ")
        };
      })
      .filter(item => item.name);

    setCsvRows(items);
    setCsvStatus(
      items.length > 0
        ? `Parsed ${items.length} food items.`
        : "No valid food rows found."
    );
  };

  const importCsvFoods = async () => {
    if (csvRows.length === 0) {
      alert("No parsed CSV items to import.");
      return;
    }
    setCsvStatus("Importing foods...");
    for (const item of csvRows) {
      await axios.post(`${API}/foods`, item);
    }
    setCsvStatus(`Imported ${csvRows.length} foods.`);
    setCsvRows([]);
    await refreshFoods();
  };

  const styles = {
    page: {
      minHeight: "100vh",
      padding: 24,
      background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
      fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
      color: "#1f2937"
    },
    header: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 16
    },
    brand: {
      fontSize: 22,
      fontWeight: 700,
      margin: 0
    },
    tabs: {
      display: "flex",
      gap: 10,
      background: "#ffffff",
      padding: 6,
      borderRadius: 999,
      boxShadow: "0 8px 20px rgba(15, 23, 42, 0.08)"
    },
    tabButton: isActive => ({
      padding: "8px 16px",
      background: isActive ? "#4f46e5" : "transparent",
      color: isActive ? "#fff" : "#4b5563",
      border: "none",
      borderRadius: 999,
      cursor: "pointer",
      fontWeight: 600
    }),
    card: {
      border: "1px solid #e5e7eb",
      borderRadius: 16,
      padding: 16,
      background: "#ffffff",
      boxShadow: "0 10px 24px rgba(15, 23, 42, 0.06)"
    },
    input: {
      border: "1px solid #e5e7eb",
      borderRadius: 10,
      padding: "8px 10px",
      background: "#fff"
    },
    select: {
      border: "1px solid #e5e7eb",
      borderRadius: 10,
      padding: "8px 10px",
      background: "#fff"
    },
    button: {
      padding: "8px 14px",
      borderRadius: 10,
      border: "none",
      background: "#4f46e5",
      color: "#fff",
      cursor: "pointer",
      fontWeight: 600
    },
    buttonGhost: {
      padding: "8px 12px",
      borderRadius: 10,
      border: "1px solid #e5e7eb",
      background: "#f9fafb",
      color: "#374151",
      cursor: "pointer",
      fontWeight: 600
    },
    pill: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "6px 12px",
      borderRadius: 999,
      background: "#eef2ff",
      color: "#4338ca",
      fontWeight: 600
    },
    chartBar: color => ({
      height: 8,
      borderRadius: 999,
      background: color
    })
  };

  return (
    <div style={styles.page} className="app-root">
      <div style={styles.header} className="app-header">
        <h2 style={styles.brand}>Nutrition Meal Planner</h2>
        <div style={styles.tabs} className="tabs">
        <button
          onClick={() => setView("planner")}
          style={styles.tabButton(view === "planner")}
        >
          Meal Planner
        </button>
        <button
          onClick={() => setView("admin")}
          style={styles.tabButton(view === "admin")}
        >
          Admin
        </button>
        <button
          onClick={() => setView("insights")}
          style={styles.tabButton(view === "insights")}
        >
          Insights
        </button>
        </div>
      </div>

      {view === "planner" ? (
        <>
          <p style={{ color: "#6b7280", marginTop: 0 }}>
            For pancreatic cancer patients, track up to 10 meals per day.
          </p>

          <div
            style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}
            className="date-row"
          >
            <span style={styles.pill}>Select Date</span>
            <label style={{ fontWeight: "bold" }}>
              Select Date:
            </label>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              style={styles.input}
            />
            {loadingLog && <span style={{ color: "#6b7280" }}>Loading...</span>}
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Saved Dates</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {savedDates.length === 0 && (
                <span style={{ color: "#6b7280" }}>No saved dates yet.</span>
              )}
              {savedDates.map(savedDate => (
                <button
                  key={savedDate}
                  style={styles.buttonGhost}
                  onClick={() => setDate(savedDate)}
                >
                  {savedDate}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gap: 16 }}>
            {meals.map((meal, mealIndex) => (
              <div
                key={meal.meal_no}
                style={styles.card}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <h3 style={{ margin: 0 }}>Meal {meal.meal_no}</h3>
                  <button onClick={() => addItem(mealIndex)} style={styles.button}>
                    Add Food
                  </button>
                </div>

                <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
                  {meal.items.map((item, itemIndex) => (
                    <div
                      key={`${meal.meal_no}-${itemIndex}`}
                      style={{
                        display: "grid",
                        gap: 8,
                        alignItems: "center"
                      }}
                      className="meal-row"
                    >
                      <select
                        value={item.food_id}
                        onChange={e =>
                          updateItem(mealIndex, itemIndex, "food_id", e.target.value)
                        }
                        style={styles.select}
                      >
                        <option value="">Select Food</option>
                        {foods.map(food => (
                          <option key={food.id} value={food.id}>
                            {food.name}
                          </option>
                        ))}
                      </select>

                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.grams}
                          onChange={e =>
                            updateItem(mealIndex, itemIndex, "grams", e.target.value)
                          }
                          placeholder="Grams"
                          style={styles.input}
                        />
                        <span style={{ color: "#6b7280", fontSize: 12 }}>g</span>
                      </div>

                      <button
                        onClick={() => removeItem(mealIndex, itemIndex)}
                        style={styles.buttonGhost}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

            <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
              {meal.items.map((item, itemIndex) => {
                const food = foods.find(f => String(f.id) === String(item.food_id));
                if (!food) return null;
                const grams = numberOrZero(item.grams);
                const factor = grams / 100;
                const itemTotals = {
                  calories: numberOrZero(food.calories) * factor,
                  protein: numberOrZero(food.protein) * factor,
                  carbs: numberOrZero(food.carbs) * factor,
                  fat: numberOrZero(food.fat) * factor,
                  fiber: numberOrZero(food.fiber) * factor
                };
                return (
                  <div
                    key={`summary-${meal.meal_no}-${itemIndex}`}
                    style={{ color: "#6b7280", fontSize: 13 }}
                  >
                    {food.name} ({format(grams)}g): {format(itemTotals.calories)} kcal | P {format(itemTotals.protein)}g | C {format(itemTotals.carbs)}g | F {format(itemTotals.fat)}g | Fi {format(itemTotals.fiber)}g
                    {food.notes ? ` | Notes: ${food.notes}` : ""}
                  </div>
                );
              })}
            </div>

                <div style={{ marginTop: 12, color: "#374151" }}>
                  <strong>Meal Totals:</strong> Calories {format(totalsByMeal[mealIndex].calories)}
                  {" | "}Protein {format(totalsByMeal[mealIndex].protein)}g
                  {" | "}Carbs {format(totalsByMeal[mealIndex].carbs)}g
                  {" | "}Fat {format(totalsByMeal[mealIndex].fat)}g
                  {" | "}Fiber {format(totalsByMeal[mealIndex].fiber)}g
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 20,
              padding: 16,
              borderTop: "2px solid #e5e7eb",
              background: "#fff",
              borderRadius: 16,
              boxShadow: "0 10px 24px rgba(15, 23, 42, 0.06)"
            }}
          >
            <h3>Daily Totals</h3>
            <div>Calories: {format(dailyTotals.calories)}</div>
            <div>Protein: {format(dailyTotals.protein)}g</div>
            <div>Carbs: {format(dailyTotals.carbs)}g</div>
            <div>Fat: {format(dailyTotals.fat)}g</div>
            <div>Fiber: {format(dailyTotals.fiber)}g</div>
          </div>

          <button
            style={{ ...styles.button, marginTop: 16 }}
            onClick={saveDay}
          >
            Save Day
          </button>
        </>
      ) : view === "admin" ? (
        <>
          <h2>Admin - Food List</h2>
          <p style={{ color: "#6b7280" }}>
            Add foods manually or upload a CSV. Food ID column is ignored.
          </p>

          <div
            style={{ ...styles.card, marginBottom: 20 }}
          >
            <h3 style={{ marginTop: 0 }}>Add Food</h3>
            <div style={{ display: "grid", gap: 12 }} className="food-form-grid">
              <input
                type="text"
                placeholder="Food name"
                value={foodForm.name}
                onChange={e => updateFoodForm("name", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Grams"
                value={foodForm.grams}
                onChange={e => updateFoodForm("grams", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Calories"
                value={foodForm.calories}
                onChange={e => updateFoodForm("calories", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Carbs (g)"
                value={foodForm.carbs}
                onChange={e => updateFoodForm("carbs", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Protein (g)"
                value={foodForm.protein}
                onChange={e => updateFoodForm("protein", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Fat (g)"
                value={foodForm.fat}
                onChange={e => updateFoodForm("fat", e.target.value)}
                style={styles.input}
              />
              <input
                type="number"
                placeholder="Fiber (g)"
                value={foodForm.fiber}
                onChange={e => updateFoodForm("fiber", e.target.value)}
                style={styles.input}
              />
            </div>
            <textarea
              style={{ marginTop: 12, width: "100%", ...styles.input }}
              rows={3}
              placeholder="Notes"
              value={foodForm.notes}
              onChange={e => updateFoodForm("notes", e.target.value)}
            />
            <button style={{ ...styles.button, marginTop: 10 }} onClick={addFood}>
              Add Food
            </button>
          </div>

          <div
            style={styles.card}
          >
            <h3 style={{ marginTop: 0 }}>Upload CSV</h3>
            <p style={{ color: "#6b7280" }}>
              Download sample: <a href="/sample-foods.csv">sample-foods.csv</a>
            </p>
            <input type="file" accept=".csv" onChange={handleCsvUpload} />
            {csvStatus && <div style={{ marginTop: 8 }}>{csvStatus}</div>}
            <button style={{ ...styles.button, marginTop: 10 }} onClick={importCsvFoods}>
              Import CSV Foods
            </button>
          </div>

          <div style={{ ...styles.card, marginTop: 20 }}>
            <h3 style={{ marginTop: 0 }}>Food List</h3>
            <div style={{ display: "grid", gap: 10 }}>
              {foods.length === 0 && (
                <div style={{ color: "#6b7280" }}>No foods added yet.</div>
              )}
              {foods.map(food => (
                <div
                  key={food.id}
                  style={{
                    display: "grid",
                    gap: 8,
                    alignItems: "center",
                    padding: 10,
                    borderRadius: 12,
                    border: "1px solid #e5e7eb",
                    background: "#f9fafb"
                  }}
                  className="food-list-row"
                >
                  {editFoodId === food.id ? (
                    <>
                      <input
                        type="text"
                        value={editFoodForm.name}
                        onChange={e => updateEditFoodForm("name", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.grams}
                        onChange={e => updateEditFoodForm("grams", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.calories}
                        onChange={e => updateEditFoodForm("calories", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.carbs}
                        onChange={e => updateEditFoodForm("carbs", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.protein}
                        onChange={e => updateEditFoodForm("protein", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.fat}
                        onChange={e => updateEditFoodForm("fat", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="number"
                        value={editFoodForm.fiber}
                        onChange={e => updateEditFoodForm("fiber", e.target.value)}
                        style={styles.input}
                      />
                      <input
                        type="text"
                        value={editFoodForm.notes}
                        onChange={e => updateEditFoodForm("notes", e.target.value)}
                        style={styles.input}
                      />
                      <div style={{ display: "flex", gap: 6 }}>
                        <button style={styles.button} onClick={saveEditFood}>
                          Save
                        </button>
                        <button style={styles.buttonGhost} onClick={cancelEditFood}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontWeight: 600 }}>{food.name}</div>
                      <div>{format(numberOrZero(food.grams))}</div>
                      <div>{format(numberOrZero(food.calories))}</div>
                      <div>{format(numberOrZero(food.carbs))}</div>
                      <div>{format(numberOrZero(food.protein))}</div>
                      <div>{format(numberOrZero(food.fat))}</div>
                      <div>{format(numberOrZero(food.fiber))}</div>
                      <div style={{ color: "#6b7280" }}>{food.notes || "-"}</div>
                      <div style={{ display: "flex", gap: 6 }} className="food-actions">
                        <button
                          style={styles.buttonGhost}
                          onClick={() => startEditFood(food)}
                        >
                          Edit
                        </button>
                        <button
                          style={styles.buttonGhost}
                          onClick={() => deleteFood(food.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <h2>Nutrition Insights</h2>
          <p style={{ color: "#6b7280" }}>
            Daily nutrition intake based on your saved logs.
          </p>

          <div style={styles.card}>
            {loadingInsights && <div style={{ color: "#6b7280" }}>Loading chart...</div>}
            {!loadingInsights && insightData.length === 0 && (
              <div style={{ color: "#6b7280" }}>No saved data to chart yet.</div>
            )}
            {!loadingInsights && insightData.length > 0 && (() => {
              const sorted = [...insightData].sort((a, b) =>
                formatDate(a.date).localeCompare(formatDate(b.date))
              );
              const chartWidth = 920;
              const chartHeight = 220;
              const padding = 36;
              const innerWidth = chartWidth - padding * 2;
              const innerHeight = chartHeight - padding * 2;
              const xStep = sorted.length > 1 ? innerWidth / (sorted.length - 1) : 0;
              const getX = index => padding + index * xStep;
              const metrics = [
                { key: "carbs", label: "Carbs", color: "#f59e0b", unit: "g" },
                { key: "protein", label: "Protein", color: "#22c55e", unit: "g" },
                { key: "calories", label: "Calories", color: "#6366f1", unit: "kcal" },
                { key: "fat", label: "Fat", color: "#ef4444", unit: "g" },
                { key: "fiber", label: "Fiber", color: "#14b8a6", unit: "g" }
              ];

              return (
                <div style={{ display: "grid", gap: 20 }}>
                  {metrics.map(metric => {
                    const maxVal = Math.max(
                      1,
                      ...sorted.map(entry => numberOrZero(entry.totals[metric.key]))
                    );
                    const getY = value =>
                      padding + innerHeight - (numberOrZero(value) / maxVal) * innerHeight;
                    const points = sorted.map((entry, index) => ({
                      x: getX(index),
                      y: getY(entry.totals[metric.key])
                    }));
                    const yTicks = [0, 0.25, 0.5, 0.75, 1];
                    return (
                      <div
                        key={metric.key}
                        style={{
                          display: "grid",
                          gap: 8,
                          padding: 12,
                          borderRadius: 14,
                          border: "1px solid #e5e7eb",
                          background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
                          boxShadow: "0 8px 18px rgba(15, 23, 42, 0.06)"
                        }}
                      >
                        <div style={{ fontWeight: 600, color: "#374151" }}>
                          {metric.label} ({metric.unit})
                        </div>
                        <div style={{ position: "relative" }} className="chart-scroll">
                          {tooltip.visible && tooltip.metricKey === metric.key && (
                            <div
                              style={{
                                position: "absolute",
                                left: tooltip.x,
                                top: tooltip.y,
                                transform: "translate(-50%, -120%)",
                                background: "#111827",
                                color: "#fff",
                                padding: "6px 8px",
                                borderRadius: 8,
                                fontSize: 12,
                                whiteSpace: "nowrap",
                                pointerEvents: "none",
                                boxShadow: "0 8px 18px rgba(15, 23, 42, 0.25)",
                                zIndex: 5
                              }}
                            >
                              {tooltip.text}
                            </div>
                          )}
                        <svg
                          width="100%"
                          height={chartHeight}
                          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                          className="chart-svg"
                        >
                          <defs>
                            <linearGradient id={`line-${metric.key}`} x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor={metric.color} stopOpacity="0.7" />
                              <stop offset="100%" stopColor={metric.color} />
                            </linearGradient>
                          </defs>
                          {yTicks.slice(1, -1).map(tick => (
                            <line
                              key={`${metric.key}-grid-${tick}`}
                              x1={padding}
                              y1={padding + innerHeight * (1 - tick)}
                              x2={chartWidth - padding}
                              y2={padding + innerHeight * (1 - tick)}
                              stroke="#eef2f7"
                            />
                          ))}
                          {yTicks.map(tick => (
                            <text
                              key={`${metric.key}-label-${tick}`}
                              x={padding - 8}
                              y={padding + innerHeight * (1 - tick) + 4}
                              textAnchor="end"
                              fontSize="10"
                              fill="#94a3b8"
                            >
                              {format(maxVal * tick)}
                            </text>
                          ))}
                          <line
                            x1={padding}
                            y1={chartHeight - padding}
                            x2={chartWidth - padding}
                            y2={chartHeight - padding}
                            stroke="#e5e7eb"
                          />
                          <line
                            x1={padding}
                            y1={padding}
                            x2={padding}
                            y2={chartHeight - padding}
                            stroke="#e5e7eb"
                          />
                          <path
                            d={buildLinePath(points)}
                            fill="none"
                            stroke={`url(#line-${metric.key})`}
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {points.map((point, index) => {
                            const value = numberOrZero(sorted[index].totals[metric.key]);
                            return (
                              <circle
                                key={`${metric.key}-pt-${index}`}
                                cx={point.x}
                                cy={point.y}
                                r="3"
                                fill="#ffffff"
                                stroke={metric.color}
                                strokeWidth="2"
                                onMouseMove={event => {
                                  const bounds = event.currentTarget.ownerSVGElement.getBoundingClientRect();
                                  setTooltip({
                                    visible: true,
                                    x: event.clientX - bounds.left,
                                    y: event.clientY - bounds.top,
                                    text: `${formatDate(sorted[index].date)} - ${format(value)} ${metric.unit}`,
                                    metricKey: metric.key
                                  });
                                }}
                                onMouseLeave={() =>
                                  setTooltip({ visible: false, x: 0, y: 0, text: "", metricKey: "" })
                                }
                              />
                            );
                          })}
                          {sorted.map((entry, index) => {
                            const label = formatDate(entry.date);
                            return (
                              <text
                                key={`${metric.key}-${label}`}
                                x={getX(index)}
                                y={chartHeight - padding + 20}
                                textAnchor="middle"
                                fontSize="10"
                                fill="#6b7280"
                              >
                                {label}
                              </text>
                            );
                          })}
                          </svg>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}