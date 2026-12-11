"use strict";

const LOCATIONS = {
  manila: { name: "Manila", latitude: 14.5995, longitude: 120.9842 },
  baguio: { name: "Baguio", latitude: 16.4023, longitude: 120.5960 },
  cebu: { name: "Cebu City", latitude: 10.3157, longitude: 123.8854 },
  davao: { name: "Davao City", latitude: 7.1907, longitude: 125.4553 },
  ipil: { name: "Ipil, Zamboanga Sibugay", latitude: 7.7842, longitude: 122.5860 }
};

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const HISTORICAL_URL = "https://archive-api.open-meteo.com/v1/archive";
const chartInstances = {};

const elements = {
  locationSelect: document.getElementById("locationSelect"),
  forecastPeriod: document.getElementById("forecastPeriod"),
  historyStart: document.getElementById("historyStart"),
  historyEnd: document.getElementById("historyEnd"),
  applyHistory: document.getElementById("applyHistory"),
  refreshButton: document.getElementById("refreshButton"),
  lastUpdated: document.getElementById("lastUpdated"),
  rangeNote: document.getElementById("rangeNote"),
  forecastStatus: document.getElementById("forecastStatus"),
  historicalStatus: document.getElementById("historicalStatus"),
  globalError: document.getElementById("globalError"),
  themeToggle: document.getElementById("themeToggle"),
  menuButton: document.getElementById("menuButton"),
  sidebar: document.getElementById("sidebar"),
  temperatureMetric: document.getElementById("temperatureMetric"),
  rainMetric: document.getElementById("rainMetric"),
  humidityMetric: document.getElementById("humidityMetric"),
  soilMetric: document.getElementById("soilMetric"),
  temperatureMeta: document.getElementById("temperatureMeta"),
  rainMeta: document.getElementById("rainMeta"),
  humidityMeta: document.getElementById("humidityMeta"),
  soilMeta: document.getElementById("soilMeta")
};

const chartMessageIds = {
  temperatureChart: "temperatureMessage",
  rainfallChart: "rainfallMessage",
  soilMoistureChart: "soilMoistureMessage",
  soilTemperatureChart: "soilTemperatureMessage"
};

function getThemeColors() {
  const dark = document.body.classList.contains("dark");
  return {
    text: dark ? "#f8edf1" : "#45333b",
    muted: dark ? "#c9b6bc" : "#806b73",
    grid: dark ? "rgba(248, 237, 241, 0.10)" : "rgba(69, 51, 59, 0.08)",
    surface: dark ? "#372e32" : "#fffdfb"
  };
}

function setApiStatus(element, state, message) {
  const indicator = element.querySelector(".status-indicator");
  indicator.className = `status-indicator ${state}`;
  element.lastElementChild.textContent = message;
}

function showGlobalError(message) {
  elements.globalError.textContent = message;
  elements.globalError.classList.add("visible");
  window.clearTimeout(showGlobalError.timeout);
  showGlobalError.timeout = window.setTimeout(() => {
    elements.globalError.classList.remove("visible");
  }, 6500);
}

function setLoading(isLoading) {
  elements.refreshButton.disabled = isLoading;
  elements.applyHistory.disabled = isLoading;
  elements.refreshButton.innerHTML = isLoading
    ? '<span aria-hidden="true">◌</span> Loading'
    : '<span aria-hidden="true">↻</span> Refresh';
}

function getLocation() {
  return LOCATIONS[elements.locationSelect.value];
}

function buildForecastUrl() {
  const location = getLocation();
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    hourly: "temperature_2m,precipitation,relative_humidity_2m,wind_speed_10m",
    forecast_days: elements.forecastPeriod.value,
    timezone: "Asia/Manila"
  });
  return `${FORECAST_URL}?${params.toString()}`;
}

function buildHistoricalUrl() {
  const location = getLocation();
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    start_date: elements.historyStart.value,
    end_date: elements.historyEnd.value,
    hourly: "soil_moisture_0_to_7cm,soil_temperature_0cm,soil_temperature_0_to_7cm,precipitation,relative_humidity_2m",
    timezone: "Asia/Manila"
  });
  return `${HISTORICAL_URL}?${params.toString()}`;
}

async function fetchJson(url, apiName) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`${apiName} request failed (${response.status}).`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(`${apiName}: ${data.reason || "The API returned an error."}`);
  }
  return data;
}

function getHourlyValues(data, key) {
  const values = data?.hourly?.[key];
  return Array.isArray(values) ? values : [];
}

function getHourlyTimes(data) {
  const times = data?.hourly?.time;
  return Array.isArray(times) ? times : [];
}

function validNumbers(values) {
  return values.filter((value) => typeof value === "number" && Number.isFinite(value));
}

function average(values) {
  const numbers = validNumbers(values);
  if (!numbers.length) return null;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

function formatNumber(value, decimals = 1) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(decimals)
    : "—";
}

function formatDateLabel(time) {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return time;
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    hour12: true
  }).format(date);
}

function formatRangeLabel(start, end) {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  const options = { year: "numeric", month: "long", day: "numeric" };
  const startText = startDate.toLocaleDateString("en-PH", options);
  const endText = endDate.toLocaleDateString("en-PH", options);
  return start === end ? startText : `${startText} – ${endText}`;
}

function updateRangeNote() {
  const range = formatRangeLabel(elements.historyStart.value, elements.historyEnd.value);
  elements.rangeNote.innerHTML =
    `<span aria-hidden="true">◷</span><span>Historical range: <strong>${range}</strong>. ` +
    "This is archived data, not a live forecast.</span>";
}

function setChartMessage(canvasId, message) {
  const messageElement = document.getElementById(chartMessageIds[canvasId]);
  if (!messageElement) return;
  messageElement.textContent = message;
  messageElement.classList.toggle("visible", Boolean(message));
}

function destroyChart(canvasId) {
  if (chartInstances[canvasId]) {
    chartInstances[canvasId].destroy();
    delete chartInstances[canvasId];
  }
}

function createChart(canvasId, type, labels, datasets, options = {}) {
  destroyChart(canvasId);
  setChartMessage(canvasId, "");

  const canvas = document.getElementById(canvasId);
  const colors = getThemeColors();
  const chart = new Chart(canvas, {
    type,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: datasets.length > 1,
          labels: {
            color: colors.text,
            usePointStyle: true,
            boxWidth: 8,
            font: { family: "DM Sans", size: 11 }
          }
        },
        tooltip: {
          backgroundColor: colors.surface,
          titleColor: colors.text,
          bodyColor: colors.text,
          borderColor: colors.grid,
          borderWidth: 1,
          padding: 12,
          titleFont: { family: "DM Sans", weight: "bold" },
          bodyFont: { family: "DM Sans" }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: colors.muted,
            maxTicksLimit: 10,
            maxRotation: 0,
            font: { family: "DM Sans", size: 10 }
          },
          title: {
            display: true,
            text: "Asia/Manila time",
            color: colors.muted,
            font: { family: "DM Sans", size: 10, weight: "600" }
          }
        },
        y: {
          beginAtZero: options.beginAtZero || false,
          grid: { color: colors.grid },
          ticks: {
            color: colors.muted,
            font: { family: "DM Sans", size: 10 }
          },
          title: {
            display: true,
            text: options.yTitle || "",
            color: colors.muted,
            font: { family: "DM Sans", size: 10, weight: "600" }
          }
        }
      }
    }
  });
  chartInstances[canvasId] = chart;
}

function emptyChart(canvasId, message) {
  destroyChart(canvasId);
  setChartMessage(canvasId, message);
}

function renderForecast(data) {
  const times = getHourlyTimes(data);
  const temperature = getHourlyValues(data, "temperature_2m");
  const precipitation = getHourlyValues(data, "precipitation");
  const humidity = getHourlyValues(data, "relative_humidity_2m");
  const labels = times.map(formatDateLabel);

  if (!times.length || !temperature.length) {
    emptyChart("temperatureChart", "Temperature data is unavailable for this location and period.");
  } else {
    createChart(
      "temperatureChart",
      "line",
      labels,
      [{
        label: "Temperature (°C)",
        data: temperature,
        borderColor: "#c96f91",
        backgroundColor: "rgba(201, 111, 145, 0.14)",
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2.5,
        tension: 0.32,
        fill: true
      }],
      { yTitle: "Temperature (°C)" }
    );
  }

  if (!times.length || !precipitation.length) {
    emptyChart("rainfallChart", "Precipitation data is unavailable for this location and period.");
  } else {
    createChart(
      "rainfallChart",
      "bar",
      labels,
      [{
        label: "Precipitation (mm)",
        data: precipitation,
        backgroundColor: "rgba(183, 201, 174, 0.78)",
        borderColor: "#799271",
        borderWidth: 1,
        borderRadius: 5,
        maxBarThickness: 18
      }],
      { beginAtZero: true, yTitle: "Precipitation (mm)" }
    );
  }

  const latestTemperature = validNumbers(temperature).at(-1);
  const latestHumidity = validNumbers(humidity).at(-1);
  const totalRain = validNumbers(precipitation).reduce((sum, value) => sum + value, 0);

  elements.temperatureMetric.textContent =
    typeof latestTemperature === "number" ? `${formatNumber(latestTemperature)}°C` : "—";
  elements.rainMetric.textContent = `${formatNumber(totalRain, 1)} mm`;
  elements.humidityMetric.textContent =
    typeof latestHumidity === "number" ? `${formatNumber(latestHumidity, 0)}%` : "—";
  elements.temperatureMeta.textContent = `${getLocation().name} · latest hour`;
  elements.rainMeta.textContent = `${elements.forecastPeriod.value}-day total`;
  elements.humidityMeta.textContent = `${getLocation().name} · latest hour`;
}

function renderHistorical(data) {
  const times = getHourlyTimes(data);
  const moisture = getHourlyValues(data, "soil_moisture_0_to_7cm");
  const surfaceTemperature = getHourlyValues(data, "soil_temperature_0cm");
  const depthTemperature = getHourlyValues(data, "soil_temperature_0_to_7cm");
  const hasSurfaceTemperature = validNumbers(surfaceTemperature).length > 0;
  const soilTemperature = hasSurfaceTemperature ? surfaceTemperature : depthTemperature;
  const temperatureDepth = hasSurfaceTemperature ? "0 cm" : "0–7 cm";
  const labels = times.map(formatDateLabel);

  if (!times.length || !moisture.length) {
    emptyChart("soilMoistureChart", "Soil moisture data is unavailable for this date range.");
  } else {
    createChart(
      "soilMoistureChart",
      "line",
      labels,
      [{
        label: "Soil moisture (m³/m³)",
        data: moisture,
        borderColor: "#799271",
        backgroundColor: "rgba(121, 146, 113, 0.14)",
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2.5,
        tension: 0.28,
        fill: true
      }],
      { yTitle: "Moisture (m³/m³)" }
    );
  }

  if (!times.length || !soilTemperature.length) {
    emptyChart("soilTemperatureChart", "Soil temperature data is unavailable for this date range.");
  } else {
    createChart(
      "soilTemperatureChart",
      "line",
      labels,
      [{
        label: `Soil temperature at ${temperatureDepth} (°C)`,
        data: soilTemperature,
        borderColor: "#c96f91",
        backgroundColor: "rgba(201, 111, 145, 0.12)",
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2.5,
        tension: 0.28,
        fill: true
      }],
      { yTitle: "Temperature (°C)" }
    );
  }

  const averageMoisture = average(moisture);
  elements.soilMetric.textContent =
    averageMoisture === null ? "—" : `${formatNumber(averageMoisture, 3)} m³/m³`;
  elements.soilMeta.textContent = `${getLocation().name} · selected range`;
}

async function loadForecast() {
  setApiStatus(elements.forecastStatus, "loading", "Forecast API loading");
  const url = buildForecastUrl();
  try {
    const data = await fetchJson(url, "Weather Forecast API");
    renderForecast(data);
    setApiStatus(elements.forecastStatus, "success", "Forecast API connected");
    return data;
  } catch (error) {
    setApiStatus(elements.forecastStatus, "error", "Forecast API unavailable");
    emptyChart("temperatureChart", "Forecast weather could not be loaded.");
    emptyChart("rainfallChart", "Forecast weather could not be loaded.");
    elements.temperatureMetric.textContent = "—";
    elements.rainMetric.textContent = "—";
    elements.humidityMetric.textContent = "—";
    throw error;
  }
}

async function loadHistorical() {
  setApiStatus(elements.historicalStatus, "loading", "Historical API loading");
  const url = buildHistoricalUrl();
  try {
    const data = await fetchJson(url, "Historical Weather API");
    renderHistorical(data);
    setApiStatus(elements.historicalStatus, "success", "Historical API connected");
    return data;
  } catch (error) {
    setApiStatus(elements.historicalStatus, "error", "Historical API unavailable");
    emptyChart("soilMoistureChart", "Historical soil data could not be loaded.");
    emptyChart("soilTemperatureChart", "Historical soil data could not be loaded.");
    elements.soilMetric.textContent = "—";
    throw error;
  }
}

async function loadDashboard() {
  setLoading(true);
  try {
    await Promise.all([loadForecast(), loadHistorical()]);
    elements.lastUpdated.textContent = new Intl.DateTimeFormat("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila"
    }).format(new Date());
  } catch (error) {
    showGlobalError(`Some data could not be loaded. ${error.message}`);
  } finally {
    setLoading(false);
  }
}

function validateHistoricalRange() {
  const start = elements.historyStart.value;
  const end = elements.historyEnd.value;
  if (!start || !end) {
    showGlobalError("Choose both a historical start and end date.");
    return false;
  }
  if (start > end) {
    showGlobalError("Historical start date must be on or before the end date.");
    return false;
  }
  const today = new Date();
  const todayIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(today).replace(/\//g, "-");
  if (start >= todayIso || end >= todayIso) {
    showGlobalError("Historical dates must be before today. Choose a past date range.");
    return false;
  }
  return true;
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.classList.toggle("dark", isDark);
  elements.themeToggle.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  elements.themeToggle.querySelector(".theme-label").textContent = isDark ? "Light mode" : "Dark mode";
  elements.themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  localStorage.setItem("bloomTheoryTheme", theme);

  Object.keys(chartInstances).forEach((canvasId) => {
    const chart = chartInstances[canvasId];
    const colors = getThemeColors();
    chart.options.plugins.legend.labels.color = colors.text;
    chart.options.plugins.tooltip.backgroundColor = colors.surface;
    chart.options.plugins.tooltip.titleColor = colors.text;
    chart.options.plugins.tooltip.bodyColor = colors.text;
    chart.options.scales.x.ticks.color = colors.muted;
    chart.options.scales.x.title.color = colors.muted;
    chart.options.scales.y.ticks.color = colors.muted;
    chart.options.scales.y.title.color = colors.muted;
    chart.options.scales.y.grid.color = colors.grid;
    chart.update();
  });
}

function initialize() {
  const savedTheme = localStorage.getItem("bloomTheoryTheme");
  const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  applyTheme(savedTheme || preferredTheme);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const maxDate = yesterday.toISOString().slice(0, 10);
  elements.historyStart.max = maxDate;
  elements.historyEnd.max = maxDate;

  elements.locationSelect.addEventListener("change", loadDashboard);
  elements.forecastPeriod.addEventListener("change", loadForecast);
  elements.refreshButton.addEventListener("click", loadDashboard);
  elements.applyHistory.addEventListener("click", () => {
    if (!validateHistoricalRange()) return;
    updateRangeNote();
    loadHistorical();
  });
  elements.themeToggle.addEventListener("click", () => {
    applyTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });
  elements.menuButton.addEventListener("click", () => {
    const isOpen = elements.sidebar.classList.toggle("open");
    elements.menuButton.setAttribute("aria-expanded", String(isOpen));
  });
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      elements.sidebar.classList.remove("open");
      elements.menuButton.setAttribute("aria-expanded", "false");
    });
  });

  updateRangeNote();
  loadDashboard();
}

document.addEventListener("DOMContentLoaded", initialize);
