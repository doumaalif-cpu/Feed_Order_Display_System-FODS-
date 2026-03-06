// ==================================================
// CSS: Styling untuk table row & button
// ==================================================
const style = document.createElement('style');
style.textContent = `
  /* === ROW COMPLETE === */
  .row-complete {
    background-color: silver !important;
    color: black;
  }

  /* === DISABLED BUTTON === */
  .btn-disabled {
    opacity: 0.5;
    pointer-events: none;
    background-color: grey !important;
    color: white !important;
    font-weight: bold;
    cursor: not-allowed;
  }

  /* === ALERT BUTTON (READY → COMPLETE) === */
  .btn-alert {
    animation: vibrate 0.3s infinite, blink 1s infinite;
    background-color: red !important;
    color: white !important;
    font-weight: bold;
  }

  /* === HIDE LOADING AREA COLUMN === */
  td.loading-area-cell, th.loading-area-header {
    display: none !important;
  }
`;
document.head.appendChild(style);

const blinkColorStyle = document.createElement('style');
blinkColorStyle.textContent = `
  @keyframes blinkGreen {
    0%, 100% { background-color: yellowgreen; }
    50% { background-color: white; }
  }

  @keyframes blinkRed {
    0%, 100% { background-color: red; color: white; }
    50% { background-color: white; color: black; }
  }

  @keyframes blinkOrange {
  0%, 100% { background-color: orange; }
  50% { background-color: white; }
  }

  .blink-green {
    animation: blinkGreen 5s infinite;
  }

  .blink-red {
    animation: blinkRed 5s infinite;
  }

  .blink-orange {
  animation: blinkOrange 5s infinite;
}
`;
document.head.appendChild(blinkColorStyle);

// ==================================================
// GLOBAL STATE
// ==================================================
let orders = [];
let selectedDate = getTodayMY();
let lastKnownDate = getTodayMY();

function getTodayMY() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ==================================================
// EVENT LISTENER: Date Picker & Reset Button
// ==================================================
document.getElementById("selectDay").value = selectedDate;

document.getElementById("selectDay").addEventListener("change", (e) => {
  selectedDate = e.target.value;
  displayOrders();
});

document.getElementById("resetDay").addEventListener("click", () => {
  selectedDate = getTodayMY();
  document.getElementById("selectDay").value = selectedDate;
  displayOrders();
});

// ==================================================
// SYNC DATA: Fetch Orders dari Database
// ==================================================
async function syncWithDatabase() {
  const response = await fetch('http://localhost:8080/get_orders');
  orders = await response.json();
  displayOrders();
}

// ==================================================
// UPDATE ORDER: Hantar perubahan ke backend
// ==================================================
async function updateOrder(orderId, field, value) {
  const fieldMap = {
    "ProductionStatus": "productionStatus",
    "PackingStatus": "packingStatus",
    "ActualArrivalTime": "actualArrivalTime",
    "ActualDepartureTime": "actualDepartureTime",
    "LoadingArea": "loadingArea",
    "LoadingTime": "loadingTime",
    "Bin": "bin",
    "ETA": "eta",
    "NumberPlate": "numberPlate",
    "ProductName": "productName",
    "Quantity": "quantity",
    "Type": "type"
  };

  const backendField = fieldMap[field] || field;

  const body = {
    orderId: orderId,
    [backendField]: value
  };

  console.log("Sending to backend:", body);

  await fetch('http://localhost:8080/update_order_status', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  await syncWithDatabase();
}

// ==================================================
// FILTER IKUT TARIKH (12AM – 11:59PM Malaysia Time)
// ==================================================
function isWithinSelectedDate(eta, dateStr) {
  if (!eta || !dateStr) return false;

  // Tarikh mula (00:00:00 MYT)
  const startOfDay = new Date(`${dateStr}T00:00:00+08:00`).getTime();
  // Tarikh akhir (23:59:59 MYT)
  const endOfDay = startOfDay + (24 * 60 * 60 * 1000) - 1;

  const etaTime = new Date(eta).getTime();
  return etaTime >= startOfDay && etaTime <= endOfDay;
}

// ==================================================
// DISPLAY ORDERS: Render Bulk & Bag Orders Table
// ==================================================
function displayOrders() {
  const bulkBody = document.querySelector('#bulkTable tbody');
  const bagBody = document.querySelector('#bagTable tbody');
  bulkBody.innerHTML = '';
  bagBody.innerHTML = '';

  // ==============================
  // 🔹 Filter ikut tarikh & bukan cancel
  // ==============================
  let filteredOrders = orders.filter(order => {
    const status = (order.ProductionStatus || '').toLowerCase().trim();
    if (status === 'cancel' || status === 'cancle') return false;
    return isWithinSelectedDate(order.ETA, selectedDate);
  });

  // ==============================
  // 🔹 Sort ikut ETA, tapi Complete selalu di bawah
  // ==============================
  filteredOrders.sort((a, b) => {
    const aStatus = (a.ProductionStatus || '').toLowerCase();
    const bStatus = (b.ProductionStatus || '').toLowerCase();

    if (aStatus === 'complete' && bStatus !== 'complete') return 1;
    if (bStatus === 'complete' && aStatus !== 'complete') return -1;

    return new Date(a.ETA) - new Date(b.ETA);
  });

  // ==============================
  // 🔹 Render setiap order
  // ==============================
  filteredOrders.forEach(order => {
    const row = document.createElement('tr');
    const prodStatus = (order.ProductionStatus || '').toLowerCase();

    // ✅ Row complete
    if (prodStatus === 'complete') {
      row.classList.add('row-complete');
    }

    // === Common Cells ===
    const tdNumber = document.createElement('td');
    tdNumber.textContent = order.NumberPlate;

    const now = new Date();
const etaTime = new Date(order.ETA);
const arrivalTime = order.ActualArrivalTime
  ? new Date(order.ActualArrivalTime)
  : null;

// RESET dulu (penting kalau refresh)
tdNumber.classList.remove('blink-green', 'blink-red', 'blink-yellow');

/**
 * RULE LOGIC (FINAL & BETUL)
 */

// 1️⃣ TIADA arrival & ETA lepas → 🔴 MERAH
if (!arrivalTime && now > etaTime) {
  tdNumber.classList.add('blink-red');
}

// 2️⃣ ADA arrival & arrival SEBELUM ETA → 🟢 HIJAU (KEKAL)
else if (arrivalTime && arrivalTime <= etaTime) {
  tdNumber.classList.add('blink-green');
}

// 3️⃣ ADA arrival & arrival SELEPAS ETA → 🟡 KUNING
else if (arrivalTime && arrivalTime > etaTime) {
  tdNumber.classList.add('blink-orange');
}

    const tdProduct = document.createElement('td');
    tdProduct.textContent = order.ProductName;

    const tdQty = document.createElement('td');
    tdQty.textContent = order.Quantity;

    const tdEta = document.createElement('td');
    tdEta.textContent = formatDateTime(order.ETA);

    // ==============================
    // 🔹 BULK ORDERS
    // ==============================
    if (order.Type && order.Type.toLowerCase() === 'bulk') {
      const tdProd = document.createElement('td');
      const prod = prodStatus;

      if (prod === 'planning') {
        tdProd.textContent = "Planning";
        tdProd.classList.add("status-planning");
      } else if (prod === 'preparing') {
        tdProd.textContent = "Preparing";
        tdProd.classList.add("status-preparing");
      } else if (prod === 'ready') {
        tdProd.textContent = "Ready";
        tdProd.classList.add("status-ready");
      } else if (prod === 'complete') {
        tdProd.textContent = "Complete";
        tdProd.classList.add("status-complete");
      } else if (prod === 'delayed') {
        tdProd.textContent = "Delayed";
        tdProd.style.backgroundColor = 'gold';  // 🔹 Hanya column Status
        tdProd.style.fontWeight = 'bold';
      } else {
        tdProd.textContent = order.ProductionStatus || '';
      }

      const tdLoad = document.createElement('td');
      tdLoad.textContent = order.LoadingArea || '';
      tdLoad.classList.add("loading-area-cell");

      const tdArrival = createArrivalCell(order);
      const tdDeparture = createDepartureCell(order);
      const tdActions = createActionsCell(order, "bulk");

      row.append(tdNumber, tdProduct, tdQty, tdEta, tdProd, tdLoad, tdArrival, tdDeparture, tdActions);
      bulkBody.appendChild(row);
    }

    // ==============================
    // 🔹 BAG ORDERS
    // ==============================
    else {
      const tdStatus = document.createElement('td');
      const prod = prodStatus;
      const pack = (order.PackingStatus || '').toLowerCase();

      if (prod === 'complete' || pack === 'complete') {
        tdStatus.textContent = "Complete";
        tdStatus.classList.add("status-complete");
      } else if (prod === 'planning') {
        tdStatus.textContent = "Planning";
        tdStatus.classList.add("status-planning");
      } else if (prod === 'preparing' || prod === 'ready' || pack === 'planning' || pack === 'loading' || pack === 'packing') {
        tdStatus.textContent = "Preparing";
        tdStatus.classList.add("status-preparing");
      } else if (prod === 'delayed') {
        tdStatus.textContent = "Delayed";
        tdStatus.style.backgroundColor = 'gold'; // 🔹 Hanya column Status
        tdStatus.style.fontWeight = 'bold';
      } else {
        tdStatus.textContent = prod || pack || '';
      }

      const tdLoad = document.createElement('td');
      tdLoad.textContent = order.LoadingArea || '';
      tdLoad.classList.add("loading-area-cell");

      const tdArrival = createArrivalCell(order);
      const tdDeparture = createDepartureCell(order);
      const tdActions = createActionsCell(order, "bag", tdStatus.textContent);

      row.append(tdNumber, tdProduct, tdQty, tdEta, tdStatus, tdLoad, tdArrival, tdDeparture, tdActions);
      bagBody.appendChild(row);
    }
  });
}


// ==================================================
// CREATE CELL: Arrival
// ==================================================
function createArrivalCell(order) {
  const td = document.createElement('td');
  td.textContent = order.ActualArrivalTime
    ? formatDateTime(order.ActualArrivalTime)
    : '';

  const btn = document.createElement('button');
  btn.textContent = "Set Arrival";
  btn.onclick = () => {
    const now = new Date();
    const malaysiaTime = new Date(now.getTime() + (8 * 60 * 60 * 1000))
      .toISOString()
      .slice(0, 19);
    updateOrder(order.OrderID, "ActualArrivalTime", malaysiaTime);
  };

  td.appendChild(btn);
  return td;
}

// ==================================================
// CREATE CELL: Departure
// ==================================================
function createDepartureCell(order) {
  const td = document.createElement('td');
  td.textContent = order.ActualDepartureTime
    ? formatDateTime(order.ActualDepartureTime)
    : '';

  const btn = document.createElement('button');
  btn.textContent = "Set Departure";
  btn.onclick = () => {
    const now = new Date();
    const malaysiaTime = new Date(now.getTime() + (8 * 60 * 60 * 1000))
      .toISOString()
      .slice(0, 19);
    updateOrder(order.OrderID, "ActualDepartureTime", malaysiaTime);
  };

  td.appendChild(btn);
  return td;
}

// ==================================================
// CREATE CELL: Actions (Complete Button)
// ==================================================
function createActionsCell(order, type, statusText = "") {
  const td = document.createElement('td');
  const btnComplete = document.createElement('button');
  btnComplete.textContent = "Complete";

  if (type === "bulk") {
    const status = (order.ProductionStatus || '').toLowerCase();

    if (status === 'ready') {
      btnComplete.classList.add('btn-alert');
      btnComplete.onclick = async () => {
        await updateOrder(order.OrderID, "ProductionStatus", "Complete");
        btnComplete.textContent = "Finish";
        btnComplete.classList.remove('btn-alert');
        btnComplete.classList.add('btn-disabled');
      };
    } else if (status === 'complete') {
      btnComplete.textContent = "Finish";
      btnComplete.classList.add('btn-disabled');
    } else {
      btnComplete.classList.add('btn-disabled');
    }
  } else {
    if (statusText.toLowerCase() === 'complete' && (order.ProductionStatus || '').toLowerCase() !== 'complete') {
      btnComplete.classList.add('btn-alert');
      btnComplete.onclick = async () => {
        await updateOrder(order.OrderID, "ProductionStatus", "Complete");
        btnComplete.textContent = "Finish";
        btnComplete.classList.remove('btn-alert');
        btnComplete.classList.add('btn-disabled');
      };
    } else if ((order.ProductionStatus || '').toLowerCase() === 'complete') {
      btnComplete.textContent = "Finish";
      btnComplete.classList.add('btn-disabled');
    } else {
      btnComplete.classList.add('btn-disabled');
    }
  }

  td.appendChild(btnComplete);
  return td;
}

function formatDateTime(dateString) {
  if (!dateString) return "";
  const d = new Date(dateString);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const time = d.toLocaleTimeString();

  return `${day}/${month}/${year}, ${time}`;
}

// ==================================================
// AUTO SYNC: Refresh Data setiap 3s
// ==================================================
syncWithDatabase();
setInterval(syncWithDatabase, 3000);

setInterval(() => {
  const today = getTodayMY();
  if (today !== lastKnownDate) {
    lastKnownDate = today;
    selectedDate = today;
    document.getElementById("selectDay").value = today;
    displayOrders();
    console.log("📅 Auto tukar ke hari baru (MY)");
  }
}, 30000); // check setiap 30s