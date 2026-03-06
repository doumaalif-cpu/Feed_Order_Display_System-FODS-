// ==============================
// 📌 CSS BLINKING EFFECT + HIDE LoadingArea COLUMN
// ==============================
const blinkEffectStyle = document.createElement('style');
blinkEffectStyle.textContent = `
/* 🟢 Arrival sebelum ETA */
@keyframes blinkGreen {
  0%, 100% { background-color: yellowgreen; }
  50% { background-color: white; }
}
.blink-green {
  animation: blinkGreen 5s infinite;
}

/* 🔴 ETA lepas, tiada arrival */
@keyframes blinkRed {
  0%, 100% { background-color: red; color: white; }
  50% { background-color: transparent; color: black; }
}
.blink-red {
  animation: blinkRed 5s infinite;
}

/* 🟡 ETA lepas + arrival ada */
@keyframes blinkOrange {
  0%, 100% { background-color: orange; }
  50% { background-color: white; }
}
.blink-orange {
  animation: blinkOrange 5s infinite;
}

/* Hide LoadingArea */
th:nth-child(7),
td:nth-child(7) {
  display: none !important;
}
`;
document.head.appendChild(blinkEffectStyle);

// ==============================
// 📌 STATE
// ==============================
let orders = [];
let selectedDate = null;
let dateFilterTimeout = null;
let isUserEditing = false; // ✅ elak auto refresh bila dropdown dibuka

// ==================================================
// ✅ BLINKING EFFECT: Actual Arrival & ETA Overdue (Per OrderID unik)
// ==================================================
function applyBlinkingEffects() {
  const plateCells = document.querySelectorAll('td[data-id] strong');

  plateCells.forEach(cell => {
    const td = cell.closest('td');
    if (!td) return;

    // Reset semua blink
    td.classList.remove('blink-green', 'blink-red', 'blink-orange');

    const orderId = td.getAttribute('data-id');
    const order = orders.find(o => String(o.OrderID) === String(orderId));
    if (!order) return;

    const now = Date.now();
    const eta = order.ETA ? new Date(order.ETA).getTime() : null;
    const actualArrival = order.ActualArrivalTime
      ? new Date(order.ActualArrivalTime).getTime()
      : null;

    // =============================
    // ✅ ADA ACTUAL ARRIVAL
    // =============================
    if (actualArrival && eta) {

      // 🟢 Arrival dibuat SEBELUM / SAMA ETA → KEKAL HIJAU
      if (actualArrival <= eta) {
        td.classList.add('blink-green');
        return;
      }

      // 🟠 Arrival dibuat SELEPAS ETA
      if (actualArrival > eta) {
        td.classList.add('blink-orange');
        return;
      }
    }

    // =============================
    // 🔴 ETA LEPAS + TIADA ARRIVAL
    // =============================
    if (eta && now > eta && !actualArrival) {
      td.classList.add('blink-red');
    }
  });
}

// ==============================
// 📅 AUTO SET TARIKH HARI INI DALAM INPUT DATE
// ==============================
window.addEventListener("DOMContentLoaded", () => {
  const dateInput = document.getElementById("selectDay");
  if (!dateInput) return;

  // Dapatkan tarikh hari ini (format yyyy-mm-dd untuk input date)
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const formatted = `${yyyy}-${mm}-${dd}`;

  // Set value input tarikh
  dateInput.value = formatted;

  // Simpan selectedDate untuk fungsi filter
  selectedDate = formatted;

  // Papar terus data ikut tarikh hari ini
  if (typeof displayOrders === "function") {
    displayOrders();
  }
});

// ==============================
// ⏸️ DETECT USER EDIT DROPDOWN
// ==============================
document.addEventListener('change', (e) => {
  if (e.target.classList.contains('packing-status-select')) {
    // Bila user pilih status, tunggu 2s sebelum boleh refresh semula
    isUserEditing = true;
    setTimeout(() => {
      isUserEditing = false;
    }, 2000);
  }
});

document.addEventListener('focusin', (e) => {
  if (e.target.classList.contains('packing-status-select')) {
    isUserEditing = true;
  }
});
document.addEventListener('focusout', (e) => {
  if (e.target.classList.contains('packing-status-select')) {
    setTimeout(() => { isUserEditing = false; }, 1000);
  }
});

// ==============================
// 📌 HELPERS
// ==============================
function getById(orderId) {
  return orders.find(o => String(o.OrderID) === String(orderId));
}

function getTodayDateString() {
  const today = new Date();
  return today.toISOString().split("T")[0];
}

function onlyDateStr(iso) {
  if (!iso) return "";
  return new Date(iso).toISOString().split("T")[0];
}

// ==============================
// 📌 STATUS CLASS HELPERS
// ==============================
function getProductionStatusClass(status) {
  if (!status) return 'status-col';
  switch (status.toLowerCase()) {
    case 'planning': return 'status-col status-planning';
    case 'cooking': return 'status-col status-cooking';
    case 'ready': return 'status-col status-ready';
    case 'complete': return 'status-col status-complete';
    default: return 'status-col';
  }
}

function getPackingStatusClass(status) {
  if (!status) return '';
  switch (status.toLowerCase()) {
    case 'planning': return 'status-planning';
    case 'packing': return 'status-packing';
    case 'loading': return 'status-loading';
    case 'complete': return 'status-complete';
    default: return '';
  }
}

function getPackingOptions(type, currentStatus) {
  const isBulk = type?.toLowerCase() === 'bulk';

  // 💡 Untuk Bulk: hanya tunjuk Planning & Complete
  // tetapi kekalkan “Loading” jika sedang aktif supaya dropdown tetap tunjuk status sebenar
  let options;
  if (isBulk) {
    if (currentStatus === 'Loading') {
      // Jika order sedang “Loading”, tetap tunjukkan option Loading supaya dropdown tak kosong
      options = ['Planning', 'Loading', 'Complete'];
    } else {
      options = ['Planning', 'Complete']; // hanya dua pilihan
    }
  } else {
    // Bukan Bulk → normal (Planning, Packing, Loading, Complete)
    options = ['Planning', 'Packing', 'Loading', 'Complete'];
  }

  return options
    .map(opt => `<option value="${opt}" ${currentStatus === opt ? 'selected' : ''}>${opt}</option>`)
    .join('');
}

// ==============================
// 📌 SYNC DATA DARI DATABASE
// ==============================
async function syncWithDatabase() {
  const response = await fetch('http://localhost:8080/get_orders');
  const allOrders = await response.json();

  orders = allOrders.filter(order => {
    const status = order.ProductionStatus?.toLowerCase();
    return status === 'ready' || status === 'complete';
  });

  for (const order of orders) {
    if (!order.PackingStatus || order.PackingStatus.trim() === '') {
      await autoUpdatePackingStatus(order);
    }
  }

  displayOrders();
}

// Auto update empty PackingStatus → "Planning"
async function autoUpdatePackingStatus(order) {
  const updateData = {
    orderId: order.OrderID,
    numberPlate: order.NumberPlate || '',
    productionStatus: order.ProductionStatus || '',
    loadingArea: order.LoadingArea || '',
    loadingTime: order.LoadingTime || null,
    bin: order.Bin || '',
    type: order.Type || '',
    packingStatus: 'Planning'
  };

  await fetch('http://localhost:8080/update_order_status', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updateData)
  });
}

// ==============================
// 📌 RENDERING
// ==============================
function displayOrders() {
  const bulkBody = document.querySelector('#bulkTable tbody');
  const bagBody = document.querySelector('#bagTable tbody');
  bulkBody.innerHTML = '';
  bagBody.innerHTML = '';

  const filterDate = selectedDate || getTodayDateISO();
  const filteredOrders = filterByDay(filterDate);

  const sortedOrders = [...filteredOrders].sort((a, b) => {
    const aProd = a.ProductionStatus?.toLowerCase() || "";
    const bProd = b.ProductionStatus?.toLowerCase() || "";
    const aPack = a.PackingStatus?.toLowerCase() || "";
    const bPack = b.PackingStatus?.toLowerCase() || "";

    if (aProd === "complete" && aPack === "complete" && !(bProd === "complete" && bPack === "complete")) return 1;
    if (bProd === "complete" && bPack === "complete" && !(aProd === "complete" && aPack === "complete")) return -1;
    if (aProd === "complete" && bProd !== "complete") return 1;
    if (bProd === "complete" && aProd !== "complete") return -1;

    const aETA = a.ETA ? new Date(a.ETA).getTime() : Infinity;
    const bETA = b.ETA ? new Date(b.ETA).getTime() : Infinity;
    return aETA - bETA;
  });

  sortedOrders.forEach(order => {
    const row = document.createElement('tr');

    if (order.ProductionStatus?.toLowerCase() === 'complete') {
      row.style.backgroundColor = 'silver';
      row.style.color = 'black';
    }

    const packingClass = getPackingStatusClass(order.PackingStatus || 'Planning');
    const packingOptions = getPackingOptions(order.Type, order.PackingStatus);
    const prodClass = getProductionStatusClass(order.ProductionStatus);

    row.innerHTML = `
      <td data-id="${order.OrderID}"><strong>${order.NumberPlate}</strong></td>
      <td>${order.ProductName}</td>
      <td>${order.Quantity}</td>
      <td>${order.ETA ? new Date(order.ETA).toLocaleString("en-GB", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hour12: true
          }) : ''}</td>
      <td class="${prodClass}">${order.ProductionStatus || ''}</td>
      <td>
        <select class="packing-status-select ${packingClass}" 
          onchange="handlePackingStatusChange(${order.OrderID}, this.value)">
          ${packingOptions}
        </select>
      </td>
      <td>${order.LoadingArea || ''}</td> <!-- hidden by CSS -->
      <td>${order.Bin || ''}</td>
      <td>${order.LoadingTime ? new Date(order.LoadingTime).toLocaleString("en-GB", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hour12: true
          }) : ''}</td>
      <td><button class="Time_Action" onclick="handleSetTime(${order.OrderID})">Set Time</button></td>
    `;

    if (order.Type?.toLowerCase() === 'bulk') {
      bulkBody.appendChild(row);
    } else {
      bagBody.appendChild(row);
    }
  });

  applyBlinkingEffects();
}

// ==============================
// 📌 FILTER TARIKH (ETA)
// ==============================
function filterByDay(dateStr) {
  if (!dateStr) return orders;
  const startOfDay = new Date(`${dateStr}T00:00:00+08:00`).getTime();
  const endOfDay = startOfDay + (24 * 60 * 60 * 1000) - 1;
  return orders.filter(order => {
    if (!order.ETA) return false;
    const etaTime = new Date(order.ETA).getTime();
    return etaTime >= startOfDay && etaTime <= endOfDay;
  });
}

// ==============================
// 📌 ACTIONS
// ==============================

// 🟦 Bila ubah dropdown Packing Status
async function handlePackingStatusChange(orderId, newPackingStatus) {
  const order = getById(orderId);
  if (!order) return;

  const oldStatus = order.PackingStatus;
  order.PackingStatus = newPackingStatus;

  // Update UI terus
  const selectEl = document.querySelector(
    `select.packing-status-select[onchange*="(${orderId},"]`
  );
  if (selectEl) {
    selectEl.className = `packing-status-select ${getPackingStatusClass(newPackingStatus)}`;
  }

  const updateData = {
    orderId,
    numberPlate: order.NumberPlate || '',
    productionStatus: order.ProductionStatus || '',
    loadingArea: order.LoadingArea || '',
    loadingTime: order.LoadingTime || null,
    bin: order.Bin || '',
    type: order.Type || '',
    packingStatus: newPackingStatus
  };

  try {
    const res = await fetch('http://localhost:8080/update_order_status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateData)
    });

    if (!res.ok) {
      console.error('❌ Gagal update packing status:', res.statusText);
      // revert ke status lama bila gagal
      order.PackingStatus = oldStatus;
      if (selectEl) {
        selectEl.value = oldStatus;
        selectEl.className = `packing-status-select ${getPackingStatusClass(oldStatus)}`;
      }
    }
  } catch (err) {
    console.error('⚠️ Error update packing status:', err);
    order.PackingStatus = oldStatus;
    if (selectEl) {
      selectEl.value = oldStatus;
      selectEl.className = `packing-status-select ${getPackingStatusClass(oldStatus)}`;
    }
  }
}

// 🟨 Bila tekan “Set Time” → update masa & ubah PackingStatus ke “Loading”
async function handleSetTime(orderId) {
  const order = getById(orderId);
  if (!order) return;

  // Ambil masa semasa (ikut waktu Malaysia)
  const now = new Date();
  const nowLocalISO = now
    .toLocaleString("sv-SE", { timeZone: "Asia/Kuala_Lumpur" })
    .replace(" ", "T");

  // Update data yang akan dihantar ke backend
  const updateData = {
    orderId,
    numberPlate: order.NumberPlate || '',
    productionStatus: order.ProductionStatus || '',
    loadingArea: order.LoadingArea || '',
    loadingTime: nowLocalISO,          // ⏰ Set masa sekarang
    bin: order.Bin || '',
    type: order.Type || '',
    packingStatus: 'Loading'           // 🚚 Auto ubah status ke “Loading”
  };

  try {
    const res = await fetch('http://localhost:8080/update_order_status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateData)
    });

    if (res.ok) {
      console.log(`Order ${orderId} updated: SetTime + PackingStatus=Loading`);
      await syncWithDatabase();
    } else {
      console.error('Failed to update Set Time:', res.statusText);
    }
  } catch (err) {
    console.error('Error updating Set Time:', err);
  }
}

// ==============================
// 📅 TARIKH EVENT
// ==============================
document.getElementById("selectDay").addEventListener("change", function () {
  selectedDate = this.value;
  clearTimeout(dateFilterTimeout);
  dateFilterTimeout = setTimeout(displayOrders, 1000);
});

document.getElementById("resetDay").addEventListener("click", function () {
  const dateInput = document.getElementById("selectDay");

  // ✅ Dapatkan tarikh hari ini
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const formatted = `${yyyy}-${mm}-${dd}`;

  // ✅ Set semula value dan variable selectedDate
  dateInput.value = formatted;
  selectedDate = formatted;

  // ✅ Papar data semula untuk hari ini
  clearTimeout(dateFilterTimeout);
  dateFilterTimeout = setTimeout(displayOrders, 500);
});

// ==============================
// 🔔 NOTIFICATION SYSTEM (UNCHANGED)
// ==============================
let notifMap = new Map();
let dismissedNotifs = new Set();

async function syncNotifications() {
  try {
    const response = await fetch("http://localhost:8080/get_orders");
    const allOrders = await response.json();

    const relevantOrders = allOrders.filter(o => {
      const status = o.ProductionStatus?.toLowerCase();
      return status === "ready" || status === "complete";
    });

    const notifList = document.getElementById("notifDropdown3");
    const notifCount = document.getElementById("notifCount3");
    const now = Date.now();

    relevantOrders.forEach(order => {
      const orderId = order.OrderID;
      const type = order.Type?.toUpperCase() || "";
      const plate = order.NumberPlate || "";
      const prodStatus = order.ProductionStatus || "";
      const packStatus = order.PackingStatus || "";

      const timeStr = order.ETA
        ? new Date(order.ETA).toLocaleString("en-GB", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hour12: true,
          })
        : new Date().toLocaleString("en-GB", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hour12: true,
          });

      if (prodStatus.toLowerCase() === "ready") {
        if (!notifMap.has(orderId)) {
          notifMap.set(orderId, {
            type: "production",
            msg: `[${timeStr}] Production Status: Ready (${type}, ${plate}, Order ${orderId})`,
            timestamp: now
          });
        }
      }

      if (packStatus && packStatus.trim() !== "" && packStatus.toLowerCase() !== "planning") {
        if (dismissedNotifs.has(orderId)) return;
        const existing = notifMap.get(orderId);

        notifMap.set(orderId, {
          type: "packing",
          status: packStatus,
          msg: `[${timeStr}] Packing Status: "${packStatus}" (${type}, ${plate}, Order ${orderId})`,
          timestamp: now,
          expire:
            packStatus.toLowerCase() === "complete"
              ? existing?.expire || now + 30000
              : null
        });
      }
    });

    for (const [id, data] of notifMap.entries()) {
      if (data.expire && now > data.expire) {
        notifMap.delete(id);
        dismissedNotifs.add(id);
      }
    }

    const sortedNotifs = Array.from(notifMap.values()).sort((a, b) => {
      const priority = { "complete": 1, "loading": 2, "packing": 3, "production": 4 };
      const aKey = a.type === "packing" ? a.status?.toLowerCase() : a.type;
      const bKey = b.type === "packing" ? b.status?.toLowerCase() : b.type;
      return (priority[aKey] || 99) - (priority[bKey] || 99);
    });

    notifList.innerHTML = "";
    sortedNotifs.forEach((data) => {
      const li = document.createElement("li");
      li.textContent = data.msg;
      li.style.fontWeight = "bold";
      if (data.type === "production") {
        li.style.backgroundColor = "yellowgreen";
        li.style.color = "black";
      } else if (data.type === "packing") {
        const status = data.status?.toLowerCase() || "";
        if (status === "packing") {
          li.style.backgroundColor = "paleturquoise";
          li.style.color = "black";
        } else if (status === "loading") {
          li.style.backgroundColor = "green";
          li.style.color = "white";
        } else if (status === "complete") {
          li.style.backgroundColor = "rgb(120, 82, 169)";
          li.style.color = "white";
        }
      }
      notifList.appendChild(li);
    });

    notifCount.textContent = notifMap.size;
  } catch (err) {
    console.error("Error syncing notifications:", err);
  }
}

document.getElementById("notificationBtn3").addEventListener("click", () => {
  document.getElementById("notifDropdown3").classList.toggle("show");
});

// ==============================
// 📅 DATE UTILITIES
// ==============================
function getTodayDateISO() {
  const today = new Date();
  return today.toISOString().split("T")[0];
}

function formatDateDDMMYYYY(dateStr) {
  const d = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

// ==============================
// ⏱️ AUTO REFRESH
// ==============================
setInterval(() => {
  if (isUserEditing) return; // ⛔ skip refresh bila user sedang edit
  syncWithDatabase();
  syncNotifications();
  applyBlinkingEffects();
}, 5000);

syncNotifications();