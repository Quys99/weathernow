/* ===== app.js ===== */
console.log("app.js loaded");

/* ===== DOM & STATE ===== */
const els = {
  status: document.getElementById("status-msg"),
  btnMyLoc: document.getElementById("btn-my-location"),
  btnSearch: document.getElementById("btn-search"),
  placeInput: document.getElementById("place-input"),
  placeSuggest: document.getElementById("place-suggest"),
  btnToggleMap: document.getElementById("btn-toggle-map"),
  mapSection: document.getElementById("map-section"),
  mapDiv: document.getElementById("map"),
  unitToggle: document.getElementById("unit-toggle"),
  unitLabel: document.getElementById("unit-label"),
  // current
  currentTemp: document.getElementById("current-temp"),
  currentTime: document.getElementById("current-time"),
  currentApparent: document.getElementById("current-apparent"),
  currentWind: document.getElementById("current-wind"),
  currentHumidity: document.getElementById("current-humidity"),
  currentPressure: document.getElementById("current-pressure"),
  currentVisibility: document.getElementById("current-visibility"),
  currentPrecip: document.getElementById("current-precip"),
  currentCloudcover: document.getElementById("current-cloudcover"),
  currentLocation: document.getElementById("current-location"),
  // grids
  hourlyGrid: document.getElementById("hourly-grid"),
  dailyGrid: document.getElementById("daily-grid"),
  alertBox: document.getElementById("alert-messages"),
  tempChart: document.getElementById("temp-chart"),
};

const state = {
  lat: 10.77,
  lon: 106.7,
  useF: false,
  map: null,
  lastData: null,
  lastMeta: null,
};

/* ===== Status Helpers ===== */
function setStatus(msg, type = "loading") {
  const box = els.status;
  if (!box) return;
  box.textContent = msg || "";
  box.style.display = msg ? "block" : "none";
  box.classList.remove(
    "status--loading",
    "status--ok",
    "status--warn",
    "status--error"
  );
  if (msg) box.classList.add(`status--${type}`);
}

function clearStatus() {
  setStatus("", "ok");
}

/* ===== Utils ===== */
function cToF(c) {
  return (c * 9) / 5 + 32;
}

function msToKmh(ms) {
  return ms * 3.6;
}

function mToKm(m) {
  return m / 1000;
}

const round = (n, d = 0) => Number.parseFloat(n).toFixed(d);

function safe(n, suffix = "") {
  return n == null || Number.isNaN(n) ? "--" : `${n}${suffix}`;
}

const WMO = {
  0: "☀️",
  1: "🌤️",
  2: "⛅",
  3: "☁️",
  45: "🌫️",
  48: "🌫️",
  51: "🌦️",
  53: "🌦️",
  55: "🌧️",
  61: "🌦️",
  63: "🌧️",
  65: "🌧️",
  66: "🌧️",
  67: "🌧️",
  71: "🌨️",
  73: "🌨️",
  75: "❄️",
  77: "❄️",
  80: "🌦️",
  81: "🌧️",
  82: "⛈️",
  85: "🌨️",
  86: "❄️",
  95: "⛈️",
  96: "⛈️",
  99: "⛈️",
};

function fmtTimeHHMM(iso) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

function fmtDayShort(ymd) {
  const d = new Date(ymd + "T00:00");
  const w = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()];
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${w}, ${dd}/${mm}`;
}

function nearestHourIndex(times) {
  const now = Date.now();
  let best = 0,
    diff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const t = new Date(times[i]).getTime();
    const df = Math.abs(t - now);
    if (df < diff) {
      diff = df;
      best = i;
    }
  }
  return best;
}

/* ===== Nominatim Search ===== */
function debounce(fn, delay = 550) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

async function searchPlaces(query) {
  if (!query || query.trim().length < 3) {
    hideSuggest();
    return;
  }
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", query.trim());
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "8");
    url.searchParams.set("accept-language", "vi");
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error("Geocoding HTTP " + res.status);
    const arr = await res.json();
    renderSuggest(arr);
  } catch (e) {
    console.warn(e);
    hideSuggest();
  }
}

function renderSuggest(items) {
  if (!Array.isArray(items) || !items.length) {
    hideSuggest();
    return;
  }
  els.placeSuggest.innerHTML = items
    .map((item) => {
      const name = item.display_name.split(",")[0];
      return `<div class="suggest-item" data-lat="${item.lat}" data-lon="${
        item.lon
      }" data-name="${encodeURIComponent(item.display_name)}">
        <span class="name">${name}</span>
        <span class="addr">${item.display_name}</span>
      </div>`;
    })
    .join("");
  els.placeSuggest.classList.add("visible");
  els.placeSuggest.querySelectorAll(".suggest-item").forEach((el) => {
    el.addEventListener("click", () => {
      const lat = parseFloat(el.getAttribute("data-lat"));
      const lon = parseFloat(el.getAttribute("data-lon"));
      pickPlace(lat, lon, decodeURIComponent(el.getAttribute("data-name")));
    });
  });
}

function hideSuggest() {
  els.placeSuggest.classList.remove("visible");
  els.placeSuggest.innerHTML = "";
}

function pickPlace(lat, lon, label) {
  state.lat = +lat.toFixed(4);
  state.lon = +lon.toFixed(4);
  els.placeInput.value = label;
  hideSuggest();
  fetchWeather(state.lat, state.lon);
  if (state.map) state.map.setView([state.lat, state.lon], 12);

  if (els.currentLocation) {
    els.currentLocation.textContent = `Vị trí: ${label}`;
  }
}

/* ===== Open-Meteo Fetch ===== */
function buildURL(lat, lon) {
  const base = "https://api.open-meteo.com/v1/forecast";
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    hourly: [
      "temperature_2m",
      "apparent_temperature",
      "precipitation_probability",
      "weather_code",
      "wind_speed_10m",
      "relative_humidity_2m",
      "surface_pressure",
      "visibility",
      "cloud_cover",
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_probability_max",
    ].join(","),
    timezone: "auto",
    timeformat: "iso8601",
  });
  return `${base}?${params.toString()}`;
}

/* ===== Weather Alerts ===== */
function renderWeatherAlerts(data) {
  if (!els.alertBox) return;
  const alerts = [];
  const D = data.daily;
  const todayIndex = 0;

  if (D.temperature_2m_max[todayIndex] > 37) {
    alerts.push({ type: "hot", text: "Cảnh báo: Nắng nóng gay gắt 🌡️" });
  }
  if (D.temperature_2m_min[todayIndex] < 10) {
    alerts.push({ type: "cold", text: "Cảnh báo: Rét đậm, rét hại ❄️" });
  }
  if (D.precipitation_probability_max[todayIndex] > 70) {
    alerts.push({
      type: "rain",
      text: "Cảnh báo: Mưa lớn, nguy cơ ngập úng 🌧️",
    });
  }
  const H = data.hourly;
  for (let i = 0; i < 24; i++) {
    const windKmh = msToKmh(H.wind_speed_10m[i]);
    if (windKmh > 50) {
      alerts.push({ type: "wind", text: "Cảnh báo: Gió mạnh 💨" });
      break;
    }
  }

  els.alertBox.innerHTML = alerts.length
    ? alerts.map((a) => `<div class="alert ${a.type}">${a.text}</div>`).join("")
    : "<div class='sub'>Không có cảnh báo đáng chú ý.</div>";
}

/* ===== Temperature Chart ===== */
let tempChart = null;
function getHourlyToday(data) {
  const H = data.hourly;
  const todayStr = data.daily.time[0];
  const labels = [],
    tData = [],
    aData = [];
  for (let i = 0; i < H.time.length; i++) {
    const iso = H.time[i];
    if (!iso.startsWith(todayStr)) continue;
    let t = H.temperature_2m[i];
    let a = H.apparent_temperature[i];
    if (state.useF) {
      t = cToF(t);
      a = cToF(a);
    }
    labels.push(fmtTimeHHMM(iso));
    tData.push(Number.parseFloat(t.toFixed(1)));
    aData.push(Number.parseFloat(a.toFixed(1)));
  }
  return { labels, tData, aData };
}

function renderTempChart(data) {
  if (!els.tempChart || !window.Chart) return;
  const { labels, tData, aData } = getHourlyToday(data);
  const unit = state.useF ? "°F" : "°C";
  if (!tempChart) {
    tempChart = new Chart(els.tempChart.getContext("2d"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: `Nhiệt độ (${unit})`,
            data: tData,
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.25,
          },
          {
            label: `Cảm nhận (${unit})`,
            data: aData,
            borderWidth: 2,
            borderDash: [6, 4],
            pointRadius: 0,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        animation: false,
        plugins: { legend: { display: true } },
        scales: {
          x: { grid: { display: false } },
          y: { ticks: { callback: (v) => v + unit } },
        },
      },
    });
  } else {
    tempChart.data.labels = labels;
    tempChart.data.datasets[0].label = `Nhiệt độ (${unit})`;
    tempChart.data.datasets[1].label = `Cảm nhận (${unit})`;
    tempChart.data.datasets[0].data = tData;
    tempChart.data.datasets[1].data = aData;
    tempChart.options.scales.y.ticks.callback = (v) => v + unit;
    tempChart.update();
  }
}

/* ===== Map Functions ===== */
function initMap() {
  state.map = L.map(els.mapDiv).setView([state.lat, state.lon], 11);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }).addTo(state.map);

  let marker = L.marker([state.lat, state.lon]).addTo(state.map);

  // Click chọn vị trí mới
  state.map.on("click", async (e) => {
    const { lat, lng } = e.latlng;
    state.lat = +lat.toFixed(4);
    state.lon = +lng.toFixed(4);
    marker.setLatLng([state.lat, state.lon]);

    // Cập nhật input
    els.placeInput.value = `Vị trí đã chọn (${state.lat}, ${state.lon})`;

    // Gọi API reverse geocoding để lấy tên địa điểm
    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("lat", state.lat);
      url.searchParams.set("lon", state.lon);
      url.searchParams.set("accept-language", "vi");

      const res = await fetch(url);
      const json = await res.json();
      const name = json.display_name || `(${state.lat}, ${state.lon})`;

      if (els.currentLocation) {
        els.currentLocation.textContent = `Vị trí: ${name}`;
      }
    } catch (err) {
      console.warn("Reverse geocoding error:", err);
      if (els.currentLocation) {
        els.currentLocation.textContent = `Vị trí: (${state.lat}, ${state.lon})`;
      }
    }

    // Tải lại dữ liệu thời tiết
    fetchWeather(state.lat, state.lon);
  });

  // ⚠️ fix lỗi không hiện bản đồ khi mới mở
  setTimeout(() => state.map.invalidateSize(), 200);
}

function toggleMap() {
  if (els.mapSection.classList.contains("hidden")) {
    els.mapSection.classList.remove("hidden");
    els.btnToggleMap.textContent = "❌ Đóng bản đồ";
    if (!state.map) {
      initMap();
    } else {
      setTimeout(() => state.map.invalidateSize(), 200);
    }
  } else {
    els.mapSection.classList.add("hidden");
    els.btnToggleMap.textContent = "🗺️ Chọn vị trí";
  }
}

/* ===== Event Bindings ===== */
const runSearch = debounce(() => searchPlaces(els.placeInput.value), 550);
if (els.placeInput) {
  console.log(
    "Gắn sự kiện input cho placeInput tại",
    new Date().toLocaleTimeString()
  );
  els.placeInput.addEventListener("input", runSearch);
}
if (els.placeInput) {
  console.log(
    "Gắn sự kiện focus cho placeInput tại",
    new Date().toLocaleTimeString()
  );
  els.placeInput.addEventListener("focus", () => runSearch());
}
if (els.placeInput) {
  console.log(
    "Gắn sự kiện keydown cho placeInput tại",
    new Date().toLocaleTimeString()
  );
  els.placeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = els.placeSuggest?.querySelector(".suggest-item");
      if (first) {
        first.click();
      } else {
        searchPlaces(els.placeInput.value);
      }
      e.preventDefault();
    }
  });
}
if (els.btnSearch) {
  console.log(
    "Gắn sự kiện click cho btnSearch tại",
    new Date().toLocaleTimeString()
  );
  els.btnSearch.addEventListener("click", () =>
    searchPlaces(els.placeInput.value)
  );
}
document.addEventListener("click", (e) => {
  if (
    els.placeSuggest &&
    !els.placeSuggest.contains(e.target) &&
    e.target !== els.placeInput
  )
    hideSuggest();
});
if (els.btnToggleMap) {
  els.btnToggleMap.addEventListener("click", toggleMap);
}

if (els.btnMyLoc) {
  console.log(
    "Gắn sự kiện click cho btnMyLoc tại",
    new Date().toLocaleTimeString()
  );
  els.btnMyLoc.addEventListener("click", useMyLocation);
}
if (els.unitToggle) {
  console.log(
    "Gắn sự kiện change cho unitToggle tại",
    new Date().toLocaleTimeString()
  );
  els.unitToggle.addEventListener("change", () => {
    state.useF = els.unitToggle.checked;
    els.unitLabel.textContent = state.useF ? "°F" : "°C";
    if (state.lastData) {
      const iNow = nearestHourIndex(state.lastData.hourly.time);
      renderCurrent(state.lastData, iNow);
      renderHourly(state.lastData);
      renderDaily(state.lastData);
      renderTempChart(state.lastData);
    }
  });
  /* ===== Reload khi bấm vào logo ===== */
  const appTitle = document.getElementById("app-title");
  if (appTitle) {
    appTitle.addEventListener("click", () => {
      location.reload(); // tải lại trang
    });
  }
}

/* ===== Render Functions ===== */
function renderCurrent(data, iNow) {
  const H = data.hourly;
  const t = H.temperature_2m[iNow];
  const ta = H.apparent_temperature[iNow];
  els.currentTemp.textContent = safe(
    round(state.useF ? cToF(t) : t, 1),
    state.useF ? "°F" : "°C"
  );
  els.currentApparent.textContent =
    "Cảm nhận: " +
    safe(round(state.useF ? cToF(ta) : ta, 1), state.useF ? "°F" : "°C");
  els.currentTime.textContent = fmtTimeHHMM(H.time[iNow]);
  els.currentWind.textContent =
    "Gió: " + safe(round(msToKmh(H.wind_speed_10m[iNow]), 1), " km/h");
  els.currentHumidity.textContent = safe(H.relative_humidity_2m[iNow], "%");
  els.currentPressure.textContent = safe(H.surface_pressure[iNow], " hPa");
  els.currentVisibility.textContent = safe(
    round(mToKm(H.visibility[iNow]), 1),
    " km"
  );
  els.currentPrecip.textContent = safe(H.precipitation_probability[iNow], "%");
  els.currentCloudcover.textContent = safe(H.cloud_cover[iNow], "%");
}

function renderHourlyForDay(data, dayIndex) {
  const H = data.hourly;
  const targetDate = data.daily.time[dayIndex];
  const titleEl = document.getElementById("hourly-title");
  if (titleEl) {
    const d = new Date(targetDate);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    titleEl.textContent = `Dự báo 24 giờ cho ngày ${day}/${month}/${year}`;
  }

  const items = [];
  for (let i = 0; i < H.time.length; i++) {
    const iso = H.time[i];
    if (!iso.startsWith(targetDate)) continue;
    const hour = fmtTimeHHMM(iso);
    const code = H.weather_code[i];
    const icon = WMO[code] || "❓";
    const t = state.useF ? cToF(H.temperature_2m[i]) : H.temperature_2m[i];
    const a = state.useF
      ? cToF(H.apparent_temperature[i])
      : H.apparent_temperature[i];
    const hum = H.relative_humidity_2m[i];
    items.push(`
      <div class="grid-item">
        <div class="time">${hour}</div>
        <div class="icon" title="WMO ${code}">${icon}</div>
        <div class="val">${round(t, 1)}${state.useF ? "°F" : "°C"}</div>
        <div class="sub">Cảm nhận: ${round(a, 1)}${
      state.useF ? "°F" : "°C"
    }</div>
        <div class="sub">Độ ẩm: ${safe(hum, "%")}</div>
      </div>
    `);
  }

  els.hourlyGrid.innerHTML = items.length
    ? items.join("")
    : `<div class="sub">Không có dữ liệu giờ cho ngày ${targetDate}</div>`;
  els.hourlyGrid.scrollIntoView({ behavior: "smooth", block: "start" });
  els.hourlyGrid.style.transition = "background-color 0.3s";
  els.hourlyGrid.style.backgroundColor = "rgba(255,255,0,0.18)";
  setTimeout(() => {
    els.hourlyGrid.style.backgroundColor = "transparent";
  }, 1800);
}

function renderHourly(data) {
  renderHourlyForDay(data, 0);
}

function renderDaily(data) {
  const D = data.daily;
  const items = [];
  for (let i = 0; i < D.time.length; i++) {
    const ymd = D.time[i];
    const code = D.weather_code[i];
    const icon = WMO[code] || "❓";
    const tmax = state.useF
      ? cToF(D.temperature_2m_max[i])
      : D.temperature_2m_max[i];
    const tmin = state.useF
      ? cToF(D.temperature_2m_min[i])
      : D.temperature_2m_min[i];
    const p = D.precipitation_probability_max?.[i];
    items.push(`
      <div class="grid-item">
        <div class="time">${fmtDayShort(ymd)}</div>
        <div class="icon" title="WMO ${code}" style="font-size:20px;margin:6px 0">${icon}</div>
        <div class="val">${round(tmax, 1)} / ${round(tmin, 1)} ${
      state.useF ? "°F" : "°C"
    }</div>
        <div class="sub">Mưa: ${safe(p, "%")}</div>
        <button class="btn-view-hourly" data-day="${i}">Xem 24 giờ</button>
      </div>
    `);
  }
  els.dailyGrid.innerHTML = items.join("");
  els.dailyGrid.querySelectorAll(".btn-view-hourly").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const dayIndex = parseInt(e.target.dataset.day, 10);
      if (!state.lastData) return;
      renderHourlyForDay(state.lastData, dayIndex);
    });
  });
}

/* ===== Fetch + Render ===== */
async function fetchWeather(lat, lon) {
  setStatus("⏳ Đang tải dữ liệu thời tiết…", "loading");
  try {
    const res = await fetch(buildURL(lat, lon));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.lastData = data;
    state.lastMeta = {
      tz: data.timezone,
      tzAbbrev: data.timezone_abbreviation,
    };
    const iNow = nearestHourIndex(data.hourly.time);
    renderCurrent(data, iNow);
    renderHourly(data);
    renderDaily(data);
    renderTempChart(data);
    renderWeatherAlerts(data);
    setStatus("✔️ Đã cập nhật", "ok");
    setTimeout(() => clearStatus(), 1500);
  } catch (err) {
    console.error(err);
    setStatus(
      err.name === "AbortError"
        ? "⛔ Hết thời gian chờ. Vui lòng thử lại."
        : "⚠️ Không tải được dữ liệu. Kiểm tra mạng hoặc đổi vị trí.",
      "error"
    );
  }
}

/* ===== Theme Toggle ===== */
(function () {
  if (window.__WN_THEME_INIT) return;
  window.__WN_THEME_INIT = true;
  const btnTheme = document.getElementById("btn-theme");

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light-theme");
      if (btnTheme) btnTheme.textContent = "☀️";
    } else {
      root.classList.remove("light-theme");
      if (btnTheme) btnTheme.textContent = "🌙";
    }
    try {
      localStorage.setItem("theme", theme);
    } catch (e) {
      console.warn("Không thể lưu chủ đề vào localStorage:", e);
    }
  }

  const savedTheme = localStorage.getItem("theme") || "dark";
  applyTheme(savedTheme);

  if (btnTheme) {
    btnTheme.addEventListener("click", () => {
      const currentTheme = localStorage.getItem("theme") || "dark";
      const newTheme = currentTheme === "dark" ? "light" : "dark";
      applyTheme(newTheme);
    });
  } else {
    console.warn("Không tìm thấy nút chuyển đổi chủ đề (#btn-theme) trong DOM");
  }
})();

/* ===== Geolocation ===== */

function useMyLocation() {
  if (!navigator.geolocation) {
    setStatus("⚠️ Trình duyệt của bạn không hỗ trợ định vị.", "error");
    return;
  }

  setStatus("📍 Đang lấy vị trí của bạn...", "loading");

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      state.lat = +latitude.toFixed(4);
      state.lon = +longitude.toFixed(4);

      fetchWeather(state.lat, state.lon);

      // Gọi reverse geocoding để lấy tên địa điểm
      try {
        const url = new URL("https://nominatim.openstreetmap.org/reverse");
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("lat", state.lat);
        url.searchParams.set("lon", state.lon);
        url.searchParams.set("accept-language", "vi");
        const res = await fetch(url);
        const json = await res.json();
        const name = json.display_name || `(${state.lat}, ${state.lon})`;
        els.placeInput.value = name;
        if (els.currentLocation) {
          els.currentLocation.textContent = `Vị trí: ${name}`;
        }
      } catch (e) {
        console.warn("Reverse geocoding error:", e);
        els.placeInput.value = `Vị trí của tôi (${state.lat}, ${state.lon})`;
        if (els.currentLocation) {
          els.currentLocation.textContent = `Vị trí: (${state.lat}, ${state.lon})`;
        }
      }

      setStatus("✔️ Đã dùng vị trí hiện tại", "ok");
      setTimeout(() => clearStatus(), 2000);
    },
    (err) => {
      console.warn("Lỗi định vị:", err);
      let msg = "❌ Không lấy được vị trí. ";
      if (err.code === 1) msg += "Bạn đã từ chối quyền truy cập.";
      else if (err.code === 2) msg += "Không xác định được thiết bị.";
      else if (err.code === 3) msg += "Hết thời gian chờ.";
      msg += " Vui lòng nhập tên địa điểm.";
      setStatus(msg, "error");
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
  );
}

/* ===== Gán sự kiện cho nút ===== */
if (els.btnMyLoc) {
  els.btnMyLoc.addEventListener("click", useMyLocation);
}

/* ===== Init ===== */
(function init() {
  console.log("Khởi tạo ứng dụng tại", new Date().toLocaleTimeString());
  setStatus("🔄 Đang nạp dữ liệu mặc định…", "loading");
  fetchWeather(state.lat, state.lon);
})();
