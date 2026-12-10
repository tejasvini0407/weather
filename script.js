// Uses the free Open-Meteo REST APIs (no API key needed):
//  1) Geocoding API: city name -> latitude/longitude
//  2) Forecast API:  latitude/longitude -> current weather + daily forecast
const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const LAST_CITY_KEY = "weather.lastCity";

const form = document.getElementById("form");
const cityInput = document.getElementById("city");
const statusEl = document.getElementById("status");
const resultEl = document.getElementById("result");
const submitBtn = form.querySelector("button");

// WMO weather codes -> description + emoji
const WEATHER_CODES = {
  0: ["Clear sky", "☀️"],
  1: ["Mainly clear", "🌤️"],
  2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"],
  48: ["Rime fog", "🌫️"],
  51: ["Light drizzle", "🌦️"],
  53: ["Drizzle", "🌦️"],
  55: ["Heavy drizzle", "🌦️"],
  61: ["Light rain", "🌧️"],
  63: ["Rain", "🌧️"],
  65: ["Heavy rain", "🌧️"],
  71: ["Light snow", "🌨️"],
  73: ["Snow", "🌨️"],
  75: ["Heavy snow", "❄️"],
  80: ["Rain showers", "🌦️"],
  81: ["Rain showers", "🌧️"],
  82: ["Violent showers", "⛈️"],
  95: ["Thunderstorm", "⛈️"],
  96: ["Thunderstorm with hail", "⛈️"],
  99: ["Thunderstorm with hail", "⛈️"]
};

function describe(code) {
  return WEATHER_CODES[code] || ["Unknown", "❔"];
}

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.className = isError ? "error" : "";
}

// fetch wrapper: timeout + HTTP error handling + JSON parsing
async function getJSON(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error("The weather service returned an error (" + response.status + ").");
    }
    return await response.json();
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("The request took too long. Please try again.");
    }
    if (err instanceof TypeError) {
      throw new Error("Network error. Check your internet connection and try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function findCity(name) {
  const url = GEO_URL + "?name=" + encodeURIComponent(name) + "&count=1&language=en&format=json";
  const data = await getJSON(url);
  if (!data.results || !data.results.length) {
    throw new Error('City "' + name + '" was not found. Check the spelling and try again.');
  }
  return data.results[0];
}

async function getWeather(lat, lon) {
  const url =
    WEATHER_URL +
    "?latitude=" + lat +
    "&longitude=" + lon +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
    "&forecast_days=5&timezone=auto";
  return getJSON(url);
}

// Render nested JSON (current{} and daily{} arrays) into the page
function render(place, data) {
  const cur = data.current;
  const units = data.current_units;
  const [text, icon] = describe(cur.weather_code);

  const region = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
  document.getElementById("place").textContent = region;
  document.getElementById("desc").textContent = text;
  document.getElementById("icon").textContent = icon;
  document.getElementById("temp").textContent = Math.round(cur.temperature_2m) + units.temperature_2m;
  document.getElementById("feels").textContent = Math.round(cur.apparent_temperature) + units.apparent_temperature;
  document.getElementById("humidity").textContent = cur.relative_humidity_2m + units.relative_humidity_2m;
  document.getElementById("wind").textContent = cur.wind_speed_10m + " " + units.wind_speed_10m;

  const list = document.getElementById("forecast");
  list.innerHTML = "";
  const d = data.daily;
  d.time.forEach(function (day, i) {
    const li = document.createElement("li");
    const weekday = new Date(day + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
    const [dayText, dayIcon] = describe(d.weather_code[i]);

    const name = document.createElement("strong");
    name.textContent = weekday;
    const ico = document.createElement("span");
    ico.className = "ico";
    ico.textContent = dayIcon;
    ico.title = dayText;
    const hi = document.createElement("div");
    hi.textContent = Math.round(d.temperature_2m_max[i]) + "°";
    const lo = document.createElement("div");
    lo.className = "lo";
    lo.textContent = Math.round(d.temperature_2m_min[i]) + "°";

    li.append(name, ico, hi, lo);
    list.appendChild(li);
  });

  resultEl.hidden = false;
}

async function search(name) {
  setStatus("Loading weather for " + name + "...", false);
  submitBtn.disabled = true;
  resultEl.hidden = true;
  try {
    const place = await findCity(name);
    const data = await getWeather(place.latitude, place.longitude);
    render(place, data);
    setStatus("", false);
    try { localStorage.setItem(LAST_CITY_KEY, name); } catch (e) {}
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    submitBtn.disabled = false;
  }
}

form.addEventListener("submit", function (e) {
  e.preventDefault();
  const name = cityInput.value.trim();
  if (!name) {
    setStatus("Enter a city name to search.", true);
    return;
  }
  search(name);
});

// Load the last searched city (or a default) on start
(function init() {
  let start = "Hyderabad";
  try { start = localStorage.getItem(LAST_CITY_KEY) || start; } catch (e) {}
  cityInput.value = start;
  search(start);
})();