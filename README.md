# Bloom Theory

Bloom Theory is a polished, responsive botanical environmental dashboard for gardeners, plant enthusiasts, students, and small-scale farmers in the Philippines.

## Main research question

**How do weather and soil conditions change across selected locations in the Philippines, and what can these conditions tell us about plant-growing environments?**

## Data sources

The app uses two public Open-Meteo APIs with no API key:

1. **Weather Forecast API** — `https://api.open-meteo.com/v1/forecast`
2. **Historical Weather API** — `https://archive-api.open-meteo.com/v1/archive`

Example forecast request:

```text
https://api.open-meteo.com/v1/forecast?latitude=14.5995&longitude=120.9842&hourly=temperature_2m,precipitation,relative_humidity_2m,wind_speed_10m&forecast_days=3&timezone=Asia%2FManila
```

Example historical request:

```text
https://archive-api.open-meteo.com/v1/archive?latitude=14.5995&longitude=120.9842&start_date=2025-01-01&end_date=2025-01-07&hourly=soil_moisture_0_to_7cm,soil_temperature_0cm,soil_temperature_0_to_7cm,precipitation,relative_humidity_2m&timezone=Asia%2FManila
```

The historical date range is clearly labeled in the interface. It uses archived data and does not represent a live forecast.

## Locations

- Manila
- Baguio
- Cebu City
- Davao City
- Ipil, Zamboanga Sibugay

All requests use the `Asia/Manila` timezone.

## Charts

1. **Temperature Bloom** — Line chart of hourly air temperature in °C. A line chart makes daily warming and cooling patterns easy to identify.
2. **Rainfall Petals** — Bar chart of hourly precipitation in mm. Bars clearly compare the amount of rainfall between hours.
3. **Soil Moisture Monitor** — Line chart of archived soil moisture at 0–7 cm in m³/m³. A line shows moisture changes across the selected historical period.
4. **Soil Temperature Comparison** — Line chart of archived soil temperature in °C. The historical endpoint currently returns `null` for `soil_temperature_0cm`, so the app uses the real `soil_temperature_0_to_7cm` value as a clearly labeled fallback instead of inventing data.

## Data transformation

The JavaScript reads the API's `hourly.time` array and its matching hourly variable arrays. Labels are converted to readable Philippine-time dates. Chart datasets contain only values returned by the APIs. Summary cards calculate a latest value, precipitation total, and average soil moisture where valid numeric values exist. Missing or unavailable values are not invented. For soil temperature, the app checks `soil_temperature_0cm` first and uses the real `soil_temperature_0_to_7cm` array only when the 0 cm variable contains no valid numbers.

## Features

- Philippine location selector
- 1-, 3-, and 7-day forecast period selector
- Historical date range selector
- Independent forecast and historical API loading with `Promise.all()`
- Refresh button
- Light/dark mode with saved preference
- Last updated timestamp
- Loading, API status, empty-data, and error handling
- Responsive sidebar and mobile navigation
- Chart.js instances are destroyed before recreation
- Real API request URLs are rebuilt after relevant selections change

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- Chart.js 4
- Fetch API
- Open-Meteo public APIs

No frontend framework or API key is used.

## Run locally

Because the app uses browser Fetch requests, serve the folder through a local web server:

```bash
cd BloomTheory
python -m http.server 8000
```

Then open `http://localhost:8000`.

You can also use VS Code Live Server or another static-file server.

## Repository and deployment

- GitHub repository: https://github.com/huralrheamae-jpg/bloomtheory
- Vercel live link: https://bloomtheory-three.vercel.app
- Filled report template: https://docs.google.com/document/d/1ielDtqWInnhw9E0YrkHiX0eZ6K2IGqaq/edit?usp=sharing&ouid=114211131995575623034&rtpof=true&sd=true
- YouTube demo: https://youtu.be/DmgoB_tbaYg?si=Z9BpcM7kCW0VEDIz
