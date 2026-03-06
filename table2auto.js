// ======================================================
// 📌 GLOBAL STATE
// ======================================================

let selectedDate = null;   // format: DD/MM/YYYY
let isEditingPallet = false;
let draggedRow = null;
let manualDateSelected = false;

// ======================================================
// 📅 DATE HELPERS
// ======================================================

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

// ======================================================
// 🎨 RENDER BULK TABLE
// ======================================================

async function displayOrders() {

  const bulkBody = document.querySelector("#bulkTable tbody");
  if (!bulkBody || !selectedDate) return;

  const [dd, mm, yyyy] = selectedDate.split("/");
  const sqlDate = `${yyyy}-${mm}-${dd}`;

  try {

    const res = await fetch(`http://localhost:8080/get_bulk_by_date?date=${sqlDate}`);
    const data = await res.json();

    bulkBody.innerHTML = "";

    const palletA = data.filter(r => r.PM === "A");
    const palletB = data.filter(r => r.PM === "B");
    const palletC = data.filter(r => r.PM === "C");

    const maxRows = Math.max(palletA.length, palletB.length, palletC.length);

    for (let i = 0; i < maxRows; i++) {

      const tr = document.createElement("tr");
      tr.setAttribute("draggable", true);

      function createRunCell(rowData) {

        if (!rowData) return `<td></td>`;

        const runValue = rowData.Run ?? 0;

        return `
          <td>
            <button onclick="changeRun(${rowData.RunningID}, -10)">-10</button>
            <button onclick="changeRun(${rowData.RunningID}, -1)">-1</button>

            <span id="run-${rowData.RunningID}" 
                  style="margin:0 8px;font-weight:bold;">
                  ${runValue}
            </span>

            <button onclick="changeRun(${rowData.RunningID}, 1)">+1</button>
            <button onclick="changeRun(${rowData.RunningID}, 10)">+10</button>
          </td>
        `;
      }

      tr.innerHTML = `
  ${createFeedCell(palletA[i])}
  ${createRunCell(palletA[i])}
  <td>${palletA[i]?.Total_Quantity?.toLocaleString() || ""}</td>

  ${createFeedCell(palletB[i])}
  ${createRunCell(palletB[i])}
  <td>${palletB[i]?.Total_Quantity?.toLocaleString() || ""}</td>

  ${createFeedCell(palletC[i])}
  ${createRunCell(palletC[i])}
  <td>${palletC[i]?.Total_Quantity?.toLocaleString() || ""}</td>
`;

      bulkBody.appendChild(tr);
    }

  } catch (err) {
    console.error("Bulk refresh error:", err);
  }
}

function createFeedCell(rowData) {

  if (!rowData) return `<td></td>`;

  const statusClass = rowData.Next_Run === "Run"
        ? "run-active"
        : "run-stop";

  return `
    <td class="${statusClass}">
      <button onclick="toggleNextRun(${rowData.RunningID}, '${rowData.PM}')">
        ▶
      </button>
      ${rowData.ProductName}
    </td>
  `;
}

// ======================================================
// 📊 Function Toggle Run Feed
// ======================================================

async function toggleNextRun(runningId, pm) {

  if (!selectedDate) return;

  const [dd, mm, yyyy] = selectedDate.split("/");
  const sqlDate = `${yyyy}-${mm}-${dd}`;

  await fetch("http://localhost:8080/update_next_run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      running_id: runningId,
      pm: pm,
      date: sqlDate
    })
  });

  await displayOrders();
}

// ======================================================
// 📊 SUMMARY TABLE (SENTIASA ADA)
// ======================================================

async function loadSummaryData() {

  const tbody = document.querySelector("#summaryFeedTable tbody");
  if (!tbody || !selectedDate) return;

  const [dd, mm, yyyy] = selectedDate.split("/");
  const sqlDate = `${yyyy}-${mm}-${dd}`;

  try {
    const res = await fetch(`http://localhost:8080/get_running_orders?date=${sqlDate}`);
    const data = await res.json();

    // 🔥 Simpan pilihan pallet sedia ada
    const existingSelections = {};
    document.querySelectorAll("#summaryFeedTable tbody tr").forEach(tr => {
      const select = tr.querySelector("select");
      const productCell = tr.children[0];
      if (select && productCell) {
        existingSelections[productCell.textContent] = select.value;
      }
    });

    tbody.innerHTML = "";

    let grandTotal = 0;

    data.forEach(row => {

      const tr = document.createElement("tr");

      const palletSelect = document.createElement("select");

      const emptyOpt = document.createElement("option");
      emptyOpt.value = "";
      emptyOpt.textContent = "-- Select --";
      palletSelect.appendChild(emptyOpt);

      ["A","B","C"].forEach(p => {
        const opt = document.createElement("option");
        opt.value = p;
        opt.textContent = p;

        // 🔥 Priority:
        // 1. Existing frontend selection
        // 2. DB value
        if (existingSelections[row.ProductName] === p) {
          opt.selected = true;
        } else if (!existingSelections[row.ProductName] && row.PM === p) {
          opt.selected = true;
        }

        palletSelect.appendChild(opt);
      });

      palletSelect.addEventListener("change", async function() {

        await fetch("http://localhost:8080/update_pallet", {
          method: "POST",
          headers: {"Content-Type":"application/json"},
          body: JSON.stringify({
            running_id: row.RunningID,
            pallet: this.value
          })
        });

        await displayOrders();
      });

      document.addEventListener("focusin", (e) => {
        if (e.target.tagName === "SELECT") {
          isEditingPallet = true;
        }
      });

      document.addEventListener("focusout", (e) => {
        if (e.target.tagName === "SELECT") {
          isEditingPallet = false;
        }
      });

      tr.innerHTML = `
        <td>${row.ProductName}</td>
        <td>${row.Total_Quantity.toLocaleString()}</td>
      `;

      const tdPallet = document.createElement("td");
      tdPallet.appendChild(palletSelect);
      tr.appendChild(tdPallet);

      tbody.appendChild(tr);

      grandTotal += row.Total_Quantity;
    });

    const trTotal = document.createElement("tr");
    trTotal.style.background = "#f0f0f0";
    trTotal.innerHTML = `
      <td style="font-weight:bold;text-align:right;">TOTAL:</td>
      <td style="font-weight:bold;">${grandTotal.toLocaleString()}</td>
      <td></td>
    `;

    tbody.appendChild(trTotal);

  } catch (err) {
    console.error("Summary refresh error:", err);
  }
}

// ======================================================
// 📊 Update Run
// ======================================================

async function changeRun(runningId, changeAmount) {

  const runSpan = document.getElementById(`run-${runningId}`);
  if (!runSpan) return;

  // 🔥 1️⃣ Check sama ada row ini sedang Run
  const feedCell = runSpan.closest("tr")
                          .querySelector(`button[onclick*="${runningId}"]`)
                          ?.closest("td");

  if (!feedCell || !feedCell.classList.contains("run-active")) {
    alert("Please click button ▶ first to running the order");
    return; // ❌ STOP SINI (tak update UI, tak call API)
  }

  // 🔥 2️⃣ Kalau memang Run, baru proceed
  let currentValue = parseInt(runSpan.textContent) || 0;
  let newValue = currentValue + changeAmount;

  if (newValue < 0) newValue = 0;

  // Update UI dulu
  runSpan.textContent = newValue;

  // Update database
  await fetch("http://localhost:8080/update_run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      running_id: runningId,
      run: newValue
    })
  });
}

// ======================================================
// 📊 Flow_Order
// ======================================================

async function saveNewFlowOrder() {

  if (!selectedDate) return;

  const [dd, mm, yyyy] = selectedDate.split("/");
  const sqlDate = `${yyyy}-${mm}-${dd}`;

  const rows = document.querySelectorAll("#bulkTable tbody tr");

  const palletGroups = {
    "A": [],
    "B": [],
    "C": []
  };

  rows.forEach(row => {

    const cells = row.querySelectorAll("td");

    // Pallet A RunningID
    if (cells[0] && cells[0].textContent.trim() !== "") {
      const runSpan = row.querySelector(`#run-${cells[0].dataset?.id}`);
    }

    const runSpans = row.querySelectorAll("span[id^='run-']");

    runSpans.forEach(span => {
      const runningId = parseInt(span.id.replace("run-",""));
      const pmCellIndex = span.closest("td").cellIndex;

      let pm = null;
      if (pmCellIndex <= 2) pm = "A";
      else if (pmCellIndex <= 5) pm = "B";
      else pm = "C";

      palletGroups[pm].push(runningId);
    });

  });

  for (let pm in palletGroups) {

    if (palletGroups[pm].length === 0) continue;

    await fetch("http://localhost:8080/update_flow_run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: sqlDate,
        pm: pm,
        order: palletGroups[pm]
      })
    });

  }
}

// ======================================================
// 📊 Drag & Drop Logic
// ======================================================

document.addEventListener("dragstart", function(e) {
  if (e.target.tagName === "TR") {
    draggedRow = e.target;
  }
});

document.addEventListener("dragover", function(e) {
  e.preventDefault();
});

document.addEventListener("drop", async function(e) {

  e.preventDefault();

  const targetRow = e.target.closest("tr");
  if (!targetRow || !draggedRow) return;

  const tbody = targetRow.parentNode;

  tbody.insertBefore(draggedRow, targetRow);

  await saveNewFlowOrder();

});

// ======================================================
// 📅 DATE PICKER
// ======================================================

const selectDayEl = document.getElementById("selectDay");
if (selectDayEl) {
  selectDayEl.addEventListener("change", function () {

  manualDateSelected = true;

  if (this.value) {
    const [yyyy, mm, dd] = this.value.split("-");
    selectedDate = `${dd}/${mm}/${yyyy}`;
  } else {
    selectedDate = null;
  }

  loadSummaryData();
  displayOrders();
});
}

// ======================================================
// 🔄 RESET KE HARI INI
// ======================================================

const resetDayBtn = document.getElementById("resetDay");
if (resetDayBtn) {
  resetDayBtn.addEventListener("click", function () {

    const today = new Date();

    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");

    const todayStr = `${yyyy}-${mm}-${dd}`;

    const selectDay = document.getElementById("selectDay");
    if (selectDay) selectDay.value = todayStr;

    selectedDate = formatDateMY(today);

    loadSummaryData();
    displayOrders();
  });
}

// ======================================================
// 🚀 INIT (AUTO LOAD)
// ======================================================

window.addEventListener("DOMContentLoaded", () => {

  const today = getTodayDateString();
  const selectDay = document.getElementById("selectDay");

  if (selectDay) selectDay.value = today;
  selectedDate = formatDateMY(today);

  loadSummaryData();
  displayOrders();
});


setInterval(async () => {

  // 🔥 JANGAN REFRESH kalau user tengah pilih pallet
  if (isEditingPallet) return;
  await loadSummaryData();
}, 5000);

setInterval(async () => {

  if (!selectedDate) return;

  // 🔥 CHECK JIKA HARI SUDAH BERTUKAR
  const today = getTodayDateString(); // yyyy-mm-dd
  const formattedToday = formatDateMY(today);

  if (!manualDateSelected && selectedDate !== formattedToday) {

    // Update selectedDate
    selectedDate = formattedToday;

    // Update date picker UI sekali
    const selectDay = document.getElementById("selectDay");
    if (selectDay) selectDay.value = today;

    console.log("Auto switched to new day:", formattedToday);
  }

  await displayOrders();

}, 5000);