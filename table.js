/***************************************************
 *  DOM Elements
 ***************************************************/
const modal = document.getElementById('addOrderModal');
const modalTitle = document.getElementById('modalTitle');
const addOrderForm = document.getElementById('addOrderForm');
const addBulkBtn = document.getElementById('addBulkBtn');
const addBagBtn = document.getElementById('addBagBtn');
const removeOrderBtn = document.getElementById('removeOrderBtn');
const bulkSelectAll = document.getElementById('bulkSelectAll');
const bagSelectAll = document.getElementById('bagSelectAll');
const selectDayInput = document.getElementById('selectDay');
const resetDayBtn = document.getElementById('resetDay');
const cancelOrderBtn = document.getElementById('cancelOrderBtn');
const notifDropdown = document.getElementById("notifDropdown");
const notifList = document.getElementById("notifList");
const notifBtn = document.getElementById("notificationBtn");
const notifCount = document.getElementById("notifCount");

/***************************************************
 *  Global State
 ***************************************************/
let orders = [];
let isEditing = false;
let editingOrderId = null;
let selectedDate = null;
let knownOrderIds = new Set();
let newOrderTimers = {}; // { OrderID: timestampMasaMula }
let notifications = [];
let activeNewOrders = new Set(); // simpan OrderID yg ada notif "New Order"
let selectedFeed = "all";
let manualNotifs = [];

/***************************************************
 *  Init Selected Date (default hari ini)
 ***************************************************/
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
selectedDate = today;
selectDayInput.value = today;

/***************************************************
 *  Styling: NEW! Badge Animation
 ***************************************************/
const newBadgeStyle = document.createElement('style');
newBadgeStyle.textContent = `
.new-badge {
  color: red; 
  font-weight: bold; 
  animation: vibratePulse 0.6s infinite; 
  margin-right: 6px; 
  display: inline-block; 
  text-shadow: 0 0 5px rgba(255, 0, 0, 0.6);
}
@keyframes vibratePulse {
  0%   { transform: scale(1) translateX(0); } 
  20%  { transform: scale(1.1) translateX(-1px); } 
  40%  { transform: scale(1.1) translateX(1px); } 
  60%  { transform: scale(1.1) translateX(-1px); } 
  80%  { transform: scale(1.1) translateX(1px); } 
  100% { transform: scale(1) translateX(0); }
}
`;
document.head.appendChild(newBadgeStyle);

// Styling untuk blink setiap 5s
const blinkStyle = document.createElement('style');
blinkStyle.textContent = `
.blink-red {
  animation: blinkRed 5s infinite;
}
@keyframes blinkRed {
  0%, 100% { background-color: red; color: white; }
  50%      { background-color: transparent; color: black; }
}
`;
document.head.appendChild(blinkStyle);

const plateExtraStyle = document.createElement("style");
plateExtraStyle.textContent = `
.blink-green {
  animation: blinkGreen 5s infinite;
}
@keyframes blinkGreen {
  0%, 100% { background-color: yellowgreen; }
  50%      { background-color: transparent; }
}

.blink-orange-plate {
  animation: blinkOrangePlate 5s infinite;
}
@keyframes blinkOrangePlate {
  0%, 100% { background-color: orange; color: black; }
  50% { background-color: transparent; color: black; }
}
`;
document.head.appendChild(plateExtraStyle);

// Styling untuk ETA blink oren
const etaBlinkStyle = document.createElement('style');
etaBlinkStyle.textContent = `
.blink-orange {
  animation: blinkOrange 5s infinite;
}
@keyframes blinkOrange {
  0%, 100% { background-color: orange; color: black; }
  50%      { background-color: transparent; color: black; }
}
.orange-static {
  background-color: orange !important;
  color: black !important;
  animation: none !important;
}
`;
document.head.appendChild(etaBlinkStyle);

/***************************************************
 *  Styling: DELAYED ORDER (Gold Highlight)
 ***************************************************/
const delayedStyle = document.createElement("style");
delayedStyle.textContent = `
/* Row Delayed warna GOLD */
tr.delayed-row {
  background-color: gold !important;
}

/* Checkbox Delayed → disable visual */
.delayed-checkbox {
  pointer-events: none;
  text-decoration: line-through;
  opacity: 0.6;
  cursor: not-allowed;
}

/* Edit button Delayed */
.delayed-edit {
  pointer-events: none;
  opacity: 0.5;
  text-decoration: line-through;
  cursor: not-allowed;
}
`;
document.head.appendChild(delayedStyle);

/***************************************************
 *  Helper: Susun Order
 *  1️⃣ Delayed → paling atas
 *  2️⃣ Normal → tengah
 *  3️⃣ Cancel → paling bawah
 ***************************************************/
function sortDelayedFirst(list) {
  return [...list].sort((a, b) => {
    const aStatus = (a.ProductionStatus || "").toLowerCase();
    const bStatus = (b.ProductionStatus || "").toLowerCase();

    const aDelayed = aStatus === "delayed";
    const bDelayed = bStatus === "delayed";

    const aCancel = aStatus === "cancel";
    const bCancel = bStatus === "cancel";

    // 🔴 Cancel sentiasa ke bawah
    if (aCancel && !bCancel) return 1;
    if (!aCancel && bCancel) return -1;

    // 🟡 Delayed sentiasa ke atas
    if (aDelayed && !bDelayed) return -1;
    if (!aDelayed && bDelayed) return 1;

    // ⏱️ Selebihnya ikut ETA
    return new Date(a.eta) - new Date(b.eta);
  });
}

/***************************************************
 *  Helper Functions
 ***************************************************/
// Format tarikh/masa dengan AM/PM (besar)
function formatDateTimeMY(dateString) {
  const date = new Date(dateString);
  return date.toLocaleString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).replace(/\b(am|pm)\b/, (m) => m.toUpperCase());
}

/***************************************************
 *  Filter Orders Ikut Selected Date (12AM - 12AM MYT)
 ***************************************************/
function filterOrdersByDate(allOrders) {
  if (!selectedDate) return allOrders;

  // Ambil tarikh asas (tanpa masa) ikut MYT
  const baseDate = new Date(selectedDate + "T00:00:00+08:00");

  // Range masa hari tu
  const startOfDay = baseDate.getTime();
  const endOfDay = startOfDay + (24 * 60 * 60 * 1000) - 1; // 11:59:59 PM

  return allOrders.filter(order => {
  const status = (order.ProductionStatus || "").toLowerCase();

  // 🔴 Delayed → sentiasa dipaparkan (carry forward)
  if (status === "delayed") return true;

  const orderTime = new Date(order.eta).getTime();
  return orderTime >= startOfDay && orderTime <= endOfDay;
});
}

/***************************************************
 *  ETA Blink Helper (etaBlinkDone REMOVED)
 ***************************************************/
function addEtaBlink(orderId) {
  let list = JSON.parse(localStorage.getItem("etaBlinkList")) || [];
  if (!list.includes(orderId)) {
    list.push(orderId);
    localStorage.setItem("etaBlinkList", JSON.stringify(list));
  }
}

function removeEtaBlink(orderId) {
  let list = JSON.parse(localStorage.getItem("etaBlinkList")) || [];
  list = list.filter(id => id !== orderId);
  localStorage.setItem("etaBlinkList", JSON.stringify(list));
}

function isEtaBlinking(orderId) {
  const list = JSON.parse(localStorage.getItem("etaBlinkList")) || [];
  return list.includes(orderId);
}

/***************************************************
 *  Sync & Display Orders
 ***************************************************/
async function syncWithDatabase(selectedOrders = []) {
  const response = await fetch('http://localhost:8080/get_orders');
  orders = (await response.json()).map(o => ({
    ...o,
    type: o.Type.toLowerCase(),
    eta: o.ETA
  }));

  const feedSafeOrders = orders.filter(o =>
  (o.ProductionStatus || "").toLowerCase() !== "delayed"
);

updateFeedDropdown(feedSafeOrders);

  // Kalau ada order "Preparing" atau "Ready" -> refresh notification
  const triggerRefresh = orders.some(o =>
    o.ProductionStatus === "Preparing" || o.ProductionStatus === "Ready"
  );

  displayOrders(selectedOrders);

  if (triggerRefresh) {
    await syncNotifications();
  }
}

// Update order list setiap 5s
setInterval(async () => {
  const selectedOrders = [...document.querySelectorAll('.row-checkbox:checked')]
    .map(cb => parseInt(cb.dataset.id));
  await syncWithDatabase(selectedOrders);

  const hasPreparingOrReady = orders.some(o =>
    o.ProductionStatus === "Preparing" || o.ProductionStatus === "Ready"
  );
  if (hasPreparingOrReady) {
    await syncNotifications();
  }
}, 5000);

// Paparkan orders ke table
function displayOrders(selectedOrders = []) {
  const bulkBody = document.querySelector('#bulkTable tbody');
  const bagBody = document.querySelector('#bagTable tbody');
  const bulkFoot = document.querySelector('#bulkTable tfoot');
  const bagFoot = document.querySelector('#bagTable tfoot');

  bulkBody.innerHTML = '';
  bagBody.innerHTML = '';
  if (bulkFoot) bulkFoot.innerHTML = '';
  if (bagFoot) bagFoot.innerHTML = '';

  let filteredOrders = filterOrdersByDate(orders);

// filter ikut feed
if (selectedFeed !== "all") {
  filteredOrders = filteredOrders.filter(o => {
    const isDelayed = (o.ProductionStatus || "").toLowerCase() === "delayed";
    if (isDelayed) return false; // ❌ buang Delayed dari feed filter
    return o.ProductName === selectedFeed;
  });
}

  const sortedOrders = sortDelayedFirst(filteredOrders);

  let bulkTotal = 0;
  let bagTotal = 0;

  sortedOrders.forEach(order => {
  const row = document.createElement('tr');

  // =======================
// 🔴 LOGIK DELAYED ORDER
// =======================
const isDelayed = (order.ProductionStatus || "").toLowerCase() === "delayed";

if (isDelayed) {
  // Warna goldberpura-pura
  row.classList.add("delayed-row");

  // Tooltip mesej
  const delayedMsg =
    `Production is "Ready" for order Number Plate: "${order.NumberPlate}", ` +
    `Feed Code: ${order.ProductName}, quantity: ${order.Quantity}, ` +
    `(${formatDateTimeMY(order.eta)}), ` +
    `What is the status of this order?`;

  row.title = delayedMsg;
}

 // --- ETA BLINK CLEAN VERSION (etaBlinkDone removed) ---
const formattedEta = formatDateTimeMY(order.eta);

if (isEtaBlinking(order.OrderID) && !order.ActualArrivalTime) {

  // Apply blink
  setTimeout(() => {
    const etaCell = row.children[4];
    if (!etaCell) return;

    etaCell.classList.add("blink-orange");

    // Auto-stop blink after 5 min
    if (!etaCell.dataset.blinkTimer) {
      const timer = setTimeout(() => {
        etaCell.classList.remove("blink-orange");
        etaCell.classList.add("orange-static");
        delete etaCell.dataset.blinkTimer;
      }, 300000);

      etaCell.dataset.blinkTimer = timer;
    }
  }, 0);

} else if (order.ActualArrivalTime) {

  // Arrival → stop blinking
  removeEtaBlink(order.OrderID);

  setTimeout(() => {
    const etaCell = row.children[4];
    if (etaCell) {
      etaCell.classList.remove("blink-orange", "orange-static");
      if (etaCell.dataset.blinkTimer) {
        clearTimeout(etaCell.dataset.blinkTimer);
        delete etaCell.dataset.blinkTimer;
      }
    }
  }, 0);
}

 else if (order.ActualArrivalTime) {
  // Bila dah ada actual arrival → hentikan blink & static oren
  removeEtaBlink(order.OrderID);
  setTimeout(() => {
    const etaCell = row.children[4];
    if (etaCell) {
      etaCell.classList.remove("blink-orange", "orange-static");
      if (etaCell.dataset.blinkTimer) {
        clearTimeout(etaCell.dataset.blinkTimer);
        delete etaCell.dataset.blinkTimer;
      }
    }
  }, 0);
}
  const isChecked = selectedOrders.includes(order.OrderID);
  const showNewBadge = activeNewOrders.has(order.OrderID);

  // Ambil redFlags dari localStorage
let redFlags = JSON.parse(localStorage.getItem("redFlags")) || [];

// Check sama ada order ni ada red flag
let hasRedFlag = redFlags.some(flag => flag.orderId === order.OrderID);

row.innerHTML = `
  <td><input type="checkbox" class="row-checkbox" data-id="${order.OrderID}" ${isChecked ? 'checked' : ''}></td>
  <td class="plate-cell">${showNewBadge ? '<span class="new-badge">NEW!</span> ' : ''}${order.NumberPlate}</td>
  <td>${order.ProductName}</td>
  <td>${order.Quantity}</td>
  <td>${formattedEta}</td>
  <td>
    <button class="action-btn edit">Edit</button>
    ${hasRedFlag ? `<span class="red-flag" 
    data-id="${order.OrderID}" 
    data-plate="${order.NumberPlate}" 
    data-eta="${formattedEta}" 
    data-type="${order.type}">🚩</span>` : ''}
  </td>
`;

// 🔒 Disable checkbox bila Delayed
if (isDelayed) {
  const checkbox = row.querySelector(".row-checkbox");
  if (checkbox) {
    checkbox.checked = false;
    checkbox.classList.add("delayed-checkbox");
    checkbox.disabled = true;
  }
}

// 🔒 Disable Edit button bila Delayed
if (isDelayed) {
  const editBtn = row.querySelector(".edit");
  if (editBtn) {
    editBtn.disabled = true;
    editBtn.classList.add("delayed-edit");
  }
}

// Dalam displayOrders → selepas row.innerHTML siap
if (hasRedFlag) {
  const redFlagEl = row.querySelector(".red-flag");
  if (redFlagEl) {
    redFlagEl.style.cursor = "pointer"; // tukar cursor supaya user tahu boleh klik

    redFlagEl.onclick = () => {
      const formattedEta = formatDateTimeMY(order.eta);
      const message = `Sales try check the Number Plate: '${order.NumberPlate}', ETA: '${formattedEta}', Type: '${order.type.toUpperCase()}' Maybe Number Plate wrong write`;

      // Paparkan alert
      alert(message);

      // Buang redFlag dari localStorage bila user tekan OK
      let redFlags = JSON.parse(localStorage.getItem("redFlags")) || [];
      redFlags = redFlags.filter(f => f.orderId !== order.OrderID);
      localStorage.setItem("redFlags", JSON.stringify(redFlags));

      // Refresh balik table supaya 🚩 hilang
      displayOrders(selectedOrders);
    };
  }
}

    const plateCell = row.querySelector(".plate-cell");

// Reset semua class warna
plateCell.classList.remove(
  "blink-green",
  "blink-red",
  "blink-orange-plate"
);

  const now = new Date();
  const eta = new Date(order.eta);
  const hasArrival = !!order.ActualArrivalTime;
  const arrivalTime = hasArrival ? new Date(order.ActualArrivalTime) : null;

  // 🟡 3️⃣ ETA lepas + Arrival ada → KUNING BLINK
  if (order.ProductionStatus !== "Cancel") {

  // 🔴 ETA lepas + belum arrival
  if (now > eta && !hasArrival) {
    plateCell.classList.add("blink-red");
  }

  // 🟡 Arrival dibuat SELEPAS ETA
  else if (hasArrival && arrivalTime > eta) {
    plateCell.classList.add("blink-orange-plate");
  }

  // 🟢 Arrival dibuat SEBELUM ETA (kekal hijau)
  else if (hasArrival && arrivalTime <= eta) {
    plateCell.classList.add("blink-green");
  }
}

// Tambah butang QR sebelum Edit button
const actionCell = row.querySelector("td:last-child");
const qrBtn = document.createElement("button");
qrBtn.textContent = "QR";
qrBtn.className = "action-btn qr";
qrBtn.style.backgroundColor = "black";  // 🖤 warna butang QR hitam
qrBtn.style.color = "white";            // teks putih supaya jelas
actionCell.prepend(qrBtn);

    // 🧊 Jika order Cancel → disable QR & Edit (kabur & underline)
    if (order.ProductionStatus === "Cancel") {
      // disable semua elemen berkaitan
      qrBtn.disabled = true;
      qrBtn.style.opacity = "0.5";
      qrBtn.style.textDecoration = "underline";
      qrBtn.style.cursor = "not-allowed";

      const editBtn = row.querySelector(".edit");
      if (editBtn) {
        editBtn.disabled = true;
        editBtn.style.opacity = "0.5";
        editBtn.style.textDecoration = "underline";
        editBtn.style.cursor = "not-allowed";
      }

      // Kaburkan teks di cell utama
      row.querySelectorAll("td").forEach(td => {
        td.style.opacity = "0.6";
        td.style.textDecoration = "underline";
      });
    }

// Event QR button
qrBtn.onclick = () => {
  const qrLink = `http://localhost:8080/scan_qr/${order.OrderID}`;

  const qrData = {
    NumberPlate: order.NumberPlate,
    FeedCode: order.ProductName,
    Quantity: order.Quantity,
    OrderID: order.OrderID,
    ScanURL: qrLink
  };

  const popup = window.open("", "", "width=420,height=650");
  popup.document.write(`
    <html>
      <head>
        <title>QR Order ${qrData.OrderID}</title>
        <script src="https://cdn.jsdelivr.net/npm/qrcodejs/qrcode.min.js"></script>
        <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
        <style>
          body {
            font-family: Arial, sans-serif;
            text-align: center;
            padding: 20px;
          }
          #qrcode {
            margin: 0 auto;
            display: flex;
            justify-content: center;
            align-items: center;
          }
          #hiddenQr {
            display: none;
          }
          h2 {
            font-size: 20px;
            font-weight: bold;
          }
          table {
            margin: 15px auto;
            border-collapse: collapse;
            font-size: 14px;
          }
          td {
            padding: 6px 10px;
            border: 1px solid #ccc;
          }
          td:first-child {
            font-weight: bold;
          }
          button {
            margin-top: 15px;
            padding: 8px 16px;
            font-size: 14px;
            background: #007bff;
            color: white;
            border: none;
            border-radius: 6px;
            cursor: pointer;
          }
          button:hover {
            background: #0056b3;
          }
          a {
            display: inline-block;
            margin-top: 10px;
            color: blue;
            text-decoration: underline;
          }
          .share-container {
            margin-top: 15px;
          }
          .share-btn {
            display: inline-block;
            margin: 0 6px;
            padding: 8px 10px;
            border-radius: 6px;
            background: #222;
            color: white;
            cursor: pointer;
            text-decoration: none;
            font-size: 13px;
          }
          .share-btn:hover {
            opacity: 0.8;
          }
          .wa { background: #25D366; }
          .tg { background: #0088cc; }
          .mail { background: #D44638; }
        </style>
      </head>
      <body>
        <h2>Order QR Code</h2>
        <div id="qrcode"></div>
        <div id="hiddenQr"></div>
        <table>
          <tr><td>Number Plate</td><td>${qrData.NumberPlate}</td></tr>
          <tr><td>Feed Code</td><td>${qrData.FeedCode}</td></tr>
          <tr><td>Quantity</td><td>${qrData.Quantity}</td></tr>
        </table>

        <a href="${qrLink}" target="_blank">🔗 Scan Link</a><br>

        <!-- 🟢 SHARE SECTION -->
        <div class="share-container">
          <span style="font-weight:bold;">📤 Share:</span><br>
          <a class="share-btn wa" id="shareWhatsApp">WhatsApp</a>
          <a class="share-btn tg" id="shareTelegram">Telegram</a>
          <a class="share-btn mail" id="shareEmail">Email</a>
        </div>

        <button id="downloadPdf">Download PDF</button>

        <script>
          // ✅ Generate visible QR
          const qrcode = new QRCode(document.getElementById("qrcode"), {
            text: "${qrLink}",
            width: 200,
            height: 200
          });

          // 📤 SHARE BUTTONS FUNCTIONALITY
          const message = 
            "Order ID: ${qrData.OrderID}%0A" +
            "Number Plate: ${qrData.NumberPlate}%0A" +
            "Feed Code: ${qrData.FeedCode}%0A" +
            "Quantity: ${qrData.Quantity}%0A" +
            "Scan Link: ${qrLink}";

          document.getElementById("shareWhatsApp").href =
            "https://wa.me/?text=" + message;
          document.getElementById("shareTelegram").href =
            "https://t.me/share/url?url=${qrLink}&text=" + message;
          document.getElementById("shareEmail").href =
            "mailto:?subject=Order ${qrData.OrderID}&body=" + message;

          // 📄 Generate PDF
          document.getElementById("downloadPdf").addEventListener("click", () => {
            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF();
            const canvas = document.querySelector("canvas");
            const imgData = canvas.toDataURL("image/png");

            pdf.setFontSize(18);
            pdf.text("Order QR Code", 105, 20, { align: "center" });
            pdf.addImage(imgData, "PNG", 55, 30, 100, 100);

            pdf.setFontSize(12);
            let y = 145;
            pdf.text("Number Plate:", 50, y);
            pdf.text("${qrData.NumberPlate}", 110, y);
            y += 10;
            pdf.text("Feed Code:", 50, y);
            pdf.text("${qrData.FeedCode}", 110, y);
            y += 10;
            pdf.text("Quantity:", 50, y);
            pdf.text("${qrData.Quantity}", 110, y);

            pdf.save("Order_${qrData.OrderID}_${qrData.NumberPlate}_${qrData.FeedCode}_${qrData.Quantity}.pdf");
          });
        </script>
      </body>
    </html>
  `);

  popup.document.close();

  // ✅ Hasilkan QR kedua tersembunyi (untuk PDF jika perlu)
  popup.onload = async () => {
    new popup.QRCode(popup.document.getElementById("hiddenQr"), {
      text: qrLink,
      width: 200,
      height: 200
    });

    // 📄 PDF button kedua (masih aktif)
    popup.document.getElementById("downloadPdf").onclick = async () => {
      const { jsPDF } = await import("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
      const pdf = new jsPDF();

      // Guna QR yang tersembunyi
      const canvas = popup.document.querySelector("#hiddenQr canvas") || popup.document.querySelector("canvas");
      const imgData = canvas.toDataURL("image/png");

      pdf.setFontSize(18);
      pdf.text("Order QR Code", 70, 20, { align: "center" });
      pdf.addImage(imgData, "PNG", 55, 30, 100, 100);

      pdf.setFontSize(12);
      let y = 145;
      pdf.text("Number Plate:", 50, y);
      pdf.text(String(qrData.NumberPlate), 110, y);
      y += 10;
      pdf.text("Feed Code:", 50, y);
      pdf.text(String(qrData.FeedCode), 110, y);
      y += 10;
      pdf.text("Quantity:", 50, y);
      pdf.text(String(qrData.Quantity), 110, y);

      pdf.save(`Order_${qrData.OrderID}.pdf`);
    };
  };
};

  row.querySelector('.edit').onclick = () => openEditModal(row, order);
  row.querySelector('.row-checkbox').onchange = updateRemoveButton;

  // Append ikut type
  if (order.type === 'bulk') {
  bulkBody.appendChild(row);

  const isDelayed = (order.ProductionStatus || "").toLowerCase() === "delayed";

  // ❌ Delayed tidak masuk total
  if (order.ProductionStatus !== "Cancel" && !isDelayed) {
    bulkTotal += parseInt(order.Quantity) || 0;
  }
}
 else {
    bagBody.appendChild(row);
    if (order.ProductionStatus !== "Cancel") {
      bagTotal += parseInt(order.Quantity) || 0;
    }
  }
});

// ===== Footer Row untuk Bulk =====
if (bulkBody.rows.length > 0) {
  let bulkFooter = document.createElement('tr');
bulkFooter.innerHTML = `
  <td></td> <!-- kosong untuk checkbox -->
  <td colspan="2" style="text-align:right; font-weight:bold;">TOTAL:</td>
  <td style="font-weight:bold;">${bulkTotal}</td>
  <td colspan="2"></td>
`;
  
  if (bulkFoot) {
    bulkFoot.innerHTML = "";
    bulkFoot.appendChild(bulkFooter);
  }
}

// ===== Footer Row untuk Bag =====
if (bagBody.rows.length > 0) {
  let bagFooter = document.createElement('tr');
bagFooter.innerHTML = `
  <td></td> <!-- kosong untuk checkbox -->
  <td colspan="2" style="text-align:right; font-weight:bold;">TOTAL:</td>
  <td style="font-weight:bold;">${bagTotal}</td>
  <td colspan="2"></td>
`;

  if (bagFoot) {
    bagFoot.innerHTML = "";
    bagFoot.appendChild(bagFooter);
  }
}

  updateRemoveButton();
}

/***************************************************
 *  Cancel Orders
 ***************************************************/
async function cancelInDatabase(orderId) {
  const res = await fetch(`http://localhost:8080/cancel_order/${orderId}`, { method: 'PUT' });
  return res.ok;
}

async function cancelSelectedOrders() {
  const selected = [...document.querySelectorAll('.row-checkbox:checked')];
  const orderIds = selected.map(cb => cb.dataset.id);

  for (const id of orderIds) {
    await cancelInDatabase(id);
  }

  bulkSelectAll.checked = false;
  bagSelectAll.checked = false;

  await syncWithDatabase();
  await syncNotifications();
}

/***************************************************
 *  Modal Logic (Add/Edit)
 ***************************************************/
async function loadSuggestions() {
  try {
    // === Load Number Plates ===
    const platesRes = await fetch("http://localhost:8080/suggestions/numberplates");
    const plates = await platesRes.json();
    const plateList = document.getElementById("numberPlateList");
    plateList.innerHTML = "";
    plates.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p;
      plateList.appendChild(opt);
    });

    // === Load Product Names ===
    const productsRes = await fetch("http://localhost:8080/suggestions/productnames");
    const products = await productsRes.json();
    const productList = document.getElementById("productNameList");
    productList.innerHTML = "";
    products.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p;
      productList.appendChild(opt);
    });

  } catch (err) {
    console.error("Error loading suggestions:", err);
  }
}

// Panggil bila page load
window.addEventListener("DOMContentLoaded", loadSuggestions);

function openModal(type) {
  modal.style.display = 'block';
  loadSuggestions(); // refresh suggestion setiap kali modal buka

  if (isEditing) {
    modalTitle.textContent = 'Edit Order';
  } else {
    modalTitle.textContent = type === 'bulk' 
      ? 'Add New Order Bulk' 
      : 'Add New Order Bag';
  }

  addOrderForm.reset();
  document.getElementById('orderType').value = type;

  // 🕒 Set default ETA = sekarang tapi minit = 00
  const now = new Date();
  now.setMinutes(0, 0, 0); // reset minit, saat, ms → 00
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000); 
  document.getElementById('eta').value = local.toISOString().slice(0, 16);
}

function closeModal() {
  modal.style.display = 'none';
}

function openEditModal(row, order) {
  modal.style.display = 'block';
  modalTitle.textContent = 'Edit Order';
  isEditing = true;
  editingOrderId = order.OrderID;

  document.getElementById('numberPlate').value = order.NumberPlate;
  document.getElementById('productionName').value = order.ProductName;
  document.getElementById('quantity').value = order.Quantity;

  const localEta = new Date(order.eta);
  localEta.setMinutes(localEta.getMinutes() - localEta.getTimezoneOffset());
  document.getElementById('eta').value = localEta.toISOString().slice(0, 16);

  document.getElementById('orderType').value = order.type;
}

addOrderForm.onsubmit = async function (e) {
  e.preventDefault();

  const orderData = {
    numberPlate: document.getElementById('numberPlate').value,
    productName: document.getElementById('productionName').value,
    quantity: document.getElementById('quantity').value,
    eta: document.getElementById('eta').value,
    type: document.getElementById('orderType').value
  };

  if (isEditing) {
    // === Edit Order ===
    const existingOrder = orders.find(o => o.OrderID === editingOrderId);
    if (!existingOrder) {
      alert("Error: Order not found!");
      return;
    }

    // 🚨 Simpan ETA lama untuk semak nanti
    const oldEta = existingOrder.ETA;
    const newEta = orderData.eta;

    // Gabungkan data lama & baru (jangan kosongkan column lain)
    const updatedData = {
      orderId: editingOrderId,
      numberPlate: orderData.numberPlate || existingOrder.NumberPlate,
      productName: orderData.productName || existingOrder.ProductName,
      quantity: orderData.quantity || existingOrder.Quantity,
      type: orderData.type || existingOrder.Type,
      eta: newEta || existingOrder.ETA,
      productionStatus: existingOrder.ProductionStatus || "",
      loadingArea: existingOrder.LoadingArea || "",
      bin: existingOrder.Bin || "",
      packingStatus: existingOrder.PackingStatus || ""
    };

    const response = await fetch('http://localhost:8080/update_order_status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedData)
    });

    if (!response.ok) {
      alert("Failed to update order.");
      return;
    }

    closeModal();
    await syncWithDatabase();
    await syncNotifications();

    // =======================================================
    // 🟠 KHAS UNTUK ETA BLINK
    // =======================================================
    const oldEtaTime = new Date(oldEta).getTime();
    const newEtaTime = new Date(newEta).getTime();

    // Hanya aktif blink oren jika ETA benar-benar berubah
    if (Math.abs(newEtaTime - oldEtaTime) > 1000) { // beza lebih 1s
      addEtaBlink(editingOrderId);
      console.log(`ETA berubah untuk Order ${editingOrderId}, aktifkan blink oren`);
    } else {
      console.log(`ETA tidak berubah untuk Order ${editingOrderId}, tiada blink oren`);
    }

    // Jika order yang sama sudah ada ActualArrivalTime → terus padam blink oren
    const updatedOrder = orders.find(o => o.OrderID === editingOrderId);
    if (updatedOrder && updatedOrder.ActualArrivalTime) {
      removeEtaBlink(editingOrderId);
      console.log(`Order ${editingOrderId} ada ActualArrivalTime, hentikan blink oren`);
    }

    // =======================================================
    // 🔔 Tambah notifikasi Edit
    // =======================================================
    const formattedEta = formatDateTimeMY(updatedData.eta);
    manualNotifs.unshift({
      id: "edit-" + editingOrderId,
      type: "EDIT",
      message: `Edit Order (${updatedData.type.toUpperCase()}, ${updatedData.numberPlate}, Order ${editingOrderId})`,
      orderId: editingOrderId,
      createdAt: new Date().toISOString() // ✅ INI PENTING
    });

    // Reset flag
    isEditing = false;
    editingOrderId = null;

  } else {
    // === Add Order Baru ===
    const response = await fetch('http://localhost:8080/save_order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData)
    });

    const result = await response.json();

    if (response.ok) {
      closeModal();

      const etaDate = new Date(orderData.eta).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
      selectedDate = etaDate;
      selectDayInput.value = etaDate;

      await syncWithDatabase();
      await syncNotifications();

      // 🟢 Tambah notifikasi Add
      const newOrder = orders.find(o => o.OrderID == result.orderId);
      if (newOrder) {
        const formattedEta = formatDateTimeMY(orderData.eta);
        manualNotifs.unshift({
          id: "add-" + result.orderId,
          type: "ADD",
          message: `New Order (${newOrder.type.toUpperCase()}, ${orderData.numberPlate}, Order ${result.orderId})`,
          orderId: result.orderId,
          createdAt: new Date().toISOString() // ✅ INI PENTING
        });
      }
    } else {
      alert("Error: " + result.error);
    }
  }
};

/***************************************************
 *  Delete Orders
 ***************************************************/
async function deleteFromDatabase(orderId) {
  const res = await fetch(`http://localhost:8080/delete_order/${orderId}`, { method: 'DELETE' });
  return res.ok;
}

async function removeSelectedOrders() {
  const selected = [...document.querySelectorAll('.row-checkbox:checked')];
  const orderIds = selected.map(cb => cb.dataset.id);

  for (const id of orderIds) {
    await deleteFromDatabase(id);
  }

  bulkSelectAll.checked = false;
  bagSelectAll.checked = false;

  await syncWithDatabase();
  await syncNotifications();
}

/***************************************************
 *  Checkbox / Select All
 ***************************************************/
function updateRemoveButton() {
  const checkboxes = document.querySelectorAll('.row-checkbox');
  const anyChecked = [...checkboxes].some(cb => cb.checked);
  removeOrderBtn.disabled = !anyChecked;
  cancelOrderBtn.disabled = !anyChecked;
  removeOrderBtn.style.display = "none"; // hide button tapi fungsi masih ada
}

function handleSelectAll(selectAllCheckbox, tableId) {
  const checkboxes = document.querySelectorAll(`#${tableId} .row-checkbox`);
  checkboxes.forEach(cb => cb.checked = selectAllCheckbox.checked);
  updateRemoveButton();
}

/***************************************************
 *  Date Picker Events
 ***************************************************/
selectDayInput.addEventListener('change', () => {
  selectedDate = selectDayInput.value;
  syncWithDatabase();
});

resetDayBtn.addEventListener('click', () => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  selectedDate = today;
  selectDayInput.value = today;
  syncWithDatabase();
});

async function syncNotifications() {
  const response = await fetch("http://localhost:8080/notifications");
  const allNotifs = await response.json();

  // ✅ Normalize server notifications
  notifications = allNotifs
    .filter(n => n.Message.includes("New Order"))
    .map(n => ({
      orderId: n.OrderID,
      message: n.Message,
      createdAt: n.CreatedAt, // 🔥 standardkan
      source: "server"
    }));

  // ❌ Buang manual notif bila Preparing / Ready
  manualNotifs = manualNotifs.filter(m => {
    const order = orders.find(o => o.OrderID == m.orderId);
    if (!order) return true;

    if (
      (m.type === "ADD" || m.type === "EDIT") &&
      (order.ProductionStatus === "Preparing" || order.ProductionStatus === "Ready")
    ) {
      return false;
    }
    return true;
  });

  // Reset NEW badge
  activeNewOrders.clear();
  const now = Date.now();

  notifications.forEach(n => {
    const created = new Date(n.createdAt).getTime();
    if (!isNaN(created) && now - created < 30000) {
      activeNewOrders.add(n.orderId);
    }
  });

  updateNotifBadge();
}

function getUniqueDisplayNotifs() {
  const serverMapped = notifications.map(n => {
    const order = orders.find(o => o.OrderID == n.orderId);
    const type = order ? order.type.toUpperCase() : "UNKNOWN";
    const plate = order ? order.NumberPlate : "N/A";

    return {
      orderId: n.orderId,
      message: `${n.message} (${type}, ${plate}, Order ${n.orderId})`,
      createdAt: n.createdAt,
      priority: 1
    };
  });

  const manualMapped = manualNotifs.map(m => ({
    orderId: m.orderId,
    message: m.message,
    createdAt: m.createdAt, // 🔥 WAJIB ADA
    priority: m.type === "EDIT" ? 0 : 2
  }));

  const all = [...manualMapped, ...serverMapped];

  // Deduplicate ikut orderId (EDIT > ADD > SERVER)
  const map = new Map();
  all.forEach(n => {
    if (!map.has(n.orderId) || n.priority < map.get(n.orderId).priority) {
      map.set(n.orderId, n);
    }
  });

  return [...map.values()];
}

function updateNotifBadge() {
  const uniqueNotifs = getUniqueDisplayNotifs();
  const totalNotif = uniqueNotifs.length;

  if (totalNotif === 0) {
    notifCount.style.display = "none";
  } else {
    notifCount.style.display = "inline-block";
    notifCount.textContent = totalNotif;
  }
}

// ✅ Toggle dropdown notifikasi
notifBtn.onclick = (e) => {
  e.stopPropagation();
  notifDropdown.classList.toggle("hidden");
  notifList.innerHTML = "";

  const uniqueNotifs = getUniqueDisplayNotifs();

  if (uniqueNotifs.length === 0) {
    notifList.innerHTML = "<li>No notifications</li>";
    return;
  }

  uniqueNotifs.forEach(n => {
    const time = formatDateTimeMY(n.createdAt);
    const li = document.createElement("li");
    li.innerHTML = `[${time}] <strong>${n.message}</strong>`;
    notifList.appendChild(li);
  });
};

// ✅ Klik luar → hide balik
document.addEventListener("click", (e) => {
  if (!notifBtn.contains(e.target) && !notifDropdown.contains(e.target)) {
    notifDropdown.classList.add("hidden");
  }
});

/***************************************************
 *  Extra logic: Clear/Replace "New Order" when Edit/Add
 ***************************************************/
async function handleEditOrAdd(orderId, orderData, isEdit = false) {
  if (isEdit) {
    // === Edit Order ===
    await fetch('http://localhost:8080/update_order_status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        numberPlate: orderData.numberPlate,
        productName: orderData.productName,
        quantity: orderData.quantity,
        type: orderData.type,
        eta: orderData.eta,
        productionStatus: "",
        loadingArea: "",
        bin: "",
        packingStatus: ""
      })
    });

    closeModal();
    await syncWithDatabase();
    await syncNotifications();

    const editNotif = {
      id: "edit-" + orderId,
      type: "EDIT",
      message: `Edit Order (${orderData.type.toUpperCase()}, ${orderData.numberPlate}, Order ${orderId})`,
      eta: formatDateTimeMY(orderData.eta),
      orderId: orderId
    };

    // 🚀 Replace notifikasi: buang New Order, simpan Edit
    manualNotifs = manualNotifs.filter(m => m.orderId != orderId);
    manualNotifs.unshift(editNotif);
    notifications = notifications.filter(n => n.OrderID != orderId);
    activeNewOrders.delete(orderId);

    updateNotifBadge();
  } else {
    // === Add Order Baru ===
    const response = await fetch('http://localhost:8080/save_order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData)
    });
    const result = await response.json();

    if (response.ok) {
      closeModal();

      const etaDate = new Date(orderData.eta).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
      selectedDate = etaDate;
      selectDayInput.value = etaDate;

      await syncWithDatabase();
      await syncNotifications();

      const addNotif = {
        id: "add-" + result.orderId,
        type: "ADD",
        message: `New Order (${orderData.type.toUpperCase()}, ${orderData.numberPlate}, Order ${result.orderId})`,
        eta: formatDateTimeMY(orderData.eta),
        orderId: result.orderId
      };

      // 🚀 Replace kalau ada New Order duplicate dari server
      manualNotifs = manualNotifs.filter(m => m.orderId != result.orderId);
      manualNotifs.unshift(addNotif);
      notifications = notifications.filter(n => n.OrderID != result.orderId);
      activeNewOrders.delete(result.orderId);

      updateNotifBadge();
    } else {
      alert("Error: " + result.error);
    }
  }
}

/***************************************************
 *  OCR INSERT MODAL
 ***************************************************/
const ocrModal = document.getElementById("ocrModal");
const ocrImageInput = document.getElementById("ocrImageInput");
const ocrPreview = document.getElementById("ocrPreview");
const ocrSubmitBtn = document.getElementById("ocrSubmitBtn");
const ocrCancelBtn = document.getElementById("ocrCancelBtn");
const ocrEditBtn = document.getElementById("ocrEditBtn");
const ocrTable = document.getElementById("ocrTable");
const ocrTableBody = ocrTable.querySelector("tbody");

/* ===============================
   OPEN MODAL (INSERT)
================================ */
document.getElementById("addBulkOCR").addEventListener("click", () => {
  resetOCRState();                 // WAJIB reset
  ocrModal.style.display = "block";
});

/* ===============================
   IMAGE PREVIEW
================================ */
ocrImageInput.addEventListener("change", () => {
  const file = ocrImageInput.files[0];
  if (file) {
    ocrPreview.src = URL.createObjectURL(file);
    ocrPreview.style.display = "block";
  }
});

/* ===============================
   CANCEL BUTTON
================================ */
ocrCancelBtn.addEventListener("click", () => {
  resetOCRState();
  ocrModal.style.display = "none";
});

/* ===============================
   EDIT BUTTON (OCR → TABLE)
================================ */
ocrEditBtn.addEventListener("click", async () => {
  const file = ocrImageInput.files[0];
  if (!file) {
    alert("Please select an image");
    return;
  }

  const formData = new FormData();
  formData.append("image", file);

  const res = await fetch("http://localhost:8080/ocr_preview_bulk", {
    method: "POST",
    body: formData
  });

  const result = await res.json();

  if (!result.success) {
    alert(result.message);
    return;
  }

  // Show editable table
  ocrTable.style.display = "table";
  ocrTableBody.innerHTML = "";

  result.orders.forEach(row => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td contenteditable="true">${row.NumberPlate}</td>
      <td contenteditable="true">${row.ProductName}</td>
      <td contenteditable="true">${row.Quantity}</td>
      <td contenteditable="true">${row.ETA}</td>
    `;
    ocrTableBody.appendChild(tr);
  });

  // ✅ HANYA DI SINI submit dihidupkan
  ocrSubmitBtn.disabled = false;
});

/* ===============================
   SUBMIT BUTTON (MANUAL INSERT)
================================ */
ocrSubmitBtn.addEventListener("click", async () => {
  if (ocrSubmitBtn.disabled) return;

  const rows = [...ocrTableBody.querySelectorAll("tr")];

  if (rows.length === 0) {
    alert("No data to submit");
    return;
  }

  const data = rows.map(r => {
    const cells = r.querySelectorAll("td");
    return {
      NumberPlate: cells[0].innerText.trim(),
      ProductName: cells[1].innerText.trim(),
      Quantity: parseInt(cells[2].innerText),
      ETA: cells[3].innerText.trim()
    };
  });

  const res = await fetch("http://localhost:8080/ocr_insert_bulk_manual", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orders: data })
  });

  const result = await res.json();

  if (result.success) {
  alert("OCR Insert Success!");

  resetOCRState();
  ocrModal.style.display = "none";

  // 🔥 WAJIB
  await syncWithDatabase();
  await syncNotifications();   // <-- INI YANG HILANG

}
});

/* ===============================
   RESET FUNCTION (MASTER RESET)
================================ */
function resetOCRState() {
  ocrImageInput.value = "";
  ocrPreview.src = "";
  ocrPreview.style.display = "none";

  ocrTableBody.innerHTML = "";
  ocrTable.style.display = "none";

  // ❌ Submit memang mati selagi Edit belum ditekan
  ocrSubmitBtn.disabled = true;
}

/* ===============================
   PASTE IMAGE (CTRL + V)
================================ */
document.addEventListener("paste", (event) => {
  if (ocrModal.style.display !== "block") return;

  const items = event.clipboardData?.items;
  if (!items) return;

  for (let item of items) {
    if (item.type.startsWith("image/")) {
      const blob = item.getAsFile();
      if (!blob) return;

      // Convert blob → File
      const file = new File([blob], "pasted-image.png", {
        type: blob.type
      });

      // Inject into input (important)
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      ocrImageInput.files = dataTransfer.files;

      // Preview
      ocrPreview.src = URL.createObjectURL(file);
      ocrPreview.style.display = "block";

      // Reset OCR result (safety)
      ocrTableBody.innerHTML = "";
      ocrTable.style.display = "none";
      ocrSubmitBtn.disabled = true;

      console.log("📋 Image pasted into OCR");
      break;
    }
  }
});


/***************************************************
 *  Init Events
 ***************************************************/
addBulkBtn.onclick = () => { isEditing = false; openModal('bulk'); };
addBagBtn.onclick = () => { isEditing = false; openModal('bag'); };
removeOrderBtn.onclick = removeSelectedOrders;
cancelOrderBtn.onclick = cancelSelectedOrders;
bulkSelectAll.onchange = () => handleSelectAll(bulkSelectAll, 'bulkTable');
bagSelectAll.onchange = () => handleSelectAll(bagSelectAll, 'bagTable');
removeOrderBtn.style.display = "none";

/***************************************************
 *  Export Options (Printer / Excel / Word)
 ***************************************************/
const printBtn = document.querySelector(".print-btn");
const printOptions = document.getElementById("printOptions");

printBtn.addEventListener("click", () => {
  printOptions.classList.toggle("hidden");
});

// Close menu bila klik luar
document.addEventListener("click", (e) => {
  if (!printBtn.contains(e.target) && !printOptions.contains(e.target)) {
    printOptions.classList.add("hidden");
  }
});

// Helper: Clone table tanpa checkbox, actions & NEW! badge
// Helper: Clone table tanpa checkbox, actions, NEW! badge & cancelled rows
function cloneCleanTable(tableId) {
  const clone = document.getElementById(tableId).cloneNode(true);

  // Buang checkbox & action column
  clone.querySelectorAll("tr").forEach(row => {
    // kalau row ada class "cancelled" → buang
    if (row.classList.contains("cancelled")) {
      row.remove();
      return;
    }
    if (row.cells.length > 0) {
      row.deleteCell(0); // checkbox
      row.deleteCell(row.cells.length - 1); // actions
    }
  });

  // Buang semua NEW! badge
  clone.querySelectorAll(".new-badge").forEach(el => el.remove());

  return clone;
}

/************ EXPORT TO PDF (Gabung Orders + Summary dalam 1 table) ************/
document.getElementById("printToPrinter").addEventListener("click", () => {
  showExportDialog((choice) => {
    exportToPDF(choice);
  });
});

function exportToPDF(choice) {
  let title = choice === "bulk" ? "Bulk Orders" : "Bag Orders";

  // ===== Ambil orders ikut pilihan =====
const filteredOrders = filterOrdersByDate(orders).filter(o => {
  const isDelayed = (o.ProductionStatus || "").toLowerCase() === "delayed";
  return (
    o.type === choice &&
    o.ProductionStatus !== "Cancel" &&
    !isDelayed // ❌ buang Delayed dari summary
  );
});

  // ===== Build Summary Feed =====
  const feedSummary = {};
  let grandTotal = 0;
  let totalQty = 0;
  filteredOrders.forEach(order => {
    const feed = order.ProductName;
    const qty = parseFloat(order.Quantity) || 0;
    feedSummary[feed] = (feedSummary[feed] || 0) + qty;
    grandTotal += qty;
    totalQty += qty;
  });
  const summaryRows = Object.keys(feedSummary).sort().map(feed => ({
    feed,
    qty: Math.round(feedSummary[feed])
  }));

  // ===== Build Combined Table Rows =====
  const maxRows = Math.max(filteredOrders.length, summaryRows.length);

  let tableHtml = `
    <table>
      <thead>
        <tr>
          <th>Number Plate</th>
          <th>Feed Code</th>
          <th>Quantity</th>
          <th>ETA</th>
          <th>Summary Feed</th>
          <th>Total Quantity</th>
        </tr>
      </thead>
      <tbody>
  `;

  for (let i = 0; i < maxRows; i++) {
    const order = filteredOrders[i];
    const summary = summaryRows[i];

    tableHtml += `<tr>
      <td>${order ? order.NumberPlate : ""}</td>
      <td>${order ? order.ProductName : ""}</td>
      <td>${order ? order.Quantity : ""}</td>
      <td>${order ? formatDateTimeMY(order.eta) : ""}</td>
      <td>${summary ? summary.feed : ""}</td>
      <td style="text-align:right;">${summary ? summary.qty : ""}</td>
    </tr>`;
  }

  // Row total
  tableHtml += `
    <tr>
      <td colspan="2" style="font-weight:bold; text-align:right;">TOTAL:</td>
      <td style="font-weight:bold;">${totalQty}</td>
      <td></td>
      <td style="font-weight:bold; text-align:right;">TOTAL:</td>
      <td style="font-weight:bold; text-align:right;">${grandTotal}</td>
    </tr>
  `;

  tableHtml += `</tbody></table>`;

  // ===== Print Window =====
  const newWin = window.open("", "", "width=1000,height=800");
  newWin.document.write(`
    <html>
      <head>
        <title>${title}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h1 { text-align: center; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th, td { border: 1px solid #333; padding: 6px; text-align: center; font-size: 12px; }
          th { background: #f2f2f2; }
        </style>
      </head>
      <body>
        <h1>${title}</h1>
        ${tableHtml}
      </body>
    </html>
  `);
  newWin.document.close();
  newWin.print();
}

/************ EXPORT TO EXCEL ************/
document.getElementById("exportExcel").addEventListener("click", () => {
  showExportDialog((choice) => {
    exportToExcel(choice);
  });
});

function exportToExcel(choice) {
  let sheetName = choice === "bulk" ? "Bulk Orders" : "Bag Orders";

  const filteredOrders = filterOrdersByDate(orders).filter(o => {
  const isDelayed = (o.ProductionStatus || "").toLowerCase() === "delayed";
  return (
    o.type === choice &&
    o.ProductionStatus !== "Cancel" &&
    !isDelayed
  );
});

  const feedSummary = {};
  let grandTotal = 0;
  let totalQty = 0;
  filteredOrders.forEach(order => {
    const feedCode = order.ProductName;
    const qty = parseFloat(order.Quantity) || 0;
    feedSummary[feedCode] = (feedSummary[feedCode] || 0) + qty;
    grandTotal += qty;
    totalQty += qty;
  });

  const summaryRows = Object.keys(feedSummary).sort().map(feed => [feed, Math.round(feedSummary[feed])]);

  let aoa = [["Number Plate","Feed Code","Quantity","ETA","Summary Feed","Total Quantity"]];
  const maxRows = Math.max(filteredOrders.length, summaryRows.length);

  for (let i = 0; i < maxRows; i++) {
    const order = filteredOrders[i];
    const summary = summaryRows[i];

    aoa.push([
      order ? order.NumberPlate : "",
      order ? order.ProductName : "",
      order ? order.Quantity : "",
      order ? formatDateTimeMY(order.eta) : "",
      summary ? summary[0] : "",
      summary ? summary[1] : ""
    ]);
  }

  // Tambah row TOTAL
  aoa.push([
    "", "TOTAL", totalQty, "", "TOTAL", grandTotal
  ]);

  let wb = XLSX.utils.book_new();
  let sheet = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, sheet, sheetName);
  XLSX.writeFile(wb, `${sheetName.replace(" ", "_")}_Report.xlsx`);
}

/***************************************************
 * Popup dialog untuk pilih Bulk/Bag
 ***************************************************/
function showExportDialog(callback) {
  // buat overlay
  let overlay = document.createElement("div");
  overlay.style.position = "fixed";
  overlay.style.top = "0";
  overlay.style.left = "0";
  overlay.style.width = "100%";
  overlay.style.height = "100%";
  overlay.style.backgroundColor = "rgba(0,0,0,0.4)";
  overlay.style.display = "flex";
  overlay.style.justifyContent = "center";
  overlay.style.alignItems = "center";
  overlay.style.zIndex = "9999";

  // buat box
  let box = document.createElement("div");
  box.style.background = "#fff";
  box.style.padding = "20px";
  box.style.borderRadius = "10px";
  box.style.width = "300px";
  box.style.textAlign = "center";

  box.innerHTML = `
    <h3>Select Export Option</h3>
    <label><input type="radio" name="exportChoice" value="bulk"> Bulk Orders</label><br>
    <label><input type="radio" name="exportChoice" value="bag"> Bag Orders</label><br><br>
    <button id="confirmExport">Confirm</button>
    <button id="cancelExport">Cancel</button>
  `;

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  box.querySelector("#cancelExport").onclick = () => {
    document.body.removeChild(overlay);
  };

  box.querySelector("#confirmExport").onclick = () => {
    const selected = box.querySelector("input[name=exportChoice]:checked");
    if (!selected) {
      alert("Please select Bulk or Bag!");
      return;
    }
    const choice = selected.value;
    document.body.removeChild(overlay);
    callback(choice);
  };
}

/***************************************************
 * Helper: clone + format table untuk export
 ***************************************************/
function prepareExportTable(tableId) {
  const clone = document.getElementById(tableId).cloneNode(true);

  // Buang row cancelled + column checkbox + actions + NEW! badge
  clone.querySelectorAll("tr").forEach(row => {
    if (row.classList.contains("cancelled")) {
      row.remove();
      return;
    }
    if (row.cells.length > 0) {
      row.deleteCell(0); // buang checkbox
      row.deleteCell(row.cells.length - 1); // buang actions
    }
  });
  clone.querySelectorAll(".new-badge").forEach(el => el.remove());

  // Format header ikut requirement
  const headerRow = clone.querySelector("thead tr");
  headerRow.innerHTML = `
    <th>Number Plate</th>
    <th>Feed Code</th>
    <th>Quantity</th>
    <th>ETA</th>
  `;

  // ===== Tambah Summary Feed Table di bawah =====
  // Ambil data summary ikut Feed Code
  const filteredOrders = filterOrdersByDate(orders).filter(o => {
  const isDelayed = (o.ProductionStatus || "").toLowerCase() === "delayed";
  return (
    o.type === choice &&
    o.ProductionStatus !== "Cancel" &&
    !isDelayed // ❌ BUANG DELAYED DARI SUMMARY
  );
});

  const feedSummary = {};
  let grandTotal = 0;
  filteredOrders.forEach(order => {
    const feedCode = order.ProductName;
    const qty = parseFloat(order.Quantity) || 0;
    feedSummary[feedCode] = (feedSummary[feedCode] || 0) + qty;
    grandTotal += qty;
  });

  // Buat table summary
  let summaryTable = document.createElement("table");
  summaryTable.style.marginTop = "20px";
  summaryTable.style.width = "100%";
  summaryTable.style.borderCollapse = "collapse";
  summaryTable.innerHTML = `
    <thead>
      <tr>
        <th>Summary Feed</th>
        <th>Total Quantity</th>
      </tr>
    </thead>
    <tbody>
      ${Object.keys(feedSummary).sort().map(feed =>
        `<tr>
          <td>${feed}</td>
          <td style="text-align:right;">${Math.round(feedSummary[feed])}</td>
        </tr>`
      ).join("")}
      <tr>
        <td style="font-weight:bold; text-align:right;">TOTAL:</td>
        <td style="font-weight:bold; text-align:right;">${Math.round(grandTotal)}</td>
      </tr>
    </tbody>
  `;

  // Simpan summaryTable dalam property tambahan supaya boleh export
  clone.summaryTable = summaryTable;

  return clone;
}

function updateFeedDropdown(allOrders) {
  const feedFilter = document.getElementById("feedFilter");

  let filtered = filterOrdersByDate(allOrders);
  const uniqueFeeds = [...new Set(filtered.map(o => o.ProductName))].sort();

  feedFilter.innerHTML = `<option value="all">All</option>`;
  uniqueFeeds.forEach(feed => {
    const opt = document.createElement("option");
    opt.value = feed;
    opt.textContent = feed;
    if (feed === selectedFeed) opt.selected = true;
    feedFilter.appendChild(opt);
  });

  // event listener
  feedFilter.onchange = () => {
    selectedFeed = feedFilter.value;
    displayOrders(); // cukup refresh UI, tak perlu call API lagi
  };
}

// 🔹 Button & Container
const summaryFeedBtn = document.getElementById('summaryFeedBtn');
const summaryFeedContainer = document.getElementById('summaryFeedContainer');
const summaryFeedTableBody = document.querySelector('#summaryFeedTable tbody');

// 🔹 Event listener untuk butang Summary Feed
summaryFeedBtn.addEventListener('click', () => {
    // Toggle paparan table
    if (summaryFeedContainer.style.display === 'none') {
        generateSummaryFeedTable();
        summaryFeedContainer.style.display = 'block';
    } else {
        summaryFeedContainer.style.display = 'none';
    }
});

// 🔹 Fungsi untuk hasilkan Summary Feed Table (tanpa duplicate, quantity dijumlahkan)
function generateSummaryFeedTable() {
    const choice = "bulk"; // ← tentukan jenis order yang nak summary
    // Ambil semua order Bulk untuk tarikh yang dipilih
    const filteredOrders = filterOrdersByDate(orders).filter(o => {
        const isDelayed = (o.ProductionStatus || "").toLowerCase() === "delayed";
        return (
            o.type === choice &&
            o.ProductionStatus !== "Cancel" &&
            !isDelayed // ❌ BUANG DELAYED DARI SUMMARY
        );
    });

    // Kumpul jumlah ikut FeedCode
    const feedSummary = {};
    let grandTotal = 0;

    filteredOrders.forEach(order => {
        const feedCode = order.ProductName;
        const quantity = parseFloat(order.Quantity) || 0;

        feedSummary[feedCode] = (feedSummary[feedCode] || 0) + quantity;
        grandTotal += quantity;
    });

    // Kosongkan isi lama
    summaryFeedTableBody.innerHTML = '';

    // Tambah rows FeedCode + Total
    Object.keys(feedSummary).sort().forEach(feedCode => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${feedCode}</td>
            <td style="text-align:center;">${Math.round(feedSummary[feedCode])}</td>
        `;
        summaryFeedTableBody.appendChild(row);
    });

    // Baris total keseluruhan
    const totalRow = document.createElement('tr');
    totalRow.innerHTML = `
        <td style="font-weight:bold; text-align:right;">TOTAL:</td>
        <td style="font-weight:bold; text-align:center;">${Math.round(grandTotal)}</td>
    `;
    summaryFeedTableBody.appendChild(totalRow);
}

syncWithDatabase();
syncNotifications();

/***************************************************
 *  Auto Detect Next Day (MYT)
 ***************************************************/
setInterval(() => {

  const currentMYDate = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });

  // Kalau hari dah berubah
  if (currentMYDate !== selectedDate) {

    selectedDate = currentMYDate;
    selectDayInput.value = currentMYDate;

    console.log("📅 New day detected. Auto refresh.");

    syncWithDatabase();
  }

}, 30000); // check setiap 30 saat

