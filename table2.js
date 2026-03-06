// ======================================================================
// 📌 GLOBAL STATE & PEMBOLEH UBAH UTAMA
// ======================================================================
// Digunakan untuk simpan data order, status UI, dan kawalan auto-refresh

let orders = [];                     // Simpan semua order dari backend
let selectedDate = null;             // Tarikh yang dipilih (format MY)
let editingOrderId = null;           // OrderID yang sedang diedit
let isUserEditing = false;           // Flag: user sedang edit input / dropdown
let selectedFeed = "all";            // Feed yang dipilih (default: all)
let isSelectingBin = false;          // Flag: user sedang pilih dropdown Bin
let allowAutoRefresh = true;         // Kawal auto-refresh (pause bila user interact)
let userSelectingStatus = false;     // Flag: dropdown Production Status sedang dibuka
let userEditingETF = false;          // Flag: user sedang edit ETF (date/time)
let etfTimeout = null;               // Timeout untuk kawal sambung auto-refresh ETF


// ======================================================================
// 🎨 CSS MINIMUM (BLINK & STATUS KHAS)
// ======================================================================
// CSS disuntik terus melalui JavaScript untuk elak fail CSS berasingan

const blinkStyle = document.createElement("style");
blinkStyle.textContent = `
.blink-green { animation: blinkGreen 5s infinite; }
@keyframes blinkGreen {
  0%,100% { background-color: yellowgreen; }
  50% { background-color: transparent; }
}

.blink-red { animation: blinkRed 5s infinite; }
@keyframes blinkRed {
  0%,100% { background-color: red; color: white; }
  50% { background-color: transparent; color: black; }
}

.blink-orange-plate { animation: blinkOren 5s infinite; }
@keyframes blinkOren {
  0%,100% { background-color: orange; color: black; }
  50% { background-color: transparent; }
}
`;
document.head.appendChild(blinkStyle);

// Style khas untuk order Delayed
const delayedStyle = document.createElement("style");
delayedStyle.textContent = `
.row-delayed {
  background-color: gold !important; /* Papar Delayed dengan warna emas */
}
.production-status-select.delayed {
  background-color: gold;
  font-weight: bold;
}
`;
document.head.appendChild(delayedStyle);

const blinkEtaStyle = document.createElement("style");
blinkEtaStyle.textContent = `
.blink-orange {
  animation: blinkOrange 5s linear infinite;
}
@keyframes blinkOrange {
  0%,100% { background-color: orange; color: black; }
  50% { background-color: transparent; }
}
`;
document.head.appendChild(blinkEtaStyle);

// ======================================================================
// 💾 LOCAL STORAGE (STATE KEKAL WALAU REFRESH)
// ======================================================================
// acknowledgedOrders: simpan order Planning yang telah di-acknowledge
// expiredOrders     : simpan order yang telah tamat tempoh

let acknowledgedOrders = JSON.parse(
  localStorage.getItem("acknowledgedOrders") || "{}"
);
// format: { OrderID: timestamp }

let expiredOrders = new Set(
  JSON.parse(localStorage.getItem("expiredOrders")) || []
);

// Helper untuk simpan semula ke localStorage
const saveAcknowledgedOrders = () => {
  localStorage.setItem(
    "acknowledgedOrders",
    JSON.stringify(acknowledgedOrders)
  );
};

const saveExpiredOrders = () =>
  localStorage.setItem("expiredOrders", JSON.stringify([...expiredOrders]));


// ======================================================================
// 🟠 ETA BLINK LOCAL STORAGE (PRODUCTION)
// ======================================================================
// Format: [OrderID, OrderID, ...]

const getEtaBlinkList = () =>
  JSON.parse(localStorage.getItem("etaBlinkListProd") || "[]");

const saveEtaBlinkList = list =>
  localStorage.setItem("etaBlinkListProd", JSON.stringify(list));

const addEtaBlink = orderId => {
  const list = getEtaBlinkList();
  if (!list.includes(orderId)) {
    list.push(orderId);
    saveEtaBlinkList(list);
  }
};

const removeEtaBlink = orderId => {
  const list = getEtaBlinkList().filter(id => id !== orderId);
  saveEtaBlinkList(list);
};


// ======================================================================
// 🖱️ EVENT LISTENER – KAWAL INTERAKSI USER
// ======================================================================
// Tujuan utama: elak auto-refresh overwrite input bila user sedang edit

// Detect bila user fokus pada input / select

document.addEventListener("focusin", e => {
  if (
    e.target.classList &&
    (e.target.classList.contains("production-status-select") ||
     e.target.tagName === "SELECT" ||
     e.target.tagName === "INPUT")
  ) {
    isUserEditing = true;
  }
});

// Detect bila user keluar dari input / select

document.addEventListener("focusout", e => {
  if (
    e.target.classList &&
    (e.target.classList.contains("production-status-select") ||
     e.target.tagName === "SELECT" ||
     e.target.tagName === "INPUT")
  ) {
    isUserEditing = false;
  }
});

// Detect bila user buka dropdown Bin

document.addEventListener("mousedown", e => {
  if (
    e.target &&
    e.target.tagName === "SELECT" &&
    e.target.onchange &&
    e.target.onchange.toString().includes("updateBin")
  ) {
    isSelectingBin = true;
  }
});

// Detect bila dropdown Bin ditutup (klik luar)

document.addEventListener("click", e => {
  if (isSelectingBin && !(e.target && e.target.tagName === "SELECT")) {
    setTimeout(() => {
      isSelectingBin = false;
    }, 200); // beri masa dropdown tutup sepenuhnya
  }
});

// Detect bila user buka dropdown Production Status

document.addEventListener("mousedown", e => {
  if (
    e.target &&
    e.target.tagName === "SELECT" &&
    e.target.classList.contains("production-status-select")
  ) {
    userSelectingStatus = true;
    allowAutoRefresh = false; // 🚫 pause auto-refresh
  }
});

// Detect bila dropdown Production Status ditutup

document.addEventListener("click", e => {
  if (userSelectingStatus && !e.target.classList.contains("production-status-select")) {
    setTimeout(() => {
      userSelectingStatus = false;
      allowAutoRefresh = true; // ✅ sambung auto-refresh
    }, 400);
  }
});

// Detect bila user edit ETF (date / time)

document.addEventListener("focusin", e => {
  if (e.target.matches(".etf-cell input[type='date'], .etf-cell input[type='time']")) {
    userEditingETF = true;
    allowAutoRefresh = false;
    if (etfTimeout) clearTimeout(etfTimeout);
  }
});

// Bila user tamat edit ETF

document.addEventListener("focusout", e => {
  if (e.target.matches(".etf-cell input[type='date'], .etf-cell input[type='time']")) {
    etfTimeout = setTimeout(() => {
      userEditingETF = false;
      allowAutoRefresh = true;
    }, 2000); // delay untuk elak refresh terlalu cepat
  }
});


// ======================================================================
// 📅 DATE & TIME HELPER FUNCTIONS
// ======================================================================
// Fungsi kecil untuk format tarikh & masa

const getTodayDateString = () => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const formatDateMY = d => {
  const date = new Date(d);
  return `${String(date.getDate()).padStart(2,"0")}/${String(date.getMonth()+1).padStart(2,"0")}/${date.getFullYear()}`;
};

const formatDateTimeMY = s => {
  if (!s) return "";
  return new Date(s).toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
};

const formatDateForInput = s => {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

const formatTimeForInput = s => {
  const d = s ? new Date(s) : new Date();
  return `${String(d.getHours()).padStart(2,"0")}:00`;
};


// ======================================================================
// 🪟 MODAL & BIN HELPER
// ======================================================================

function closeModal() {
  const el = document.getElementById("editModal");
  if (el) el.style.display = "none";
  editingOrderId = null;
}

// Papar input custom Bin jika user pilih "custom"
function toggleCustomBinInput() {
  const binSelect = document.getElementById("editBin");
  const customInput = document.getElementById("customBinInput");
  if (!binSelect || !customInput) return;

  if (binSelect.value === "custom") {
    customInput.style.display = "block";
  } else {
    customInput.style.display = "none";
    customInput.value = "";
  }
}


// ======================================================================
// 🔍 DETECT PERUBAHAN ETA (PERSIST SAMPAI ARRIVAL)
// ======================================================================
function detectETAChange(oldOrders, newOrders) {
  newOrders.forEach(n => {
    const old = oldOrders.find(o => o.OrderID === n.OrderID);
    if (!old) return;

    // ETA berubah & belum arrival → simpan blink
    if (
      old.ETA &&
      n.ETA &&
      old.ETA !== n.ETA &&
      !n.ActualArrivalTime
    ) {
      addEtaBlink(n.OrderID);
    }

    // Arrival sudah ada → buang blink
    if (n.ActualArrivalTime) {
      removeEtaBlink(n.OrderID);
    }
  });
}

// ======================================================================
// 🔄 SYNC DATA DENGAN BACKEND
// ======================================================================
// Ambil data dari server & map ke struktur frontend

async function syncWithDatabase() {
  // 🚫 Jangan sync jika user sedang interact
  if (!allowAutoRefresh || userSelectingStatus || isSelectingBin || isUserEditing || userEditingETF) {
    return;
  }

  try {
    const res = await fetch("http://localhost:8080/get_orders");
    if (!res.ok) throw new Error("Network error");

    let latest = await res.json();

    // Mapping field backend → frontend
    latest = latest.map(o => ({
      OrderID: o.OrderID,
      NumberPlate: o.NumberPlate,
      ProductName: o.ProductName,
      Quantity: o.Quantity,
      ETA: o.ETA,
      Type: o.Type,
      ProductionStatus: o.ProductionStatus,
      LoadingArea: o.LoadingArea || o.loading_area || "",
      Bin: o.Bin || o.bin || "",
      ETF: o.ETF || o.etf || "",
      ActualArrivalTime: o.ActualArrivalTime || o.actual_arrival_time || "",
      ActualDepartureTime: o.ActualDepartureTime || o.actual_departure_time || ""
    }));

    const previousOrders = [...orders];

    // Merge dengan data lama (elak overwrite input user)
    orders = latest.map(n => {
      const old = orders.find(o => o.OrderID === n.OrderID);
      if (!old) return n;

      // Jangan overwrite ETF jika user sedang edit
      if (userEditingETF) n.ETF = old.ETF;

      if (isUserEditing && old.OrderID === editingOrderId)
        return { ...n, ProductionStatus: old.ProductionStatus };

      return {
        ...n,
        ProductionStatus: n.ProductionStatus || old.ProductionStatus,
        LoadingArea: n.LoadingArea || old.LoadingArea,
        Bin: n.Bin || old.Bin,
        ETF: n.ETF || old.ETF,
      };
    });
    detectETAChange(previousOrders, orders);
    displayOrders();

  } catch (e) {
    console.error("Sync error:", e);
  }
}


// ======================================================================
// 🚀 INIT PAGE (LOAD AWAL)
// ======================================================================

window.addEventListener("DOMContentLoaded", () => {
  const today = getTodayDateString();
  const selectDay = document.getElementById("selectDay");

  if (selectDay) selectDay.value = today;

  selectedDate = formatDateMY(today);
  displayOrders();
});

let lastKnownDate = getTodayDateString();

setInterval(() => {
  const today = getTodayDateString();

  if (today !== lastKnownDate) {
    console.log("📅 Date changed → auto switch to today");

    lastKnownDate = today;

    // Update input date
    const selectDay = document.getElementById("selectDay");
    if (selectDay) selectDay.value = today;

    // Update filter date (format MY)
    selectedDate = formatDateMY(today);

    // Refresh UI
    displayOrders();
  }
}, 10000); // check setiap 10 saat

// ======================================================================
// 🔎 FILTER & NOTICE HELPER
// ======================================================================

// Tujuan:
// - Order Delayed sentiasa dipaparkan
// - Order lain masih ikut filter tarikh ETA
const filterByDay = sel =>
  !sel
    ? orders
    : orders.filter(o => {
        if (!o.ETA) return false;

        const status = (o.ProductionStatus || "").toLowerCase();

        // ✅ FIX: Delayed bypass filter tarikh
        if (status === "delayed") return true;

        // 🔹 Order biasa ikut tarikh ETA
        return formatDateMY(o.ETA) === sel;
      });

// Tentukan sama ada NOTICE perlu dipaparkan (Planning + belum acknowledge)
const shouldShowNotice = o =>
  (o.ProductionStatus || "").toLowerCase().trim() === "planning" &&
  !acknowledgedOrders[o.OrderID];


// ======================================================================
// 🎨 CORE RENDER FUNCTION
// ======================================================================
// Fungsi utama untuk:
// - Tapis order ikut tarikh & feed
// - Susun keutamaan status (Delayed, Planning, Ready, dll)
// - Render row ke table Bulk & Bag
// - Kira TOTAL quantity
// - Handle blink logic (ETA, arrival, overdue)

function displayOrders() {

  // ----------------------------------------------------------------------
  // 📋 DAPATKAN BODY TABLE
  // ----------------------------------------------------------------------
  const bulkBody = document.querySelector("#bulkTable tbody");
  const bagBody  = document.querySelector("#bagTable tbody");
  if (!bulkBody || !bagBody) return;

  bulkBody.innerHTML = "";
  bagBody.innerHTML  = "";


  // ----------------------------------------------------------------------
  // 🔎 FILTER ORDER IKUT TARIKH & FEED
  // ----------------------------------------------------------------------
  let filtered = filterByDay(selectedDate || getTodayDateString());

  // Jika feed dipilih (bukan ALL), tapis ikut ProductName
  // Nota: Status Delayed tidak dipaparkan bila feed spesifik dipilih
  if (selectedFeed !== "all") {
    filtered = filtered.filter(o => {
      const status = (o.ProductionStatus || "").toLowerCase();
      return o.ProductName === selectedFeed && status !== "delayed";
    });
  }


  // ----------------------------------------------------------------------
  // 🥇 KEUTAMAAN STATUS (UNTUK SORTING)
  // ----------------------------------------------------------------------
  // Nilai lebih kecil = lebih atas dalam table
  const priority = s => {
    s = (s || "").toLowerCase();
    if (s === "delayed") return 0;                 // paling atas
    if (["planning","preparing"].includes(s)) return 1;
    if (s === "ready") return 2;
    if (s === "complete") return 3;
    if (["cancel","cancle"].includes(s)) return 4;
    return 5;
  };


  // ----------------------------------------------------------------------
  // 🔃 SORT ORDER
  // ----------------------------------------------------------------------
  filtered.sort((a, b) => {
    const pa = priority(a.ProductionStatus);
    const pb = priority(b.ProductionStatus);

    // Utamakan ikut status
    if (pa !== pb) return pa - pb;

    // Planning & Preparing ikut ETA
    // Nota: Delayed TIDAK ikut ETA
    if (pa === 1 && a.ProductionStatus?.toLowerCase() !== "delayed") {
      return new Date(a.ETA) - new Date(b.ETA);
    }
    return 0;
  });


  // ----------------------------------------------------------------------
  // 🧮 TOTAL QUANTITY
  // ----------------------------------------------------------------------
  let totalBulk = 0;
  let totalBag  = 0;


  // ----------------------------------------------------------------------
  // 🧱 BINA ROW UNTUK SETIAP ORDER
  // ----------------------------------------------------------------------
  filtered.forEach(order => {

    const row = document.createElement("tr");
    const s = (order.ProductionStatus || "").toLowerCase();
    const cancelled = ["cancel","cancle"].includes(s);


    // ------------------------------------------------------------------
    // 🎨 CLASS ROW IKUT STATUS
    // ------------------------------------------------------------------
    if (s === "ready")    row.classList.add("status-ready-row");
    if (s === "complete") row.classList.add("status-complete-row");
    if (cancelled)         row.classList.add("status-cancel-row");


    const cancelAttr  = cancelled ? "disabled" : "";
    const cancelClass = cancelled ? 'class="cancelled-text"' : "";


    // ------------------------------------------------------------------
    // 🔽 KOLOM PRODUCTION STATUS
    // ------------------------------------------------------------------
    let prodCol = "";

    if (cancelled) {
      prodCol = `<td class="status-col status-cancel">Cancel</td>`;
    }
    else if (s === "complete") {
      prodCol = `<td class="status-col status-complete">Complete</td>`;
    }
    else if (s === "delayed") {
      // Delayed: hanya boleh tukar ke Ready
      prodCol = `
        <td>
          <select class="production-status-select delayed"
            onchange="quickUpdateStatus(${order.OrderID},this.value)">
            <option value="Delayed" selected>Delayed</option>
            <option value="Ready">Ready</option>
          </select>
        </td>`;
    }
    else {
      // Status biasa (Planning / Preparing / Ready)
      prodCol = `
        <td>
          <select class="production-status-select ${s}"
            onchange="quickUpdateStatus(${order.OrderID},this.value)">
            <option value="Planning"  ${order.ProductionStatus === "Planning"  ? "selected" : ""}>Planning</option>
            <option value="Preparing" ${order.ProductionStatus === "Preparing" ? "selected" : ""}>Preparing</option>
            <option value="Ready"     ${order.ProductionStatus === "Ready"     ? "selected" : ""}>Ready</option>
            <option value="Delayed">Delayed</option>
          </select>
        </td>`;
    }


    // ------------------------------------------------------------------
    // 🚩 RED FLAG (DISABLE JIKA CANCEL)
    // ------------------------------------------------------------------
    const redFlag = cancelled
      ? `<span class="red-flag" style="opacity:.4;cursor:not-allowed;" title="Order cancelled — Red Flag disabled">🚩</span>`
      : `<span class="red-flag" onclick="handleRedFlag(${order.OrderID})" title="Send message to Sales Department">🚩</span>`;


    // ------------------------------------------------------------------
    // 🧾 ISI KANDUNGAN ROW
    // ------------------------------------------------------------------
    row.innerHTML = `
      <td ${cancelClass}>${shouldShowNotice(order) ? '<span class="notice-label">NOTICE!!</span>' : ""}
        <strong class="plate-cell">${order.NumberPlate}</strong>
      </td>
      <td ${cancelClass}>${order.ProductName}</td>
      <td ${cancelClass}>${order.Quantity}</td>
      <td ${cancelClass}>${formatDateTimeMY(order.ETA)}</td>
      ${prodCol}
      <td>
        <select onchange="updateBin(${order.OrderID},this.value)" ${cancelAttr}>
          <option value="" disabled ${!order.Bin ? "selected" : ""}>Select...</option>
          ${order.Bin && !/^FF\d+$/i.test(order.Bin)
            ? `<option value="${order.Bin}" selected>${order.Bin}</option>`
            : ""}
          <option value="custom">Custom</option>
          ${Array.from({ length: 30 }, (_, i) => {
            const val = `FF${i + 1}`;
            return `<option value="${val}" ${order.Bin === val ? "selected" : ""}>${val}</option>`;
          }).join("")}
        </select>
      </td>
      <td class="etf-cell">
  <input type="date"
    value="${order.ETF ? formatDateForInput(order.ETF) : ""}"
    onchange="updateETF(${order.OrderID},this.value,'date')"
    ${cancelAttr}>

  <input type="time"
    value="${order.ETF ? formatTimeForInput(order.ETF) : ""}"
    onchange="updateETF(${order.OrderID},this.value,'time')"
    ${cancelAttr}>

  <button
    type="button"
    class="clear-etf-btn"
    onclick="clearETF(${order.OrderID})"
    ${cancelAttr}
    title="Clear ETF">
    Clear ✖
  </button>

  ${redFlag}
</td>
`;

      // ------------------------------------------------------------------
// 🟠 ETA BLINK (5 SAAT)
// ------------------------------------------------------------------
const etaCell = row.querySelector("td:nth-child(4)");
if (etaCell) {
  etaCell.classList.remove("blink-orange");

  const blinkList = getEtaBlinkList();

  if (blinkList.includes(order.OrderID) && !order.ActualArrivalTime) {
    etaCell.classList.add("blink-orange");
  }
}

// Jika arrival sudah ada → buang dari localStorage
if (order.ActualArrivalTime) {
  removeEtaBlink(order.OrderID);
}

    // ------------------------------------------------------------------
    // 🟡 STYLE KHAS DELAYED
    // ------------------------------------------------------------------
    if (s === "delayed") row.classList.add("row-delayed");


    // ------------------------------------------------------------------
    // 🚦 BLINK LOGIC NUMBER PLATE
    // ------------------------------------------------------------------
// 🚦 BLINK LOGIC NUMBER PLATE (FINAL & STABLE)
const plate = row.querySelector(".plate-cell");
if (plate) {
  const td = plate.closest("td");

  // Reset semua class
  td.classList.remove(
    "blink-green",
    "blink-red",
    "blink-orange-plate"
  );

  const now = new Date();
  const eta = new Date(order.ETA || 0);
  const hasArrival = !!order.ActualArrivalTime;
  const arrival = hasArrival ? new Date(order.ActualArrivalTime) : null;

  // 🔴 ETA lepas + belum arrival
  if (!hasArrival && now > eta) {
    td.classList.add("blink-red");
  }

  // 🟡 Arrival dibuat SELEPAS ETA
  else if (hasArrival && arrival > eta) {
    td.classList.add("blink-orange-plate");
  }

  // 🟢 Arrival dibuat SEBELUM ETA & masih sebelum ETA
  else if (hasArrival && now <= eta) {
    td.classList.add("blink-green"); // yellowgreen blink
  }

  // 🟢 Arrival dibuat SEBELUM ETA & ETA dah lepas
  else if (hasArrival && arrival <= eta && now > eta) {
    td.classList.add("blink-green");
  }
}


    // ------------------------------------------------------------------
    // 📦 MASUKKAN KE TABLE & KIRA TOTAL
    // ------------------------------------------------------------------
    if (order.Type?.toLowerCase() === "bulk") {
      bulkBody.appendChild(row);

      // Tidak kira Cancel & Delayed dalam TOTAL
      if (!cancelled && s !== "delayed") {
        totalBulk += parseFloat(order.Quantity) || 0;
      }
    }
    else {
      bagBody.appendChild(row);
      if (!cancelled) totalBag += parseFloat(order.Quantity) || 0;
    }
  });


  // ----------------------------------------------------------------------
  // ➕ PAPAR BARIS TOTAL
  // ----------------------------------------------------------------------
  const addTotalRow = (tbody, total) => {
    if (!tbody) return;
    const tr = document.createElement("tr");
    tr.classList.add("total-row");
    tr.innerHTML = `
      <td colspan="2" style="text-align:right;font-weight:bold;">TOTAL:</td>
      <td style="font-weight:bold;">${total.toLocaleString()}</td>
      <td colspan="4"></td>`;
    tr.style.background = "#fff";
    tbody.appendChild(tr);
  };

  if (bulkBody.rows.length) addTotalRow(bulkBody, totalBulk);
  if (bagBody.rows.length)  addTotalRow(bagBody, totalBag);
}


// ======================================================================
// 🔽 FEED FILTER HELPER
// ======================================================================

function populateFeedOptions() {
  const sel = document.getElementById("feedFilter");
  if (!sel) return;

  sel.innerHTML = '<option value="all">All</option>';

  [...new Set(orders.map(o => o.ProductName).filter(Boolean))]
    .forEach(f => {
      const opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f;
      sel.appendChild(opt);
    });
}

function applyFeedFilter() {
  const el = document.getElementById("feedFilter");
  selectedFeed = el?.value || "all";
  displayOrders();
}


// ======================================================================
// 🔄 AUTO REFRESH HELPER
// ======================================================================

const refreshOrdersUI = async () => {
  await syncWithDatabase();
  displayOrders();
  applyFeedFilter();
  console.log("🔄 Auto refreshed after update");
};

// ======================================================
// 🔁 FORCE ONE-TIME REFRESH (SELEPAS USER UPDATE)
// ======================================================
// Digunakan untuk elak UI "tersangkut" tanpa klik luar
async function forceRefreshOnce(delay = 300) {
  setTimeout(async () => {
    isUserEditing = false;
    userEditingETF = false;
    isSelectingBin = false;
    userSelectingStatus = false;
    allowAutoRefresh = true;

    await syncWithDatabase();
    displayOrders();
  }, delay);
}


// ============================================================================
// 📌 GENERIC UPDATE HELPER
// Fungsi asas untuk hantar data kemas kini ke backend (PUT request)
// Digunakan oleh fungsi lain supaya format request kekal konsisten
// ============================================================================
async function updateOrderField(data) {
  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });

    // Jika response bukan OK, anggap update gagal
    if (!res.ok) throw new Error("Update failed");

    return true; // berjaya update
  } catch (e) {
    console.error("Update error:", e);
    return false; // gagal update
  }
}


// ============================================================================
// 📌 QUICK UPDATE STATUS (Production Status)
// Digunakan bila user tukar status terus dari dropdown (Planning → Ready dll)
// Mengekalkan behaviour asal termasuk:
// - Pause auto refresh
// - Simpan acknowledgedOrders
// - Refresh bersyarat (Complete / Cancel sahaja)
// ============================================================================
async function quickUpdateStatus(orderId, newStatus) {
  // Cari order berdasarkan OrderID
  const order = orders.find(o => o.OrderID === orderId);
  if (!order) return;

  // Data yang akan dihantar ke backend
  const updateData = {
    orderId: order.OrderID,
    numberPlate: order.NumberPlate,
    productionStatus: newStatus,
    loadingArea: order.LoadingArea || "",
    loadingTime: null,
    bin: order.Bin || "",
    type: order.Type || ""
  };

  // 🚫 Hentikan auto refresh sementara user sedang update status
  allowAutoRefresh = false;

  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData)
    });

    if (res.ok) {
      // Kemas kini status dalam data tempatan
      order.ProductionStatus = newStatus;

      // Jika status Preparing atau Ready → tandakan sebagai acknowledged
      if (["preparing", "ready"].includes(newStatus.toLowerCase())) {
        acknowledgedOrders[orderId] = Date.now();
        saveAcknowledgedOrders();
      }

      // Kemas kini warna / class dropdown tanpa reload penuh
      const dropdown = document.querySelector(
        `select.production-status-select[onchange*="${order.OrderID}"]`
      );
      if (dropdown) {
        dropdown.classList.remove("planning", "preparing", "ready");
        dropdown.classList.add(newStatus.toLowerCase());
      }

      // Render semula table & notifikasi
      displayOrders();
      loadNotifications();
      // 🔧 FIX: force refresh untuk Preparing / Ready
      if (["preparing", "ready"].includes(newStatus.toLowerCase())) {
        forceRefreshOnce();
      }

      // ✅ Sync penuh hanya jika status Complete atau Cancel
      if (
        newStatus.toLowerCase() === "complete" ||
        newStatus.toLowerCase() === "cancel" ||
        newStatus.toLowerCase() === "cancle"
      ) {
        console.log("🔁 Refresh triggered by complete/cancel update");
        await syncWithDatabase();
        await loadNotifications();
      }

    } else {
      const result = await res.json();
      alert("Error: " + (result.error || JSON.stringify(result)));
    }
  } catch (err) {
    console.error("Error updating production status:", err);
  } finally {
    // 🕓 Hidupkan semula auto refresh selepas 2 saat
    setTimeout(() => (allowAutoRefresh = true), 2000);
  }
}

function cleanupAcknowledgedOrders() {
  const now = Date.now();
  let changed = false;

  Object.entries(acknowledgedOrders).forEach(([id, ts]) => {
    if (now - ts > 60000) { // 1 minit
      delete acknowledgedOrders[id];
      changed = true;
    }
  });

  if (changed) saveAcknowledgedOrders();
}

// Jalankan setiap 30 saat
setInterval(cleanupAcknowledgedOrders, 30000);


// ============================================================================
// 📌 UPDATE ETF (Estimated Time Finish)
// Update tarikh atau masa ETF tanpa perlu full refresh table
// ============================================================================
async function updateETF(id, val, type) {
  const o = orders.find(x => x.OrderID === id);
  if (!o) return;

  // Ambil ETF sedia ada atau guna masa sekarang
  let d = o.ETF ? new Date(o.ETF) : new Date();
  d.setMinutes(0, 0, 0); // reset saat & milisaat

  // Jika user ubah tarikh
  if (type === "date") {
    const [yyyy, mm, dd] = val.split("-");
    d.setFullYear(yyyy, mm - 1, dd);
  }
  // Jika user ubah masa
  else if (type === "time") {
    const [hh, min] = val.split(":");
    d.setHours(hh, min);
  }

  // Format datetime untuk simpan ke backend
  const s = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  o.ETF = s;

  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: id,
        numberPlate: o.NumberPlate,
        productionStatus: o.ProductionStatus,
        loadingArea: o.LoadingArea,
        bin: o.Bin,
        type: o.Type,
        loadingTime: null,
        etf: s
      })
    });

    if (!res.ok) console.error("ETF update failed");
  } catch (err) {
    console.error("ETF update error:", err);
  }
  // 🔧 FIX: refresh UI lepas edit ETF
  forceRefreshOnce(500);
}

// ============================================================================
// ❌ CLEAR ETF (RESET DATE & TIME → NULL)
// ============================================================================
// - Kosongkan input
// - Update backend supaya ETF = NULL
// - Lepaskan auto-refresh guard dengan selamat
async function clearETF(id) {
  const o = orders.find(x => x.OrderID === id);
  if (!o) return;

  // Flag: user sedang edit ETF
  userEditingETF = true;
  allowAutoRefresh = false;

  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: id,
        numberPlate: o.NumberPlate,
        productionStatus: o.ProductionStatus,
        loadingArea: o.LoadingArea,
        bin: o.Bin,
        type: o.Type,
        loadingTime: null,
        etf: null              // 🔥 INI PENTING
      })
    });

    if (!res.ok) {
      console.error("Clear ETF failed");
      return;
    }

    // ✅ Update local state
    o.ETF = null;

    // Kosongkan input secara direct (UX cepat)
    const row = document.querySelector(`button[onclick="clearETF(${id})"]`)?.closest("tr");
    if (row) {
      const dateInput = row.querySelector("input[type='date']");
      const timeInput = row.querySelector("input[type='time']");
      if (dateInput) dateInput.value = "";
      if (timeInput) timeInput.value = "";
    }

  } catch (err) {
    console.error("Clear ETF error:", err);
  } finally {
    // Lepaskan lock & refresh sekali
    forceRefreshOnce(300);
  }
}


// ============================================================================
// 📌 UPDATE LOADING AREA
// Kemas kini lokasi loading tanpa menutup dropdown
// ============================================================================
async function updateLoadingArea(id, newValue) {
  const o = orders.find(x => x.OrderID === id);
  if (!o) return;

  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: id,
        numberPlate: o.NumberPlate,
        productionStatus: o.ProductionStatus,
        loadingArea: newValue,
        bin: o.Bin,
        type: o.Type,
        loadingTime: null
      })
    });

    if (res.ok) {
      // Simpan nilai baru secara local
      o.LoadingArea = newValue;

      // Pastikan dropdown kekal pada nilai yang dipilih
      const selectEl = document.querySelector(
        `tr td select[onchange*="updateLoadingArea(${id},"]`
      );
      if (selectEl) selectEl.value = newValue;
    } else {
      console.error("Loading Area update failed");
    }
  } catch (err) {
    console.error("Loading Area update error:", err);
  }
}


// ============================================================================
// 📌 UPDATE BIN
// Termasuk sokongan:
// - Auto uppercase (ff → FF)
// - Custom bin
// - Simpan ke localStorage
// ============================================================================
async function updateBin(id, val) {
  const o = orders.find(x => x.OrderID === id);
  if (!o) return;

  const td = document
    .querySelector(`select[onchange*="updateBin(${id},"]`)
    ?.parentElement;
  if (!td) return;

  // Tukar ff kepada FF
  if (/^ff\d+/i.test(val)) {
    val = val.toUpperCase();
  }

  // Jika user pilih "custom"
  if (val === "custom") {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "exp: FF1,...";
    input.value = o.Bin && !/^FF\d+$/i.test(o.Bin) ? o.Bin : "";

    input.onchange = async (e) => {
      let customValue = e.target.value.trim();

      // Auto uppercase jika perlu
      if (/^ff\d+/i.test(customValue)) {
        customValue = customValue.toUpperCase();
      }

      if (customValue) {
        await updateBin(id, customValue);
        displayOrders(); // refresh table supaya dropdown kemas kini
      }
    };

    td.appendChild(input);
    input.focus();
    return;
  }

  // Update bin ke backend
  try {
    const res = await fetch("http://localhost:8080/update_order_status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: id,
        numberPlate: o.NumberPlate,
        productionStatus: o.ProductionStatus,
        loadingArea: o.LoadingArea,
        bin: val,
        type: o.Type,
        loadingTime: null
      })
    });

    if (res.ok) {
      o.Bin = val;

      const selectEl = td.querySelector("select");
      if (selectEl) {
        // Pastikan custom value wujud dalam dropdown
        let existing = [...selectEl.options].find(opt => opt.value === val);
        if (!existing) {
          const newOpt = new Option(val, val, true, true);
          selectEl.appendChild(newOpt);
        }
        selectEl.value = val;
      }

      // Simpan bin ke localStorage
      localStorage.setItem(
  `bin_${id}`,
  JSON.stringify({
    value: val,
    expiresAt: Date.now() + 60000 // 1 minit
  })
);
    } else {
      console.error("Bin update failed");
    }
  } catch (err) {
    console.error("Bin update error:", err);
  }
  // 🔧 FIX: refresh UI lepas update Bin
  forceRefreshOnce();
}

function cleanupBinStorage() {
  const now = Date.now();

  Object.keys(localStorage).forEach(key => {
    if (!key.startsWith("bin_")) return;

    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (data?.expiresAt && now > data.expiresAt) {
        localStorage.removeItem(key);
      }
    } catch {
      localStorage.removeItem(key); // corrupted → buang
    }
  });
}

// Run setiap 30 saat
setInterval(cleanupBinStorage, 30000);

// ======================================================
// 📌 FUNGSI: BUKA EDIT MODAL & ISI DATA ORDER
// ======================================================
function openEditModal(orderId) {
  // Cari order berdasarkan OrderID
  const order = orders.find(o => o.OrderID === orderId);
  if (!order) return;

  // ❌ Sekat edit jika order telah dibatalkan
  const statusLower = (order.ProductionStatus || "").toLowerCase();
  if (statusLower === "cancel" || statusLower === "cancle") {
    alert("This order has been cancelled. Editing is disabled.");
    return;
  }

  // Simpan OrderID yang sedang diedit
  editingOrderId = orderId;

  // ===============================
  // 🚚 Number Plate
  // ===============================
  const np = document.getElementById("editNumberPlate");
  if (np) np.value = order.NumberPlate || "";

  // ===============================
  // 📍 Loading Area (ikut Type)
  // ===============================
  const loadingAreaSelect = document.getElementById("editLoadingArea");
  if (loadingAreaSelect) {
    loadingAreaSelect.innerHTML = "";

    // Option default
    const defaultOption = new Option("Loading Area", "");
    loadingAreaSelect.appendChild(defaultOption);

    // Jika BULK → A, B, C | selain BULK → 1,2,3,4
    const options =
      order.Type?.toLowerCase() === "bulk"
        ? ["A", "B", "C"]
        : ["1", "2", "3", "4"];

    options.forEach(opt => {
      const optionEl = new Option(
        opt,
        opt,
        false,
        order.LoadingArea === opt
      );
      loadingAreaSelect.appendChild(optionEl);
    });
  }

  // ===============================
  // 🗃️ Bin Selection
  // ===============================
  const binSelect = document.getElementById("editBin");
  if (binSelect) {
    binSelect.innerHTML = "";

    // Option default (disabled)
    binSelect.appendChild(new Option("Select...", "", false, !order.Bin));
    binSelect.options[0].disabled = true;

    // Option Custom
    binSelect.appendChild(new Option("Custom", "custom"));

    // Senarai bin FF1 → FF30
    for (let i = 1; i <= 30; i++) {
      const val = `FF${i}`;
      binSelect.appendChild(
        new Option(val, val, false, order.Bin === val)
      );
    }
  }

  // ===============================
  // ✏️ Custom Bin Input
  // ===============================
  const customInput = document.getElementById("customBinInput");
  if (customInput && binSelect) {
    // Jika bin ikut format FF
    if (order.Bin && /^FF\d+$/i.test(order.Bin)) {
      binSelect.value = order.Bin;
      customInput.style.display = "none";
      customInput.value = "";
    }
    // Jika bin custom
    else if (order.Bin) {
      binSelect.value = "custom";
      customInput.style.display = "block";
      customInput.value = order.Bin;
    }
    // Jika tiada bin
    else {
      binSelect.value = "";
      customInput.style.display = "none";
      customInput.value = "";
    }
  }

  // ===============================
  // 📦 Papar Modal
  // ===============================
  const modal = document.getElementById("editModal");
  if (modal) modal.style.display = "block";
}

// ======================================================
// 📌 SUBMIT EDIT FORM
// ======================================================
const editForm = document.getElementById("editForm");
if (editForm) {
  editForm.onsubmit = async function (e) {
    e.preventDefault();

    // Pastikan ada order yang sedang diedit
    if (!editingOrderId) return;

    const order = orders.find(o => o.OrderID === editingOrderId);
    if (!order) return;

    // ===============================
    // Ambil nilai BIN
    // ===============================
    let binValue = document.getElementById("editBin")?.value;
    if (binValue === "custom") {
      binValue =
        document.getElementById("customBinInput")?.value.trim() || "";
    }

    // ===============================
    // Data untuk dihantar ke API
    // ===============================
    const updateData = {
      orderId: order.OrderID,
      numberPlate: order.NumberPlate,
      loadingArea: document.getElementById("editLoadingArea")?.value || "",
      bin: binValue,
      type: order.Type || "",
      productionStatus: order.ProductionStatus || "Planning",
      loadingTime: null
    };

    try {
      // Hantar update ke backend
      const res = await fetch(
        "http://localhost:8080/update_order_status",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updateData)
        }
      );

      // ===============================
      // Jika berjaya
      // ===============================
      if (res.ok) {
        const idx = orders.findIndex(
          o => o.OrderID === editingOrderId
        );

        // Update data lokal (frontend)
        if (idx !== -1) {
          orders[idx] = {
            ...orders[idx],
            LoadingArea: updateData.loadingArea,
            Bin: updateData.bin
          };
        }

        displayOrders();
        closeModal();
        loadNotifications();
        alert("Order updated");
        // 🔧 FIX: pastikan UI sync selepas edit modal
        forceRefreshOnce();
      }
      // ===============================
      // Jika gagal
      // ===============================
      else {
        const result = await res.json();
        alert("Error: " + (result.error || JSON.stringify(result)));
      }
    } catch (err) {
      console.error("Edit submit error:", err);
    }
  };
}

// ======================================================
// 📅 DATE PICKER FILTER
// ======================================================
const selectDayEl = document.getElementById("selectDay");
if (selectDayEl) {
  selectDayEl.addEventListener("change", function () {
    // Jika tarikh dipilih → format DD/MM/YYYY
    if (this.value) {
      const [yyyy, mm, dd] = this.value.split("-");
      selectedDate = `${dd}/${mm}/${yyyy}`;
    } else {
      selectedDate = null;
    }
    displayOrders();
  });
}

// ======================================================
// 🔄 RESET TARIKH KE HARI INI
// ======================================================
const resetDayBtn = document.getElementById("resetDay");
if (resetDayBtn) {
  resetDayBtn.addEventListener("click", function () {
    const today = new Date();

    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");

    const todayStr = `${yyyy}-${mm}-${dd}`;

    // Set semula input date
    const selectDay = document.getElementById("selectDay");
    if (selectDay) selectDay.value = todayStr;

    // Simpan tarikh format Malaysia
    selectedDate = formatDateMY(today);
    displayOrders();
  });
}


// ======================================================
// 📌 NOTIFICATIONS
// 📌 Fungsi: Fetch notifikasi dari server & bina dropdown
// ======================================================

// DOM elements untuk notification
const notifBtn = document.getElementById("notificationBtn2");
const notifDropdown = document.getElementById("notifDropdown");
const notifCount = document.getElementById("notifCount2");

// ======================================================
// 📌 Toggle dropdown bila click button
// ======================================================
if (notifBtn) {
  notifBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!notifDropdown) return;
    notifDropdown.style.display =
      notifDropdown.style.display === "none" ? "block" : "none";
  });
}

// 📌 Tutup dropdown bila click di luar
document.addEventListener("click", (e) => {
  if (!notifDropdown || !notifBtn) return;
  if (
    notifDropdown.style.display === "block" &&
    !notifBtn.contains(e.target) &&
    !notifDropdown.contains(e.target)
  ) {
    notifDropdown.style.display = "none";
  }
});

// Cache & timeout tracking
let notifCache = {};
let readyTimeouts = {};

// ======================================================
// 📌 loadNotifications
// 📌 Fungsi: fetch notifikasi, proses message, sorting & bina elemen
// ======================================================
async function loadNotifications() {
  if (isSelectingBin) return; // 🚫 skip notif refresh jika user tengah pilih Bin

  try {
    // Fetch notifications dari backend
    const res = await fetch("http://localhost:8080/notifications");
    if (!res.ok) throw new Error("Failed to fetch notifications");
    const notifs = await res.json();
    if (!notifDropdown) return;

    notifDropdown.innerHTML = "";

    // Jika tiada notifikasi
    if (!Array.isArray(notifs) || notifs.length === 0) {
      notifDropdown.innerHTML = `<div class="notif-item">No notifications</div>`;
      if (notifCount) notifCount.style.display = "none";
      return;
    }

    let latestNotifByOrder = {};

    // ======================================================
    // 📌 Proses setiap notifikasi
    // ======================================================
    for (const n of notifs) {
      const orderId = n.OrderID;
      const msg = (n.Message || "").toLowerCase();
      const order = orders.find(o => o.OrderID == orderId);
      let finalMessage = "New Order";

      if (notifCache[orderId] && order) {
        const prevOrder = notifCache[orderId].__orderData || {};
        const isEdited =
          prevOrder.NumberPlate !== order.NumberPlate ||
          prevOrder.ProductName !== order.ProductName ||
          prevOrder.Quantity !== order.Quantity ||
          prevOrder.ETA !== order.ETA;

        if (isEdited) finalMessage = "Edit Order";
        else if (/preparing/i.test(msg)) finalMessage = "Production Status: Preparing";
        else if (/ready/i.test(msg)) {
          finalMessage = "Production Status: Ready";
          if (!readyTimeouts[orderId]) readyTimeouts[orderId] = Date.now();
        }
        else if (/complete/i.test(msg)) {
          finalMessage = "Production Status: Complete";
          if (!readyTimeouts[orderId]) readyTimeouts[orderId] = Date.now();
        }
        else finalMessage = notifCache[orderId].Message;
      }

      // Simpan notifikasi terkini dalam cache
      latestNotifByOrder[orderId] = {
        ...n,
        Message: finalMessage,
        __orderData: order ? { ...order } : {}
      };
      notifCache[orderId] = latestNotifByOrder[orderId];
    }

    // ======================================================
    // 📌 Filter & expired handling
    // ======================================================
    const displayList = Object.values(latestNotifByOrder).filter(n => {
      if (expiredOrders.has(n.OrderID)) return false;

      if (/ready|complete/i.test(n.Message)) {
        const since = readyTimeouts[n.OrderID] || 0;
        if (Date.now() - since > 30000) {
          acknowledgedOrders.delete(n.OrderID);
          saveAcknowledgedOrders();
          expiredOrders.add(n.ORDERID);
          saveExpiredOrders();
          delete readyTimeouts[n.ORDERID];
          return false;
        }
      }
      return true;
    });

    // ======================================================
    // 📌 Sorting mengikut priority message
    // ======================================================
    displayList.sort((a, b) => {
      const priority = msg => {
        if (/edit order/i.test(msg)) return 0;
        if (/ready/i.test(msg)) return 1;
        if (/preparing/i.test(msg)) return 2;
        if (/new order/i.test(msg)) return 3;
        return 4;
      };
      return priority(a.Message) - priority(b.Message);
    });

    // ======================================================
    // 📌 Update badge count
    // ======================================================
    if (notifCount) {
      notifCount.textContent = displayList.length;
      notifCount.style.display = displayList.length > 0 ? "inline-block" : "none";
    }

    // ======================================================
    // 📌 Bina elemen dropdown untuk setiap notifikasi
    // ======================================================
    displayList.forEach(n => {
      const order = orders.find(o => o.OrderID == n.OrderID);

      // 🕓 ETA Handling
      let formattedTime = "[N/A]";
      if (order && order.ETA) {
        try {
          const etaDate = new Date(order.ETA);
          if (!isNaN(etaDate)) {
            formattedTime = `[${formatDateTimeMY(order.ETA)}]`;
          }
        } catch {
          formattedTime = "[Invalid ETA]";
        }
      }

      // Info tambahan order
      const orderInfo = `(${(order?.Type || n.Type || "N/A").toUpperCase()}, ${order?.NumberPlate || n.NumberPlate || "N/A"}, Order ${n.OrderID})`;

      // Tetapkan class warna/status
      let statusClass = "";
      if (/new order/i.test(n.Message)) statusClass = "notif-new";
      else if (/edit order/i.test(n.Message)) statusClass = "notif-edit";
      else if (/preparing/i.test(n.Message)) statusClass = "notif-preparing";
      else if (/ready/i.test(n.Message)) statusClass = "notif-ready";
      else if (/complete/i.test(n.Message)) statusClass = "notif-complete";

      // Bina elemen notifikasi
      const item = document.createElement("div");
      item.className = `notif-item ${statusClass}`;
      item.innerHTML = `${formattedTime} ${n.Message} ${orderInfo}`;

      notifDropdown.appendChild(item);
    });

  } catch (err) {
    console.error("Notification error:", err);
  }
}

// ======================================================
// 🕒 EXPPIRED ORDERS CLEANUP
// ======================================================

// Tambah order yang telah expired ke localStorage (dengan timestamp 5 saat)
function addExpiredOrder(orderId) {
  let expiredList = JSON.parse(localStorage.getItem("expiredOrders")) || [];
  expiredList.push({ id: orderId, expiredAt: Date.now() + 5000 });
  localStorage.setItem("expiredOrders", JSON.stringify(expiredList));
}

// Buang expired order dari localStorage setiap saat
function cleanupExpiredOrders() {
  let expiredList = JSON.parse(localStorage.getItem("expiredOrders")) || [];
  const now = Date.now();
  expiredList = expiredList.filter(item => now < item.expiredAt);
  localStorage.setItem("expiredOrders", JSON.stringify(expiredList));
}

// Jalankan cleanup setiap 1 saat
setInterval(cleanupExpiredOrders, 1000);

// ======================================================
// 🔽 UPDATE FEED DROPDOWN BERDASARKAN TARIKH TERPILIH
// ======================================================
function updateFeedDropdown() {
  const feedFilter = document.getElementById("feedFilter");
  if (!feedFilter) return;

  const filterDate = selectedDate || getTodayDateString();

  // Filter order ikut tarikh dan status bukan delayed
  const filteredOrders = orders.filter(o => {
    if (!o.ETA) return false;
    const etaDate = formatDateMY(new Date(o.ETA));
    const status = (o.ProductionStatus || "").toLowerCase();
    return etaDate === filterDate && status !== "delayed";
  });

  // Ambil senarai unik ProductName (feed)
  const feedCodes = [...new Set(filteredOrders.map(o => o.ProductName))].sort();

  // Reset dropdown dan tambah option "All"
  feedFilter.innerHTML = `<option value="all">All</option>`;
  feedCodes.forEach(feed => {
    const opt = document.createElement("option");
    opt.value = feed;
    opt.textContent = feed;
    feedFilter.appendChild(opt);
  });

  // Kekalkan feed yang telah dipilih
  if (feedCodes.includes(selectedFeed)) feedFilter.value = selectedFeed;
  else selectedFeed = "all";

  // Event onchange dropdown
  feedFilter.onchange = () => {
    selectedFeed = feedFilter.value;
    displayOrders();
  };
}

// ======================================================
// 🖥️ WRAP DISPLAYORDERS UNTUK UPDATE SUMMARY & FEED
// ======================================================
const originalDisplayOrders = displayOrders;
displayOrders = function() {
  originalDisplayOrders();         // Panggil fungsi asal
  applyFeedFilterAndTotal();       // Update summary container
  updateFeedDropdown();            // Update feed dropdown
};

// ======================================================
// 📊 APPLY FEED FILTER & KIRA TOTAL QTY
// ======================================================
function applyFeedFilterAndTotal() {
  const filterDate = selectedDate || getTodayDateString();

  // Filter order ikut tarikh
  let filteredOrders = orders.filter(o => {
    if (!o.ETA) return false;
    const etaDate = formatDateMY(new Date(o.ETA));
    return etaDate === filterDate;
  });

  // Filter order yang tidak dibatalkan atau delayed
  filteredOrders = filteredOrders.filter(o => {
    const status = (o.ProductionStatus || "").toLowerCase();
    return status !== "cancel" && status !== "cancle" && status !== "delayed";
  });

  // Filter ikut feed jika selectedFeed bukan "all"
  if (selectedFeed !== "all") {
    filteredOrders = filteredOrders.filter(o => o.ProductName === selectedFeed);
  }

  // Kira total qty mengikut feed
  const totalQtyByFeed = {};
  filteredOrders.forEach(o => {
    totalQtyByFeed[o.ProductName] = (totalQtyByFeed[o.ProductName] || 0) + (parseFloat(o.Quantity) || 0);
  });

  // Paparkan dalam summary container
  const summaryContainer = document.getElementById("summaryContainer");
  if (summaryContainer) {
    summaryContainer.innerHTML =
      Object.entries(totalQtyByFeed)
        .map(([feed, qty]) => `<div>${feed}: <strong>${qty}</strong></div>`)
        .join("") || "<div>No data</div>";
  }
}

// ======================================================
// 🔢 SORT TABLE HELPER BERDASARKAN ETA
// ======================================================
function sortTableByETA(tableSelector) {
  const table = document.querySelector(tableSelector);
  if (!table) return;

  const tbody = table.querySelector("tbody");
  const rows = Array.from(tbody.querySelectorAll("tr")).filter(r => 
    !r.classList.contains("total-row") && r.style.display !== "none"
  );

  // Sort ikut tarikh
  rows.sort((a,b) => {
    const dateA = new Date(a.querySelector("td:nth-child(4)")?.textContent || "");
    const dateB = new Date(b.querySelector("td:nth-child(4)")?.textContent || "");
    return dateA - dateB;
  });

  // Append semula rows
  rows.forEach(r => tbody.appendChild(r));

  // Pastikan total-row kekal di hujung
  const totalRow = tbody.querySelector(".total-row");
  if (totalRow) tbody.appendChild(totalRow);
}

// ======================================================
// 📈 SUMMARY FEED VIEW TOGGLE & BUILDER
// ======================================================
const summaryBtn = document.getElementById("summaryFeedBtn");
const summaryContainer = document.getElementById("summaryFeedContainer");
const summaryTableBody = document.querySelector("#summaryFeedTable tbody");

// Mula-mula sembunyikan summary
if (summaryContainer) summaryContainer.style.display = "none";
if (summaryBtn) summaryBtn.textContent = "Summary View";

// Toggle button untuk summary feed
if (summaryBtn) {
  summaryBtn.addEventListener("click", () => {
    const isVisible = window.getComputedStyle(summaryContainer).display !== "none";
    if (isVisible) {
      summaryContainer.style.display = "none";
      summaryBtn.textContent = "Summary View";
    } else {
      showSummaryFeed();
      summaryContainer.style.display = "block";
      summaryBtn.textContent = "Summary View";
    }
  });
}

// Build summary feed table
function showSummaryFeed() {
  if (!summaryTableBody) return;
  summaryTableBody.innerHTML = "";

  const filterDate = selectedDate || getTodayDateString();

  // Filter order: ikut tarikh, bukan cancelled/delayed, type bulk
  const filteredOrders = orders.filter(o => {
    if (!o.ETA) return false;
    const etaDate = formatDateMY(new Date(o.ETA));
    const status = (o.ProductionStatus || "").toLowerCase();
    const isSameDay = etaDate === filterDate;
    const notCancelled = status !== "cancel" && status !== "cancle" && status !== "delayed";
    const isBulk = (o.Type || "").toLowerCase() === "bulk";
    return isSameDay && notCancelled && isBulk;
  });

  // Kira total qty ikut feed
  const feedTotals = {};
  filteredOrders.forEach(order => {
    const feed = order.ProductName || "Unknown Feed";
    const qty = parseFloat(order.Quantity) || 0;
    feedTotals[feed] = (feedTotals[feed] || 0) + qty;
  });

  // Paparkan setiap feed
  let grandTotal = 0;
  Object.entries(feedTotals).forEach(([feed, total]) => {
    const row = document.createElement("tr");
    const tdFeed = document.createElement("td"); tdFeed.textContent = feed;
    const tdQty = document.createElement("td"); tdQty.textContent = Math.round(total);
    row.append(tdFeed, tdQty);
    summaryTableBody.appendChild(row);
    grandTotal += total;
  });

  // Jika tiada data
  if (Object.keys(feedTotals).length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = `<td colspan="2" style="text-align:center;">No data available</td>`;
    summaryTableBody.appendChild(row);
    return;
  }

  // Row total
  const totalRow = document.createElement("tr");
  totalRow.style.fontWeight = "bold";
  totalRow.style.backgroundColor = "#ffffffff";
  totalRow.innerHTML = `<td style="text-align:right;">TOTAL:</td><td>${Math.round(grandTotal)}</td>`;
  summaryTableBody.appendChild(totalRow);
}

// ======================================================
// 📌 FUNGSI: RED FLAG HELPER (INTERACTIVE PROMPT)
// ======================================================
function handleRedFlag(orderId) {
  // Cari order berdasarkan OrderID
  const order = orders.find(o => o.OrderID === orderId);
  if (!order) return;

  // Format tarikh ETA ikut format Malaysia
  const etaFormatted = formatDateTimeMY(order.ETA);

  // Senarai isu yang boleh dipilih
  const issues = [
    {
      key: "Number Plate",
      msg: `Sales try check the Number Plate: '${order.NumberPlate}' ETA: '${etaFormatted}' Type: '${order.Type}' Maybe Number Plate wrong write. ID: ${order.OrderID}`
    },
    {
      key: "Feed Code",
      msg: `Sales try check the Feed Code: '${order.ProductName}' Number Plate: '${order.NumberPlate}' ETA: '${etaFormatted}' Type: '${order.Type}' Maybe Feed Code wrong write. ID: ${order.OrderID}`
    },
    {
      key: "Quantity",
      msg: `Sales try check the Quantity: '${order.Quantity}' Number Plate: '${order.NumberPlate}' ETA: '${etaFormatted}' Type: '${order.Type}' Maybe Quantity wrong write. ID: ${order.ORDERID}`
    },
    {
      key: "ETA",
      msg: `Sales try check the ETA: '${etaFormatted}' Number Plate: '${order.NumberPlate}' Type: '${order.Type}' Maybe ETA wrong write. ID: ${order.OrderID}`
    }
  ];

  // 📋 Susun text pilihan untuk prompt
  let optionsText = "Select issue:\n";
  issues.forEach((i, idx) => optionsText += `${idx + 1}. ${i.key}\n`);

  // Prompt user untuk pilih isu
  const choice = prompt(optionsText, "1");
  const issueIndex = parseInt(choice) - 1;

  // Jika pilihan sah, tanya pengesahan dan simpan ke localStorage
  if (issueIndex >= 0 && issueIndex < issues.length) {
    const selectedMessage = issues[issueIndex].msg;

    if (confirm(`Do you want to send this Message?\n\n${selectedMessage}`)) {
      let redFlags = JSON.parse(localStorage.getItem("redFlags")) || [];
      redFlags.push({
        orderId: order.OrderID,
        message: selectedMessage,
        createdAt: new Date().toISOString()
      });

      // Simpan red flags ke localStorage
      localStorage.setItem("redFlags", JSON.stringify(redFlags));
      alert("✅ Message has been sent to Sales Department");
    }
  } 
  // Jika pilihan tidak sah
  else {
    alert("❌ Invalid selection.");
  }
}

// ======================================================
// 📌 AUTO-INIT & INTERVALS
// ======================================================
// Sync database setiap 5 saat, jika auto refresh dibenarkan
setInterval(() => {
  if (allowAutoRefresh && !userSelectingStatus) {
    syncWithDatabase();
  }
}, 5000);

// Load notifikasi setiap 5 saat, jika auto refresh dibenarkan
setInterval(() => {
  if (allowAutoRefresh && !userSelectingStatus) {
    loadNotifications();
  }
}, 5000);

// ===================== END OF FILE =====================

