import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// ==================== CONSTANTS ====================
const ALLOWED_EMAILS = [
  "glemorjoaquin@gmail.com",
  "antonetteespenilla123@gmail.com"
];
const MAJA_PRICES = {
  "Medium Creamy Maja Sarap with Cheese": 379,
  "Large Creamy Maja Sarap with Cheese": 579,
  "Medium Ube Maja Sarap with Cheese": 429,
  "Large Ube Maja Sarap with Cheese": 629,
  "Medium Maja with Budbud": 399,
  "Large Maja with Budbud": 579,
  "Medium Ube Maja Sarap with Budbud": 449,
  "Large Ube Maja Sarap with Budbud": 649
};

const TOPPING_PRICES = {
  "Additional Cheese": 59,
  "Additional Budbud": 69,
  "Additional Corn": 39
};

const MAJA_CHOICES = Object.keys(MAJA_PRICES);

const ORDER_STATUSES = [
  "NEW ORDER",
  "Preparing",
  "Ready for Pickup",
  "Out for delivery",
  "Delivered",
  "DONE",
  "Cancel"
];

const LOCAL_STORAGE_KEY = "baguio_maja_orders_v1";

// ==================== STATE ====================
let orders = [];
let activeTab = "orders";

const today = new Date();
let calendarYear = today.getFullYear();
let calendarMonth = today.getMonth(); // 0-indexed
let selectedDateStr = toLocalDateStr(today);

let db = null;
let auth = null;
let unsubscribeOrders = null;
let isDemoMode = false;

let salesPeriod = "all";
let revenueChartInstance = null;
let bestSellersChartInstance = null;
let paymentSplitChartInstance = null;

// ==================== DOM ELEMENTS ====================
const connectionBanner = document.getElementById("connectionBanner");
const authScreen = document.getElementById("authScreen");
const authForm = document.getElementById("authForm");
const loginEmailInput = document.getElementById("loginEmail");
const loginPasswordInput = document.getElementById("loginPassword");
const authErrorEl = document.getElementById("authError");
const loginSubmitBtn = document.getElementById("loginSubmitBtn");
const signOutBtn = document.getElementById("signOutBtn");
const appMain = document.getElementById("appMain");
const mobileNav = document.getElementById("mobileNav");
const navButtons = document.querySelectorAll("[data-tab]");
const tabPanels = document.querySelectorAll(".tab-panel");

// Form
const orderForm = document.getElementById("orderForm");
const ordersHeading = document.getElementById("ordersHeading");
const editingOrderIdInput = document.getElementById("editingOrderId");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const submitOrderBtn = document.getElementById("submitOrderBtn");

const customerNameInput = document.getElementById("customerName");
const contactNumberInput = document.getElementById("contactNumber");
const orderItemsContainer = document.getElementById("orderItemsContainer");
const addItemBtn = document.getElementById("addItemBtn");
const fulfillmentRadios = document.querySelectorAll('input[name="fulfillmentType"]');
const orderDateInput = document.getElementById("orderDate");
const orderTimeInput = document.getElementById("orderTime");
const addressGroup = document.getElementById("addressGroup");
const deliveryAddressInput = document.getElementById("deliveryAddress");
const deliveryLandmarkInput = document.getElementById("deliveryLandmark");
const paymentRadios = document.querySelectorAll('input[name="paymentStatus"]');
const additionalNotesInput = document.getElementById("additionalNotes");
const toppingCheckboxes = document.querySelectorAll('input[name="additionalToppings"]');
const orderTotalPreview = document.getElementById("orderTotalPreview");

// Sales Summary
const salesPeriodPills = document.querySelectorAll("[data-period]");
const customDateBar = document.getElementById("customDateBar");
const salesFromDateInput = document.getElementById("salesFromDate");
const salesToDateInput = document.getElementById("salesToDate");
const downloadSummaryBtn = document.getElementById("downloadSummaryBtn");
const kpiRevenue = document.getElementById("kpiRevenue");
const kpiRevenueSub = document.getElementById("kpiRevenueSub");
const kpiOrdersCount = document.getElementById("kpiOrdersCount");
const kpiOrdersSub = document.getElementById("kpiOrdersSub");
const kpiItemsCount = document.getElementById("kpiItemsCount");
const kpiToppingsSub = document.getElementById("kpiToppingsSub");
const kpiBestSeller = document.getElementById("kpiBestSeller");
const kpiBestSellerSub = document.getElementById("kpiBestSellerSub");
const flavorLeaderboard = document.getElementById("flavorLeaderboard");
const fulfillmentBreakdown = document.getElementById("fulfillmentBreakdown");
const toppingsBreakdown = document.getElementById("toppingsBreakdown");

// Calendar
const todayBtn = document.getElementById("todayBtn");
const prevMonthBtn = document.getElementById("prevMonthBtn");
const nextMonthBtn = document.getElementById("nextMonthBtn");
const currentMonthLabel = document.getElementById("currentMonthLabel");
const calendarGrid = document.getElementById("calendarGrid");
const selectedDayTitle = document.getElementById("selectedDayTitle");
const selectedDayCount = document.getElementById("selectedDayCount");
const selectedDayOrders = document.getElementById("selectedDayOrders");
const addOrderForDayBtn = document.getElementById("addOrderForDayBtn");

// Double-Confirmation Modal
const confirmModal = document.getElementById("confirmModal");
const confirmModalIcon = document.getElementById("confirmModalIcon");
const confirmModalTitle = document.getElementById("confirmModalTitle");
const confirmModalMessage = document.getElementById("confirmModalMessage");
const confirmModalCancelBtn = document.getElementById("confirmModalCancelBtn");
const confirmModalConfirmBtn = document.getElementById("confirmModalConfirmBtn");
const downloadBackupBtn = document.getElementById("downloadBackupBtn");
const storageUsageText = document.getElementById("storageUsageText");
const storageProgressFill = document.getElementById("storageProgressFill");

let pendingConfirmAction = null;
let confirmStep = 0;

const toastEl = document.getElementById("toast");

// ==================== INITIALIZATION ====================
function init() {
  setupNavigation();
  setupAuthForm();
  setupForm();
  setupCalendarControls();
  setupSalesControls();
  setupConfirmModal();
  setupBackupButton();
  initDataStore();
}

function initDataStore() {
  const hasRealConfig =
    firebaseConfig &&
    firebaseConfig.apiKey &&
    firebaseConfig.apiKey !== "YOUR_API_KEY" &&
    firebaseConfig.projectId &&
    firebaseConfig.projectId !== "YOUR_PROJECT_ID";

  if (!hasRealConfig) {
    isDemoMode = true;
    connectionBanner.classList.remove("hidden");
    showAppUI();
    loadFromLocalStorage();
    renderAll();
    return;
  }

  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);

    // Wait for Firebase Auth before loading orders
    hideAppUI();

    onAuthStateChanged(auth, async (user) => {
      if (user) {
        const email = (user.email || "").toLowerCase();
        if (!ALLOWED_EMAILS.includes(email)) {
          await signOut(auth);
          showAuthError("Access denied. This account is not authorized.");
          hideAppUI();
          return;
        }

        clearAuthError();
        showAppUI();
        signOutBtn.classList.remove("hidden");
        subscribeToOrders();
      } else {
        if (unsubscribeOrders) {
          unsubscribeOrders();
          unsubscribeOrders = null;
        }
        orders = [];
        renderAll();
        signOutBtn.classList.add("hidden");
        hideAppUI();
      }
    });
  } catch (err) {
    console.error("Firebase init failed:", err);
    isDemoMode = true;
    connectionBanner.classList.remove("hidden");
    showAppUI();
    loadFromLocalStorage();
    renderAll();
  }
}

function subscribeToOrders() {
  if (unsubscribeOrders || !db) return;
  const ordersRef = collection(db, "orders");
  unsubscribeOrders = onSnapshot(
    ordersRef,
    (snapshot) => {
      orders = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data()
      }));
      sortOrdersInPlace();
      renderAll();
    },
    (error) => {
      console.error("Firestore error:", error);
      showToast("Could not load orders. Check Firestore rules.");
    }
  );
}

function setupAuthForm() {
  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!auth) return;

    const email = loginEmailInput.value.trim();
    const password = loginPasswordInput.value;
    if (!email || !password) {
      showAuthError("Please enter both email and password.");
      return;
    }

    clearAuthError();
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.querySelector("span").textContent = "Signing in...";

    try {
      await signInWithEmailAndPassword(auth, email, password);
      authForm.reset();
    } catch (err) {
      console.error("Sign-in error:", err);
      if (
        err.code === "auth/invalid-credential" ||
        err.code === "auth/wrong-password" ||
        err.code === "auth/user-not-found"
      ) {
        showAuthError("Incorrect email or password.");
      } else if (err.code === "auth/too-many-requests") {
        showAuthError("Too many attempts. Please wait a minute and try again.");
      } else {
        showAuthError("Sign-in failed. Make sure Email/Password is enabled in Firebase.");
      }
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.querySelector("span").textContent = "Sign In";
    }
  });

  signOutBtn.addEventListener("click", async () => {
    if (!auth) return;
    await signOut(auth);
    showToast("Signed out.");
  });
}

function showAppUI() {
  authScreen.classList.add("hidden");
  appMain.classList.remove("hidden");
  mobileNav.classList.remove("hidden");
}

function hideAppUI() {
  authScreen.classList.remove("hidden");
  appMain.classList.add("hidden");
  mobileNav.classList.add("hidden");
}

function showAuthError(msg) {
  authErrorEl.textContent = msg;
  authErrorEl.classList.remove("hidden");
}

function clearAuthError() {
  authErrorEl.textContent = "";
  authErrorEl.classList.add("hidden");
}

// ==================== NAVIGATION ====================
function setupNavigation() {
  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.dataset.tab);
    });
  });
}

function switchTab(tabName) {
  activeTab = tabName;
  navButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  tabPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });

  if (tabName === "calendar") {
    renderCalendar();
    renderSelectedDayOrders();
  } else if (tabName === "sales") {
    renderSalesSummary();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==================== FORM LOGIC ====================
function setupForm() {
  resetForm();

  contactNumberInput.addEventListener("input", () => {
    const digits = contactNumberInput.value.replace(/\D/g, "").slice(0, 11);
    if (contactNumberInput.value !== digits) {
      contactNumberInput.value = digits;
    }
  });

  addItemBtn.addEventListener("click", () => {
    addOrderItemRow();
  });

  fulfillmentRadios.forEach((radio) => {
    radio.addEventListener("change", updateAddressVisibility);
  });

  toppingCheckboxes.forEach((cb) => {
    cb.addEventListener("change", updateOrderTotalPreview);
  });

  cancelEditBtn.addEventListener("click", resetForm);

  orderForm.addEventListener("submit", handleFormSubmit);
}

function addOrderItemRow(selectedItem = MAJA_CHOICES[0], qty = 1) {
  const row = document.createElement("div");
  row.className = "order-item-row";

  const select = document.createElement("select");
  select.className = "item-select";
  select.setAttribute("aria-label", "Maja flavor and size");
  MAJA_CHOICES.forEach((choice) => {
    const opt = document.createElement("option");
    opt.value = choice;
    opt.textContent = `${choice} (₱${MAJA_PRICES[choice]})`;
    if (choice.toLowerCase() === String(selectedItem || "").toLowerCase()) {
      opt.selected = true;
    }
    select.appendChild(opt);
  });
  select.addEventListener("change", updateOrderTotalPreview);

  const qtyInput = document.createElement("input");
  qtyInput.type = "number";
  qtyInput.className = "item-qty";
  qtyInput.min = "1";
  qtyInput.max = "99";
  qtyInput.value = String(qty);
  qtyInput.setAttribute("aria-label", "Quantity");
  qtyInput.addEventListener("input", updateOrderTotalPreview);

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-item-btn";
  removeBtn.title = "Remove item";
  removeBtn.setAttribute("aria-label", "Remove item");
  removeBtn.textContent = "×";
  removeBtn.addEventListener("click", () => {
    if (orderItemsContainer.children.length > 1) {
      row.remove();
      updateRemoveButtonsVisibility();
      updateOrderTotalPreview();
    }
  });

  row.appendChild(select);
  row.appendChild(qtyInput);
  row.appendChild(removeBtn);
  orderItemsContainer.appendChild(row);
  updateRemoveButtonsVisibility();
  updateOrderTotalPreview();
}

function updateRemoveButtonsVisibility() {
  const rows = orderItemsContainer.querySelectorAll(".order-item-row");
  rows.forEach((row) => {
    const btn = row.querySelector(".remove-item-btn");
    btn.style.visibility = rows.length > 1 ? "visible" : "hidden";
  });
}

function updateAddressVisibility() {
  const fulfillment = getSelectedRadio("fulfillmentType");
  const isDelivery = fulfillment === "Delivery";
  addressGroup.classList.toggle("hidden", !isDelivery);
  deliveryAddressInput.required = isDelivery;
}

function getSelectedRadio(name) {
  const checked = document.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : "";
}

function setSelectedRadio(name, value) {
  const target = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (target) target.checked = true;
}

async function handleFormSubmit(e) {
  e.preventDefault();

  const customerName = customerNameInput.value.trim();
  const contactNumber = contactNumberInput.value.trim();
  const fulfillmentType = getSelectedRadio("fulfillmentType");
  const orderDate = orderDateInput.value;
  const orderTime = orderTimeInput.value;
  const deliveryAddress = fulfillmentType === "Delivery" ? deliveryAddressInput.value.trim() : "";
  const deliveryLandmark = fulfillmentType === "Delivery" ? deliveryLandmarkInput.value.trim() : "";
  const paymentStatus = getSelectedRadio("paymentStatus");
  const additionalNotes = additionalNotesInput.value.trim();

  const items = Array.from(orderItemsContainer.querySelectorAll(".order-item-row")).map((row) => ({
    name: row.querySelector(".item-select").value,
    qty: Math.max(1, parseInt(row.querySelector(".item-qty").value, 10) || 1)
  }));

  const toppings = Array.from(toppingCheckboxes)
    .filter((cb) => cb.checked)
    .map((cb) => cb.value);

  const totalAmount = calculateOrderTotal(items, toppings);

  if (!customerName) {
    showToast("Please enter the customer's name.");
    customerNameInput.focus();
    return;
  }
  const contactDigits = contactNumber.replace(/\D/g, "");
  if (contactDigits.length !== 11) {
    showToast("Contact number must be exactly 11 digits (e.g. 09171234567).");
    contactNumberInput.focus();
    return;
  }
  if (!orderDate) {
    showToast("Please select a date.");
    orderDateInput.focus();
    return;
  }
  if (!orderTime) {
    showToast("Please select a time.");
    orderTimeInput.focus();
    return;
  }
  if (fulfillmentType === "Delivery" && !deliveryAddress) {
    showToast("Please enter the complete delivery address.");
    deliveryAddressInput.focus();
    return;
  }
  if (!paymentStatus) {
    showToast("Please select Paid or Not Yet Paid.");
    return;
  }

  const editingId = editingOrderIdInput.value;
  const existingOrder = editingId ? orders.find((o) => o.id === editingId) : null;

  const orderData = {
    customerName,
    contactNumber,
    items,
    toppings,
    totalAmount,
    fulfillmentType,
    orderDate,
    orderTime,
    deliveryAddress,
    deliveryLandmark,
    paymentStatus,
    additionalNotes,
    orderStatus: existingOrder ? (existingOrder.orderStatus || "NEW ORDER") : "NEW ORDER"
  };

  if (editingId) {
    openDoubleConfirm({
      icon: "✏️",
      isDanger: false,
      step1Title: "Save Order Changes? (Step 1 of 2)",
      step1Message: `Are you sure you want to update ${customerName}'s order?`,
      step1BtnText: "Yes, Continue",
      step2Title: "Final Confirmation (Step 2 of 2)",
      step2Message: `Please confirm again: save these changes to ${customerName}'s order?`,
      step2BtnText: "Save Changes",
      onConfirm: () => persistOrder(editingId, orderData)
    });
    return;
  }

  await persistOrder("", orderData);
}

async function persistOrder(editingId, orderData) {
  setSubmitting(true);

  try {
    if (isDemoMode) {
      if (editingId) {
        const idx = orders.findIndex((o) => o.id === editingId);
        if (idx !== -1) {
          orders[idx] = { ...orders[idx], ...orderData };
        }
      } else {
        orders.push({
          id: "local_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          ...orderData,
          createdAtMs: Date.now()
        });
      }
      saveToLocalStorage();
      sortOrdersInPlace();
      renderAll();
    } else {
      if (editingId) {
        await updateDoc(doc(db, "orders", editingId), orderData);
      } else {
        await addDoc(collection(db, "orders"), {
          ...orderData,
          createdAt: serverTimestamp()
        });
      }
    }

    selectedDateStr = orderData.orderDate;
    const [y, m] = orderData.orderDate.split("-").map(Number);
    if (y && m) {
      calendarYear = y;
      calendarMonth = m - 1;
    }

    showToast(editingId ? "Order updated!" : "Order saved!");
    resetForm();
  } catch (err) {
    console.error("Save error:", err);
    showToast("Failed to save order. Please try again.");
  } finally {
    setSubmitting(false);
  }
}

function setSubmitting(isBusy) {
  submitOrderBtn.disabled = isBusy;
  submitOrderBtn.querySelector("span").textContent = isBusy
    ? "Saving..."
    : editingOrderIdInput.value
      ? "Update Order"
      : "Save Order";
}

function resetForm() {
  orderForm.reset();
  document.querySelectorAll('input[name="paymentStatus"]').forEach((r) => {
    r.checked = false;
  });
  editingOrderIdInput.value = "";
  ordersHeading.textContent = "New Order";
  submitOrderBtn.querySelector("span").textContent = "Save Order";
  cancelEditBtn.classList.add("hidden");

  orderItemsContainer.innerHTML = "";
  addOrderItemRow();

  toppingCheckboxes.forEach((cb) => {
    cb.checked = false;
  });

  setSelectedRadio("fulfillmentType", "Pickup");
  updateAddressVisibility();
  orderDateInput.value = toLocalDateStr(today);
  updateOrderTotalPreview();
}

function startEditOrder(order) {
  editingOrderIdInput.value = order.id;
  ordersHeading.textContent = "Edit Order";
  submitOrderBtn.querySelector("span").textContent = "Update Order";
  cancelEditBtn.classList.remove("hidden");

  customerNameInput.value = order.customerName || "";
  contactNumberInput.value = order.contactNumber || "";

  orderItemsContainer.innerHTML = "";
  const items = Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : [{ name: MAJA_CHOICES[0], qty: 1 }];
  items.forEach((item) => addOrderItemRow(item.name, item.qty));

  const savedToppings = Array.isArray(order.toppings) ? order.toppings : [];
  toppingCheckboxes.forEach((cb) => {
    cb.checked = savedToppings.includes(cb.value);
  });
  updateOrderTotalPreview();

  setSelectedRadio("fulfillmentType", order.fulfillmentType || "Pickup");
  updateAddressVisibility();

  orderDateInput.value = order.orderDate || toLocalDateStr(today);
  orderTimeInput.value = order.orderTime || "";
  deliveryAddressInput.value = order.deliveryAddress || "";
  deliveryLandmarkInput.value = order.deliveryLandmark || "";
  setSelectedRadio("paymentStatus", order.paymentStatus || "Not Yet Paid");
  additionalNotesInput.value = order.additionalNotes || "";

  switchTab("orders");
  customerNameInput.focus();
}

// ==================== ORDER ACTIONS ====================
function requestTogglePaymentStatus(order) {
  const nextStatus = order.paymentStatus === "Paid" ? "Not Yet Paid" : "Paid";
  openDoubleConfirm({
    icon: nextStatus === "Paid" ? "💵" : "⏳",
    isDanger: false,
    step1Title: "Update Payment Status? (Step 1 of 2)",
    step1Message: `Mark ${order.customerName}'s order as "${nextStatus}"?`,
    step1BtnText: "Yes, Continue",
    step2Title: "Final Confirmation (Step 2 of 2)",
    step2Message: `Please confirm again: mark ${order.customerName}'s order as "${nextStatus}"?`,
    step2BtnText: `Confirm ${nextStatus}`,
    onConfirm: () => executeTogglePaymentStatus(order, nextStatus)
  });
}

async function executeTogglePaymentStatus(order, nextStatus) {
  try {
    if (isDemoMode) {
      const target = orders.find((o) => o.id === order.id);
      if (target) target.paymentStatus = nextStatus;
      saveToLocalStorage();
      renderAll();
    } else {
      await updateDoc(doc(db, "orders", order.id), { paymentStatus: nextStatus });
    }
    showToast(`Marked as ${nextStatus}`);
  } catch (err) {
    console.error("Update payment error:", err);
    showToast("Could not update payment status.");
  }
}

async function updateOrderStatus(order, newStatus) {
  try {
    if (isDemoMode) {
      const target = orders.find((o) => o.id === order.id);
      if (target) target.orderStatus = newStatus;
      saveToLocalStorage();
      renderAll();
    } else {
      await updateDoc(doc(db, "orders", order.id), { orderStatus: newStatus });
    }
    showToast(`Status updated to ${newStatus}`);
  } catch (err) {
    console.error("Update status error:", err);
    showToast("Could not update order status.");
  }
}

function setupConfirmModal() {
  confirmModalCancelBtn.addEventListener("click", closeConfirmModal);
  confirmModal.addEventListener("click", (e) => {
    if (e.target === confirmModal) closeConfirmModal();
  });

  confirmModalConfirmBtn.addEventListener("click", async () => {
    if (!pendingConfirmAction) return;

    if (confirmStep === 1) {
      confirmStep = 2;
      confirmModalTitle.textContent = pendingConfirmAction.step2Title;
      confirmModalMessage.textContent = pendingConfirmAction.step2Message;
      confirmModalConfirmBtn.textContent = pendingConfirmAction.step2BtnText;
      confirmModalConfirmBtn.classList.add("step-two");
      return;
    }

    const actionToRun = pendingConfirmAction.onConfirm;
    closeConfirmModal();
    await actionToRun();
  });
}

function openDoubleConfirm(config) {
  pendingConfirmAction = config;
  confirmStep = 1;
  confirmModalIcon.textContent = config.icon || "⚠️";
  confirmModalTitle.textContent = config.step1Title;
  confirmModalMessage.textContent = config.step1Message;
  confirmModalConfirmBtn.textContent = config.step1BtnText;
  confirmModalConfirmBtn.className = config.isDanger ? "btn-danger" : "btn-confirm-primary";
  confirmModal.classList.remove("hidden");
}

function closeConfirmModal() {
  pendingConfirmAction = null;
  confirmStep = 0;
  confirmModal.classList.add("hidden");
}

function requestDeleteOrder(order) {
  openDoubleConfirm({
    icon: "⚠️",
    isDanger: true,
    step1Title: "Delete Order? (Step 1 of 2)",
    step1Message: `Are you sure you want to delete ${order.customerName}'s order for ${formatReadableDate(order.orderDate)}?`,
    step1BtnText: "Yes, Delete",
    step2Title: "Final Confirmation (Step 2 of 2)",
    step2Message: `This cannot be undone. Permanently delete ${order.customerName}'s order?`,
    step2BtnText: "Permanently Delete",
    onConfirm: () => executeDeleteOrder(order)
  });
}

async function executeDeleteOrder(order) {
  try {
    if (isDemoMode) {
      orders = orders.filter((o) => o.id !== order.id);
      saveToLocalStorage();
      renderAll();
    } else {
      await deleteDoc(doc(db, "orders", order.id));
    }
    if (editingOrderIdInput.value === order.id) {
      resetForm();
    }
    showToast("Order deleted.");
  } catch (err) {
    console.error("Delete error:", err);
    showToast("Could not delete order.");
  }
}

// ==================== ORDER CARD ====================
function getStatusBadgeClass(status) {
  if (status === "DONE" || status === "Delivered") return "badge-status-done";
  if (status === "Preparing" || status === "Ready for Pickup" || status === "Out for delivery") {
    return "badge-status-progress";
  }
  if (status === "Cancel") return "badge-status-cancel";
  return "badge-status-new";
}

function createOrderCard(order) {
  const card = document.createElement("article");
  const isDelivery = order.fulfillmentType === "Delivery";
  card.className = `order-card ${isDelivery ? "card-delivery" : "card-pickup"}`;

  const isPaid = order.paymentStatus === "Paid";
  const status = order.orderStatus || "NEW ORDER";

  const itemsHtml = (order.items || [])
    .map((item) => `<li><strong>${item.qty}×</strong> ${escapeHtml(item.name)}</li>`)
    .join("");

  const toppingsList = Array.isArray(order.toppings) ? order.toppings : [];
  const orderTotal = getOrderTotal(order);

  const statusOptionsHtml = ORDER_STATUSES.map(
    (s) => `<option value="${escapeHtml(s)}" ${s === status ? "selected" : ""}>${escapeHtml(s)}</option>`
  ).join("");

  const cleanPhone = (order.contactNumber || "").replace(/[^\d+]/g, "");

  card.innerHTML = `
    <div class="order-card-top">
      <div>
        <h3 class="order-customer">${escapeHtml(order.customerName)}</h3>
        <a class="order-phone" href="tel:${escapeHtml(cleanPhone)}">
          📞 ${escapeHtml(order.contactNumber)}
        </a>
      </div>
      <div class="badges-row">
        <span class="badge ${getStatusBadgeClass(status)}">
          ${escapeHtml(status)}
        </span>
        <span class="badge ${isDelivery ? "badge-delivery" : "badge-pickup"}">
          ${isDelivery ? "🚚 Delivery" : "🛍️ Pickup"}
        </span>
        <span class="badge ${isPaid ? "badge-paid" : "badge-unpaid"}">
          ${escapeHtml(order.paymentStatus || "Not Yet Paid")}
        </span>
      </div>
    </div>

    <div class="order-datetime">
      <span>📅 ${escapeHtml(formatReadableDate(order.orderDate))}</span>
      <span>•</span>
      <span>⏰ ${escapeHtml(formatReadableTime(order.orderTime))}</span>
    </div>

    <ul class="order-items-list">${itemsHtml}</ul>

    ${
      toppingsList.length > 0
        ? `<div class="order-detail-line"><strong>Toppings:</strong> ${escapeHtml(toppingsList.join(", "))}</div>`
        : ""
    }
    <div class="order-detail-line"><strong>Total:</strong> ${formatPeso(orderTotal)}${isDelivery ? " <span class=\"optional-tag\">(Delivery fee not yet included)</span>" : ""}</div>

    ${
      isDelivery && order.deliveryAddress
        ? `<div class="order-detail-line"><strong>Address:</strong> ${escapeHtml(order.deliveryAddress)}</div>`
        : ""
    }
    ${
      isDelivery && order.deliveryLandmark
        ? `<div class="order-detail-line"><strong>Landmark:</strong> ${escapeHtml(order.deliveryLandmark)}</div>`
        : ""
    }
    ${
      order.additionalNotes
        ? `<div class="order-notes-highlight"><strong>📝 Additional Notes</strong>${escapeHtml(order.additionalNotes)}</div>`
        : ""
    }

    <div class="order-actions">
      <div class="status-select-wrap">
        <select class="status-select" aria-label="Change order status">
          ${statusOptionsHtml}
        </select>
      </div>
      <button type="button" class="action-btn toggle-paid">
        ${isPaid ? "Mark Unpaid" : "✓ Mark Paid"}
      </button>
      <button type="button" class="action-btn edit-btn">Edit</button>
      <button type="button" class="action-btn delete-btn">Delete</button>
    </div>
  `;

  card.querySelector(".status-select").addEventListener("change", (e) => {
    updateOrderStatus(order, e.target.value);
  });
  card.querySelector(".toggle-paid").addEventListener("click", () => requestTogglePaymentStatus(order));
  card.querySelector(".edit-btn").addEventListener("click", () => startEditOrder(order));
  card.querySelector(".delete-btn").addEventListener("click", () => requestDeleteOrder(order));

  return card;
}

// ==================== CALENDAR LOGIC ====================
function setupCalendarControls() {
  prevMonthBtn.addEventListener("click", () => {
    calendarMonth -= 1;
    if (calendarMonth < 0) {
      calendarMonth = 11;
      calendarYear -= 1;
    }
    renderCalendar();
  });

  nextMonthBtn.addEventListener("click", () => {
    calendarMonth += 1;
    if (calendarMonth > 11) {
      calendarMonth = 0;
      calendarYear += 1;
    }
    renderCalendar();
  });

  todayBtn.addEventListener("click", () => {
    const now = new Date();
    calendarYear = now.getFullYear();
    calendarMonth = now.getMonth();
    selectedDateStr = toLocalDateStr(now);
    renderCalendar();
    renderSelectedDayOrders();
  });

  addOrderForDayBtn.addEventListener("click", () => {
    resetForm();
    if (selectedDateStr) {
      orderDateInput.value = selectedDateStr;
    }
    switchTab("orders");
    customerNameInput.focus();
  });
}

function getDayCalendarState(dayOrders) {
  const activeOrders = dayOrders.filter((o) => (o.orderStatus || "NEW ORDER") !== "Cancel");
  if (activeOrders.length === 0) {
    return { cssClass: "no-orders", count: 0 };
  }

  const allCompleted = activeOrders.every((o) => {
    const st = o.orderStatus || "NEW ORDER";
    return st === "DONE" || st === "Delivered";
  });
  if (allCompleted) {
    return { cssClass: "has-orders", count: activeOrders.length };
  }

  const hasInProgress = activeOrders.some((o) => {
    const st = o.orderStatus || "NEW ORDER";
    return st === "Preparing" || st === "Ready for Pickup" || st === "Out for delivery";
  });
  if (hasInProgress) {
    return { cssClass: "status-progress", count: activeOrders.length };
  }

  return { cssClass: "status-new", count: activeOrders.length };
}

function renderCalendar() {
  const monthDate = new Date(calendarYear, calendarMonth, 1);
  currentMonthLabel.textContent = monthDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });

  // Group orders per YYYY-MM-DD
  const ordersByDate = new Map();
  orders.forEach((order) => {
    if (!order.orderDate) return;
    if (!ordersByDate.has(order.orderDate)) {
      ordersByDate.set(order.orderDate, []);
    }
    ordersByDate.get(order.orderDate).push(order);
  });

  const firstDayOfWeek = monthDate.getDay(); // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const todayStr = toLocalDateStr(new Date());

  calendarGrid.innerHTML = "";

  // Empty leading cells
  for (let i = 0; i < firstDayOfWeek; i++) {
    const emptyCell = document.createElement("div");
    emptyCell.className = "calendar-day empty";
    calendarGrid.appendChild(emptyCell);
  }

  // Actual day cells
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayOrders = ordersByDate.get(dateStr) || [];
    const { cssClass, count } = getDayCalendarState(dayOrders);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `calendar-day ${cssClass}`;
    if (dateStr === todayStr) btn.classList.add("is-today");
    if (dateStr === selectedDateStr) btn.classList.add("is-selected");

    btn.setAttribute(
      "aria-label",
      `${formatReadableDate(dateStr)}, ${count} active ${count === 1 ? "order" : "orders"}`
    );

    btn.innerHTML = `
      <span class="day-number">${day}</span>
      ${
        count > 0
          ? `<span class="day-count-pill">${count}</span>`
          : `<span class="day-status-dot" aria-hidden="true"></span>`
      }
    `;

    btn.addEventListener("click", () => {
      selectedDateStr = dateStr;
      renderCalendar();
      renderSelectedDayOrders();
    });

    calendarGrid.appendChild(btn);
  }
}

function renderSelectedDayOrders() {
  if (!selectedDateStr) {
    selectedDayTitle.textContent = "Select a Day";
    selectedDayCount.textContent = "Tap any date on the calendar";
    addOrderForDayBtn.classList.add("hidden");
    selectedDayOrders.innerHTML = "";
    return;
  }

  selectedDayTitle.textContent = formatReadableDate(selectedDateStr);
  addOrderForDayBtn.classList.remove("hidden");

  const dayOrders = orders
    .filter((o) => o.orderDate === selectedDateStr)
    .sort((a, b) => (a.orderTime || "").localeCompare(b.orderTime || ""));

  selectedDayCount.textContent =
    dayOrders.length === 0
      ? "No orders scheduled for this day"
      : `${dayOrders.length} ${dayOrders.length === 1 ? "order" : "orders"} scheduled`;

  selectedDayOrders.innerHTML = "";
  if (dayOrders.length === 0) {
    selectedDayOrders.innerHTML = `
      <div class="empty-state">
        No orders on ${escapeHtml(formatReadableDate(selectedDateStr))}.<br />
        Tap <strong>+ Add Order</strong> above to schedule one.
      </div>
    `;
    return;
  }

  dayOrders.forEach((order) => {
    selectedDayOrders.appendChild(createOrderCard(order));
  });
}

function setupBackupButton() {
  if (!downloadBackupBtn) return;
  downloadBackupBtn.addEventListener("click", () => {
    const payload = {
      app: "Baguio Maja Sarap Order Tracker",
      exportedAt: new Date().toISOString(),
      totalOrders: orders.length,
      orders
    };

    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `baguio-maja-backup-${toLocalDateStr(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    showToast(`Backup downloaded (${orders.length} ${orders.length === 1 ? "order" : "orders"})`);
  });
}

// ==================== PRICING HELPERS ====================
function getMajaUnitPrice(name) {
  if (MAJA_PRICES[name] !== undefined) return MAJA_PRICES[name];
  const lower = String(name || "").toLowerCase();
  const matchedKey = MAJA_CHOICES.find((k) => k.toLowerCase() === lower);
  return matchedKey ? MAJA_PRICES[matchedKey] : 0;
}

function getNormalizedMajaName(name) {
  if (MAJA_PRICES[name] !== undefined) return name;
  const lower = String(name || "").toLowerCase();
  return MAJA_CHOICES.find((k) => k.toLowerCase() === lower) || name;
}

function calculateOrderTotal(items = [], toppings = []) {
  const itemsSum = items.reduce(
    (sum, item) => sum + getMajaUnitPrice(item.name) * (Number(item.qty) || 1),
    0
  );
  const toppingsSum = toppings.reduce((sum, t) => sum + (TOPPING_PRICES[t] || 0), 0);
  return itemsSum + toppingsSum;
}

function getOrderTotal(order) {
  if (typeof order.totalAmount === "number" && !Number.isNaN(order.totalAmount)) {
    return order.totalAmount;
  }
  return calculateOrderTotal(order.items || [], order.toppings || []);
}

function updateOrderTotalPreview() {
  if (!orderTotalPreview) return;
  const items = Array.from(orderItemsContainer.querySelectorAll(".order-item-row")).map((row) => ({
    name: row.querySelector(".item-select").value,
    qty: Math.max(1, parseInt(row.querySelector(".item-qty").value, 10) || 1)
  }));
  const toppings = Array.from(toppingCheckboxes)
    .filter((cb) => cb.checked)
    .map((cb) => cb.value);
  orderTotalPreview.textContent = formatPeso(calculateOrderTotal(items, toppings));
}

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH")}`;
}

// ==================== SALES SUMMARY LOGIC ====================
function setupSalesControls() {
  const todayStr = toLocalDateStr(new Date());
  if (salesFromDateInput && !salesFromDateInput.value) salesFromDateInput.value = todayStr;
  if (salesToDateInput && !salesToDateInput.value) salesToDateInput.value = todayStr;

  salesPeriodPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      salesPeriod = pill.dataset.period;
      salesPeriodPills.forEach((p) => p.classList.toggle("active", p === pill));
      if (customDateBar) {
        customDateBar.classList.toggle("hidden", salesPeriod !== "custom");
      }
      renderSalesSummary();
    });
  });

  if (salesFromDateInput) {
    salesFromDateInput.addEventListener("change", () => {
      if (salesToDateInput && salesToDateInput.value < salesFromDateInput.value) {
        salesToDateInput.value = salesFromDateInput.value;
      }
      if (salesPeriod === "custom") renderSalesSummary();
    });
  }

  if (salesToDateInput) {
    salesToDateInput.addEventListener("change", () => {
      if (salesFromDateInput && salesFromDateInput.value > salesToDateInput.value) {
        salesFromDateInput.value = salesToDateInput.value;
      }
      if (salesPeriod === "custom") renderSalesSummary();
    });
  }

  if (downloadSummaryBtn) {
    downloadSummaryBtn.addEventListener("click", downloadSalesSummaryCsv);
  }
}

function filterOrdersByPeriod(list, period) {
  const active = list.filter((o) => (o.orderStatus || "NEW ORDER") !== "Cancel");
  if (period === "all") return active;

  const now = new Date();
  const todayStr = toLocalDateStr(now);

  if (period === "today") {
    return active.filter((o) => o.orderDate === todayStr);
  }

  if (period === "yesterday") {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yestStr = toLocalDateStr(yest);
    return active.filter((o) => o.orderDate === yestStr);
  }

  if (period === "week") {
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    const startStr = toLocalDateStr(startOfWeek);
    const endStr = toLocalDateStr(endOfWeek);
    return active.filter((o) => o.orderDate >= startStr && o.orderDate <= endStr);
  }

  if (period === "last-week") {
    const startOfLastWeek = new Date(now);
    startOfLastWeek.setDate(now.getDate() - now.getDay() - 7);
    const endOfLastWeek = new Date(startOfLastWeek);
    endOfLastWeek.setDate(startOfLastWeek.getDate() + 6);
    const startStr = toLocalDateStr(startOfLastWeek);
    const endStr = toLocalDateStr(endOfLastWeek);
    return active.filter((o) => o.orderDate >= startStr && o.orderDate <= endStr);
  }

  if (period === "month") {
    const monthPrefix = todayStr.slice(0, 7);
    return active.filter((o) => (o.orderDate || "").startsWith(monthPrefix));
  }

  if (period === "last-month") {
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const monthPrefix = toLocalDateStr(lastMonthDate).slice(0, 7);
    return active.filter((o) => (o.orderDate || "").startsWith(monthPrefix));
  }

  if (period === "custom") {
    const fromStr = salesFromDateInput?.value || "";
    const toStr = salesToDateInput?.value || fromStr;
    if (!fromStr && !toStr) return active;
    return active.filter((o) => {
      if (!o.orderDate) return false;
      if (fromStr && o.orderDate < fromStr) return false;
      if (toStr && o.orderDate > toStr) return false;
      return true;
    });
  }

  return active;
}

function renderSalesSummary() {
  const periodOrders = filterOrdersByPeriod(orders, salesPeriod);

  let totalRevenue = 0;
  let paidRevenue = 0;
  let unpaidRevenue = 0;
  let pickupCount = 0;
  let deliveryCount = 0;
  let totalTrays = 0;
  let totalToppingsCount = 0;

  const flavorStats = {};
  MAJA_CHOICES.forEach((choice) => {
    flavorStats[choice] = { name: choice, qty: 0, revenue: 0 };
  });

  const toppingStats = {};
  Object.keys(TOPPING_PRICES).forEach((t) => {
    toppingStats[t] = { name: t, qty: 0, revenue: 0 };
  });

  const revenueByDate = new Map();

  periodOrders.forEach((order) => {
    const orderTotal = getOrderTotal(order);
    totalRevenue += orderTotal;
    if (order.paymentStatus === "Paid") {
      paidRevenue += orderTotal;
    } else {
      unpaidRevenue += orderTotal;
    }

    if (order.fulfillmentType === "Delivery") deliveryCount += 1;
    else pickupCount += 1;

    (order.items || []).forEach((item) => {
      const qty = Number(item.qty) || 1;
      const normName = getNormalizedMajaName(item.name);
      totalTrays += qty;
      if (!flavorStats[normName]) {
        flavorStats[normName] = { name: normName, qty: 0, revenue: 0 };
      }
      flavorStats[normName].qty += qty;
      flavorStats[normName].revenue += getMajaUnitPrice(normName) * qty;
    });

    (order.toppings || []).forEach((t) => {
      totalToppingsCount += 1;
      if (toppingStats[t]) {
        toppingStats[t].qty += 1;
        toppingStats[t].revenue += TOPPING_PRICES[t] || 0;
      }
    });

    if (order.orderDate) {
      revenueByDate.set(order.orderDate, (revenueByDate.get(order.orderDate) || 0) + orderTotal);
    }
  });

  const rankedFlavors = Object.values(flavorStats).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
  const topFlavor = rankedFlavors[0];

  // Update KPI cards
  kpiRevenue.textContent = formatPeso(totalRevenue);
  kpiRevenueSub.textContent = `Paid: ${formatPeso(paidRevenue)} • Unpaid: ${formatPeso(unpaidRevenue)}`;
  kpiOrdersCount.textContent = String(periodOrders.length);
  kpiOrdersSub.textContent = `${pickupCount} Pickup • ${deliveryCount} Delivery`;
  kpiItemsCount.textContent = String(totalTrays);
  kpiToppingsSub.textContent = `${totalToppingsCount} extra ${totalToppingsCount === 1 ? "topping" : "toppings"}`;

  if (topFlavor && topFlavor.qty > 0) {
    kpiBestSeller.textContent = topFlavor.name;
    kpiBestSellerSub.textContent = `${topFlavor.qty} sold (${formatPeso(topFlavor.revenue)})`;
  } else {
    kpiBestSeller.textContent = "—";
    kpiBestSellerSub.textContent = "No sales in this period";
  }

  renderFlavorLeaderboard(rankedFlavors);
  renderMiniBreakdowns(pickupCount, deliveryCount, toppingStats);
  renderSalesCharts(revenueByDate, rankedFlavors, paidRevenue, unpaidRevenue);
}

function renderFlavorLeaderboard(rankedFlavors) {
  const maxQty = Math.max(1, ...rankedFlavors.map((f) => f.qty));
  flavorLeaderboard.innerHTML = "";

  rankedFlavors.forEach((f, idx) => {
    const rank = idx + 1;
    const pct = Math.round((f.qty / maxQty) * 100);
    const row = document.createElement("div");
    row.className = "leaderboard-item";
    row.innerHTML = `
      <div class="leaderboard-top">
        <div class="leaderboard-name">
          <span class="rank-badge ${rank <= 3 ? `rank-${rank}` : ""}">${rank}</span>
          <span>${escapeHtml(f.name)}</span>
        </div>
        <span class="leaderboard-stats">${f.qty} sold • ${formatPeso(f.revenue)}</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width: ${pct}%"></div>
      </div>
    `;
    flavorLeaderboard.appendChild(row);
  });
}

function renderMiniBreakdowns(pickupCount, deliveryCount, toppingStats) {
  fulfillmentBreakdown.innerHTML = `
    <div class="mini-stat-row">
      <span>🛍️ Pickup Orders</span>
      <strong>${pickupCount}</strong>
    </div>
    <div class="mini-stat-row">
      <span>🚚 Delivery Orders</span>
      <strong>${deliveryCount}</strong>
    </div>
  `;

  toppingsBreakdown.innerHTML = Object.values(toppingStats)
    .map(
      (t) => `
      <div class="mini-stat-row">
        <span>${escapeHtml(t.name)} (₱${TOPPING_PRICES[t.name]})</span>
        <strong>${t.qty}× (${formatPeso(t.revenue)})</strong>
      </div>
    `
    )
    .join("");
}

function renderSalesCharts(revenueByDate, rankedFlavors, paidRevenue, unpaidRevenue) {
  if (typeof Chart === "undefined") return;

  // 1. Daily Revenue Trend
  const sortedDates = Array.from(revenueByDate.keys()).sort();
  const revLabels = sortedDates.length
    ? sortedDates.map((d) => {
        const [, m, day] = d.split("-");
        return `${Number(m)}/${Number(day)}`;
      })
    : ["No Data"];
  const revValues = sortedDates.length ? sortedDates.map((d) => revenueByDate.get(d)) : [0];

  const revCtx = document.getElementById("revenueChart")?.getContext("2d");
  if (revCtx) {
    if (revenueChartInstance) revenueChartInstance.destroy();
    revenueChartInstance = new Chart(revCtx, {
      type: "bar",
      data: {
        labels: revLabels,
        datasets: [
          {
            label: "Revenue (₱)",
            data: revValues,
            backgroundColor: "#9E1B20",
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (val) => `₱${val}`
            }
          }
        }
      }
    });
  }

  // 2. Best Sellers Horizontal Bar
  const bestLabels = rankedFlavors.map((f) =>
    f.name.replace("Maja Sarap ", "").replace("with ", "w/ ")
  );
  const bestValues = rankedFlavors.map((f) => f.qty);

  const bestCtx = document.getElementById("bestSellersChart")?.getContext("2d");
  if (bestCtx) {
    if (bestSellersChartInstance) bestSellersChartInstance.destroy();
    bestSellersChartInstance = new Chart(bestCtx, {
      type: "bar",
      data: {
        labels: bestLabels,
        datasets: [
          {
            label: "Units Sold",
            data: bestValues,
            backgroundColor: [
              "#9E1B20",
              "#EA580C",
              "#F59E0B",
              "#16A34A",
              "#2563EB",
              "#7C3AED",
              "#DB2777",
              "#64748B"
            ],
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0 }
          }
        }
      }
    });
  }

  // 3. Payment Split Doughnut
  const payCtx = document.getElementById("paymentSplitChart")?.getContext("2d");
  if (payCtx) {
    if (paymentSplitChartInstance) paymentSplitChartInstance.destroy();
    const hasMoney = paidRevenue > 0 || unpaidRevenue > 0;
    paymentSplitChartInstance = new Chart(payCtx, {
      type: "doughnut",
      data: {
        labels: hasMoney ? ["Paid (₱)", "Not Yet Paid (₱)"] : ["No Sales"],
        datasets: [
          {
            data: hasMoney ? [paidRevenue, unpaidRevenue] : [1],
            backgroundColor: hasMoney ? ["#16A34A", "#F59E0B"] : ["#E5E7EB"],
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom" }
        }
      }
    });
  }
}

function csvCell(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadSalesSummaryCsv() {
  const periodOrders = filterOrdersByPeriod(orders, salesPeriod);

  let totalRevenue = 0;
  let paidRevenue = 0;
  let unpaidRevenue = 0;
  let pickupCount = 0;
  let deliveryCount = 0;
  let totalTrays = 0;

  const flavorStats = {};
  MAJA_CHOICES.forEach((choice) => {
    flavorStats[choice] = { name: choice, qty: 0, revenue: 0 };
  });

  const toppingStats = {};
  Object.keys(TOPPING_PRICES).forEach((t) => {
    toppingStats[t] = { name: t, qty: 0, revenue: 0 };
  });

  periodOrders.forEach((order) => {
    const orderTotal = getOrderTotal(order);
    totalRevenue += orderTotal;
    if (order.paymentStatus === "Paid") paidRevenue += orderTotal;
    else unpaidRevenue += orderTotal;

    if (order.fulfillmentType === "Delivery") deliveryCount += 1;
    else pickupCount += 1;

    (order.items || []).forEach((item) => {
      const qty = Number(item.qty) || 1;
      const normName = getNormalizedMajaName(item.name);
      totalTrays += qty;
      if (!flavorStats[normName]) {
        flavorStats[normName] = { name: normName, qty: 0, revenue: 0 };
      }
      flavorStats[normName].qty += qty;
      flavorStats[normName].revenue += getMajaUnitPrice(normName) * qty;
    });

    (order.toppings || []).forEach((t) => {
      if (toppingStats[t]) {
        toppingStats[t].qty += 1;
        toppingStats[t].revenue += TOPPING_PRICES[t] || 0;
      }
    });
  });

  const rankedFlavors = Object.values(flavorStats).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
  const periodLabel =
    salesPeriod === "custom"
      ? `${salesFromDateInput?.value || ""}_to_${salesToDateInput?.value || ""}`
      : salesPeriod;

  const lines = [];
  lines.push(["Baguio Maja Sarap - Sales Summary"].map(csvCell).join(","));
  lines.push(["Period", periodLabel].map(csvCell).join(","));
  lines.push(["Exported At", new Date().toLocaleString()].map(csvCell).join(","));
  lines.push("");

  lines.push(["OVERVIEW", "VALUE"].map(csvCell).join(","));
  lines.push(["Total Revenue (PHP)", totalRevenue].map(csvCell).join(","));
  lines.push(["Paid Revenue (PHP)", paidRevenue].map(csvCell).join(","));
  lines.push(["Not Yet Paid Revenue (PHP)", unpaidRevenue].map(csvCell).join(","));
  lines.push(["Orders Sold", periodOrders.length].map(csvCell).join(","));
  lines.push(["Pickup Orders", pickupCount].map(csvCell).join(","));
  lines.push(["Delivery Orders", deliveryCount].map(csvCell).join(","));
  lines.push(["Maja Trays Sold", totalTrays].map(csvCell).join(","));
  lines.push("");

  lines.push(["RANK", "FLAVOR", "UNITS SOLD", "REVENUE (PHP)"].map(csvCell).join(","));
  rankedFlavors.forEach((f, idx) => {
    lines.push([idx + 1, f.name, f.qty, f.revenue].map(csvCell).join(","));
  });
  lines.push("");

  lines.push(["TOPPING", "UNITS SOLD", "REVENUE (PHP)"].map(csvCell).join(","));
  Object.values(toppingStats).forEach((t) => {
    lines.push([t.name, t.qty, t.revenue].map(csvCell).join(","));
  });
  lines.push("");

  lines.push(["DATE", "TIME", "CUSTOMER", "CONTACT", "TYPE", "STATUS", "PAYMENT", "ITEMS", "TOPPINGS", "TOTAL (PHP)"].map(csvCell).join(","));
  periodOrders.forEach((o) => {
    const itemsText = (o.items || []).map((i) => `${i.qty}x ${i.name}`).join("; ");
    const toppingsText = (o.toppings || []).join("; ");
    lines.push(
      [
        o.orderDate || "",
        formatReadableTime(o.orderTime),
        o.customerName || "",
        o.contactNumber || "",
        o.fulfillmentType || "Pickup",
        o.orderStatus || "NEW ORDER",
        o.paymentStatus || "Not Yet Paid",
        itemsText,
        toppingsText,
        getOrderTotal(o)
      ]
        .map(csvCell)
        .join(",")
    );
  });

  // Add UTF-8 BOM so Excel displays ₱ properly
  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `baguio-maja-sales-${periodLabel}-${toLocalDateStr(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  showToast(`Sales summary downloaded (${periodOrders.length} orders)`);
}

// ==================== HELPERS ====================
function updateStorageMeter() {
  if (!storageUsageText || !storageProgressFill) return;

  const ONE_GIB_BYTES = 1024 * 1024 * 1024;
  // Estimate Firestore document size: JSON payload + ~200 bytes/doc metadata & index overhead
  const encoder = new TextEncoder();
  let usedBytes = 0;
  orders.forEach((order) => {
    usedBytes += encoder.encode(JSON.stringify(order)).length + 200;
  });

  const leftBytes = Math.max(0, ONE_GIB_BYTES - usedBytes);
  const usedPct = Math.min(100, (usedBytes / ONE_GIB_BYTES) * 100);
  const freePct = Math.max(0, 100 - usedPct);

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  storageUsageText.textContent = `${formatBytes(usedBytes)} used • ${formatBytes(leftBytes)} left (${freePct.toFixed(2)}% free of 1 GB)`;
  storageProgressFill.style.width = `${Math.max(usedBytes > 0 ? 1 : 0, usedPct)}%`;
}

function renderAll() {
  renderCalendar();
  renderSelectedDayOrders();
  updateStorageMeter();
  if (activeTab === "sales") {
    renderSalesSummary();
  }
}

function sortOrdersInPlace() {
  orders.sort((a, b) => {
    const dateA = `${a.orderDate || ""} ${a.orderTime || ""}`;
    const dateB = `${b.orderDate || ""} ${b.orderTime || ""}`;
    return dateA.localeCompare(dateB);
  });
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    orders = raw ? JSON.parse(raw) : [];
    sortOrdersInPlace();
  } catch {
    orders = [];
  }
}

function saveToLocalStorage() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(orders));
  } catch (err) {
    console.error("LocalStorage save error:", err);
  }
}

function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatReadableDate(dateStr) {
  if (!dateStr) return "No date";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function formatReadableTime(timeStr) {
  if (!timeStr) return "No time";
  const [hStr, mStr] = timeStr.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const ampm = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2600);
}

// Start app
init();
