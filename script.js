const GEMINI_MODEL = "gemini-3.6-flash";
const $ = (id) => document.getElementById(id);

// Keys are typed by the user, never written in the code
for (const id of ["geminiKey", "weatherKey"]) {
  $(id).value = localStorage.getItem(id) || "";
}
$("settings").open = !$("geminiKey").value || !$("weatherKey").value;

$("saveKeys").onclick = () => {
  for (const id of ["geminiKey", "weatherKey"]) {
    localStorage.setItem(id, $(id).value.trim());
  }
  $("settings").open = false;
};

// Ask Gemini whether this is a weather question, and for which city
async function classify(question) {
  const prompt = `You are a weather question classifier.

User question:
${question}

If the question is about weather or climate, extract the city name.
Return ONLY:
WEATHER: city_name

If the question is NOT about weather or climate, return ONLY:
NOT_WEATHER`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": $("geminiKey").value.trim(),
      },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    }
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Gemini request failed");

  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("").trim();
}

async function getWeather(city) {
  const params = new URLSearchParams({
    q: city,
    appid: $("weatherKey").value.trim(),
    units: "metric",
  });
  const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?${params}`);
  if (response.status === 401) throw new Error("OpenWeather rejected the API key");
  if (!response.ok) return null;
  return response.json();
}

async function chat(question) {
  const answer = await classify(question);

  if (answer.toUpperCase() === "NOT_WEATHER") {
    return "Sorry, I can only answer questions related to weather and climate.";
  }
  if (!answer.toUpperCase().startsWith("WEATHER:")) {
    return "Sorry, I couldn't understand the question.";
  }

  const data = await getWeather(answer.slice(answer.indexOf(":") + 1).trim());
  if (!data) return "Sorry, I could not find weather information for that city.";

  const condition = data.weather[0].description;
  return `🌦️ Weather in ${data.name}

🌡️ Temperature: ${data.main.temp} °C
🌡️ Feels like: ${data.main.feels_like} °C
☁️ Condition: ${condition[0].toUpperCase() + condition.slice(1)}
💧 Humidity: ${data.main.humidity}%
💨 Wind speed: ${data.wind.speed} m/s`;
}

function addMessage(text, type) {
  const div = document.createElement("div");
  div.className = `msg ${type}`;
  div.textContent = text;
  $("chat").appendChild(div);
  div.scrollIntoView({ block: "nearest" });
  return div;
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  if ($("send").disabled) return;

  const question = $("message").value.trim();
  if (!question) return addMessage("Please enter a weather-related question.", "bot");
  if (!$("geminiKey").value.trim() || !$("weatherKey").value.trim()) {
    $("settings").open = true;
    return addMessage("Please add both API keys first.", "bot");
  }

  addMessage(question, "user");
  $("message").value = "";
  $("send").disabled = true;
  const reply = addMessage("Checking…", "bot");

  try {
    reply.textContent = await chat(question);
  } catch (error) {
    reply.textContent = `Sorry, something went wrong: ${error.message}`;
  }
  $("send").disabled = false;
};

for (const button of $("examples").children) {
  button.onclick = () => {
    $("message").value = button.textContent;
    $("form").requestSubmit();
  };
}
