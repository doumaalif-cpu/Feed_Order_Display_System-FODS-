// ==============================
// 📌 CSS STYLING
// ==============================
const style = document.createElement('style');
style.textContent = `
/* === Baris Complete === */
.row-complete {
  background-color: lightgrey !important;
}

/* === Status Colors === */
.status-planning {
  background-color: orange;
  font-weight: bold;
  color: black;
}

.status-preparing {
  background-color: yellow;
  font-weight: bold;
  color: black;
}

.status-ready {
  background-color: green;
  font-weight: bold;
  color: white;
}

.status-complete {
  background-color: green;
  font-weight: bold;
  color: white;
}

/* ✅ Hide Loading Area column */
td.loading-area, th.loading-area {
  display: none !important;
}

/* === Blink untuk Arrival === */
@keyframes blinkGreen {
  0%, 100% { background-color: yellowgreen; }
  50% { background-color: white; }
}
.blink-green {
  animation: blinkGreen 5s infinite;
}

/* === Melebihi ETA === */
@keyframes blinkRed {
  0%, 100% { background-color: red; color: white; }
  50% { background-color: transparent; color: black; }
}
.blink-red {
  animation: blinkRed 5s infinite;
}

@keyframes blinkOrange {
  0%, 100% { background-color: orange; }
  50% { background-color: white; }
}
.blink-orange {
  animation: blinkOrange 5s infinite;
}

/* === Blink ETA Change (Orange) === */
@keyframes blinkEtaChange {
  0%, 100% { background-color: orange; color: black; }
  50% { background-color: white; color: black; }
}
.blink-eta-change {
  animation: blinkEtaChange 5s infinite;
}
`;
document.head.appendChild(style);


// ==============================
// 📌 GLOBAL STATE
// ==============================
let orders = [];
let selectedDate = getLocalDateYYYYMMDD();
let lastKnownDate = getLocalDateYYYYMMDD();
let lastEtaMap = {};        // Simpan ETA terakhir
let etaBlinkUntil = {};     // Simpan masa tamat blink (timestamp)
const localStorageKey = "etaBlinkListCustomer"; // ✅ LocalStorage key

// Load etaBlinkListCustomer dari localStorage
let etaBlinkList = JSON.parse(localStorage.getItem(localStorageKey) || "[]");

function getLocalDateYYYYMMDD() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ==============================
// 📌 SYNC DATA DARI DATABASE
// ==============================
async function syncWithDatabase() {
  const response = await fetch('http://localhost:8080/get_orders');
  const newOrders = await response.json();

  const now = Date.now();

  newOrders.forEach(order => {
    const id = order.OrderID;
    const newEta = order.ETA;

    // Jika ETA berubah
    if (lastEtaMap[id] && lastEtaMap[id] !== newEta) {
      etaBlinkUntil[id] = now + 300000; // 5 minit
      if (!etaBlinkList.includes(id)) etaBlinkList.push(id); // Simpan localStorage
    }

    // Jika Order baru, tapi blinkList ada tapi ETA sama, keep
    if (!lastEtaMap[id] && !etaBlinkList.includes(id)) {
      lastEtaMap[id] = newEta;
    }

    // Buang dari blinkList jika ActualArrivalTime dah ada
    if (order.ActualArrivalTime) {
      etaBlinkList = etaBlinkList.filter(oid => oid !== id);
      delete etaBlinkUntil[id];
    }

    // Simpan ETA terkini
    lastEtaMap[id] = newEta;
  });

  // Bersihkan blink yang tamat
  Object.keys(etaBlinkUntil).forEach(id => {
    if (now > etaBlinkUntil[id]) {
      delete etaBlinkUntil[id];
      etaBlinkList = etaBlinkList.filter(oid => oid !== id);
    }
  });

  // Simpan balik ke localStorage
  localStorage.setItem(localStorageKey, JSON.stringify(etaBlinkList));

  orders = newOrders;
  displayOrders();
}

// ==============================
// 📌 DISPLAY ORDER TABLE
// ==============================
function displayOrders() {
  const bulkBody = document.querySelector('#bulkTable tbody');
  const bagBody = document.querySelector('#bagTable tbody');
  bulkBody.innerHTML = '';
  bagBody.innerHTML = '';

  // Filter order ikut tarikh & bukan cancel
  let filteredOrders = orders.filter(order => {
    const eta = new Date(order.ETA);
    const status = (order.ProductionStatus || '').toLowerCase().trim();
    if (status === 'cancel' || status === 'cancle') return false;

    const start = new Date(selectedDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(selectedDate);
    end.setHours(23, 59, 59, 999);

    // ✅ NORMAL: ETA dalam hari dipilih
    if (eta >= start && eta <= end) return true;

    // ✅ DELAYED: ETA lepas hari dipilih, tapi status masih delayed
    if (status === 'delayed' && eta < start) return true;

    return false;
  });

  // Pisahkan delayed, normal & complete
  const delayedOrders = [], normalOrders = [], completeOrders = [];
  filteredOrders.forEach(order => {
    const status = (order.ProductionStatus || '').toLowerCase().trim();
    if (status === 'complete') completeOrders.push(order);
    else if (status === 'delayed') delayedOrders.push(order);
    else normalOrders.push(order);
  });

  normalOrders.sort((a,b)=> new Date(a.ETA) - new Date(b.ETA));
  filteredOrders = [...delayedOrders, ...normalOrders, ...completeOrders];

  filteredOrders.forEach(order => {
    const row = document.createElement('tr');
    const prodStatus = (order.ProductionStatus || '').toLowerCase();

    if (prodStatus === 'complete') row.classList.add('row-complete');
    if (prodStatus === 'delayed') { row.style.backgroundColor = 'gold'; row.style.fontWeight = 'bold'; }

    const tdNumber = document.createElement('td');
    tdNumber.textContent = order.NumberPlate;

    const now = new Date();
const eta = new Date(order.ETA);
const actualArrival = order.ActualArrivalTime ? new Date(order.ActualArrivalTime) : null;

// ==============================
// ✅ FINAL WARNA NUMBER PLATE
// ==============================
if (actualArrival && eta) {

  // 🟢 Arrival dibuat sebelum / sama ETA → KEKAL HIJAU
  if (actualArrival <= eta) {
    tdNumber.classList.add('blink-green');
  }
  // 🟡 Arrival dibuat selepas ETA
  else {
    // 🟡 Arrival dibuat selepas ETA → ORANGE BLINK
    tdNumber.classList.add('blink-orange');
    }
}

// 🔴 ETA lepas + tiada arrival
else if (!actualArrival && eta < now) {
  tdNumber.classList.add('blink-red');
}

    const tdProduct = document.createElement('td'); tdProduct.textContent = order.ProductName;
    const tdQty = document.createElement('td'); tdQty.textContent = order.Quantity;
    const tdEta = document.createElement('td'); tdEta.textContent = formatDateTimeMY(order.ETA);

    // 🔶 Blink ETA jika ada di etaBlinkList
    if (etaBlinkList.includes(order.OrderID)) {
      tdEta.classList.add('blink-eta-change');
    }

    // Render ke bulk atau bag table
    const tdStatus = document.createElement('td');
    let statusText = '', statusClass = '';
    const prod = (order.ProductionStatus || '').toLowerCase();
    const pack = (order.PackingStatus || '').toLowerCase();

    if (prod === 'planning') {
        statusText = 'Planning'; statusClass = 'status-planning';
      } else if (prod === 'preparing') {
        statusText = 'Preparing'; statusClass = 'status-preparing';
      } else if (prod === 'ready') {
        statusText = 'Ready'; statusClass = 'status-ready';
      } else if (prod === 'complete') {
        statusText = 'Complete'; statusClass = 'status-complete';
      } else if (prod === 'delayed') {
        statusText = 'Delayed'; // warna sudah gold
      }

    tdStatus.textContent = statusText;
    if (statusClass) tdStatus.classList.add(statusClass);

    const tdLoad = document.createElement('td'); tdLoad.textContent = order.LoadingArea || ''; tdLoad.classList.add('loading-area');
    const tdETF = document.createElement('td'); tdETF.textContent = order.ETF ? formatDateTimeMY(order.ETF) : '';

    row.append(tdNumber, tdProduct, tdQty, tdEta, tdStatus, tdLoad, tdETF);
    if (order.Type && order.Type.toLowerCase() === 'bulk') bulkBody.appendChild(row);
    else bagBody.appendChild(row);
  });
}


// ==============================
// 📌 FORMAT TARIKH MALAYSIA
// ==============================
function formatDateTimeMY(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date)) return '';

  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');

  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours === 0 ? 12 : hours; // 0 jadi 12

  return `${d}/${m}/${y} ${hours}:${minutes}:${seconds} ${ampm}`;
}


// ==============================
// 📌 AUTO PAGINATION
// ==============================
let currentPage = 0;
const rowsPerPage = 12;
let autoPageInterval;

function paginateTable() {
  const bulkBody = document.querySelector('#bulkTable tbody');
  const bagBody = document.querySelector('#bagTable tbody');
  const bulkRows = Array.from(bulkBody.querySelectorAll('tr'));
  const bagRows = Array.from(bagBody.querySelectorAll('tr'));
  const bulkPages = Math.ceil(bulkRows.length / rowsPerPage);
  const bagPages = Math.ceil(bagRows.length / rowsPerPage);

  if (bulkRows.length > rowsPerPage) {
    bulkRows.forEach(row => (row.style.display = 'none'));
    const start = currentPage * rowsPerPage;
    const end = start + rowsPerPage;
    bulkRows.slice(start, end).forEach(row => (row.style.display = ''));
  } else bulkRows.forEach(row => (row.style.display = ''));

  if (bagRows.length > rowsPerPage) {
    bagRows.forEach(row => (row.style.display = 'none'));
    const start = currentPage * rowsPerPage;
    const end = start + rowsPerPage;
    bagRows.slice(start, end).forEach(row => (row.style.display = ''));
  } else bagRows.forEach(row => (row.style.display = ''));

  const maxPages = Math.max(bulkPages, bagPages) || 1;
  currentPage = (currentPage + 1) % maxPages;
}

function startAutoPagination() {
  clearInterval(autoPageInterval);
  currentPage = 0;
  paginateTable();
  autoPageInterval = setInterval(paginateTable, 10000);
}

const originalDisplayOrders = displayOrders;
displayOrders = function () {
  originalDisplayOrders();
  startAutoPagination();
};

// ==============================
// 📌 AUTO REFRESH
// ==============================
syncWithDatabase();
setInterval(syncWithDatabase, 50000);

setInterval(() => {
  const today = getLocalDateYYYYMMDD();

  if (today !== lastKnownDate) {
    console.log("📅 Hari bertukar → auto update selectedDate");

    lastKnownDate = today;
    selectedDate = today;

    displayOrders(); // re-filter & render tanpa refresh
  }
}, 30000); // check setiap 30 saat