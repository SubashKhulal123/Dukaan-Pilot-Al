import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ClipboardList,
  History,
  LayoutDashboard,
  Minus,
  Package,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  X,
  LogIn,
  LogOut,
  UserPlus,
} from "lucide-react";
import "./App.css";
import DashboardAnalytics from "./components/DashboardAnalytics";
import AIOrderInbox from "./components/AIOrderInbox";

const API_BASE =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const initialForm = {
  name: "",
  sku: "",
  category: "Clothing",
  price: "",
  stock: "",
};

const initialOrderForm = {
  customerName: "",
  customerPhone: "",
  deliveryAddress: "",
  notes: "",
  items: [{ productId: "", quantity: "1" }],
};

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

async function apiRequest(path, options = {}, token) {
  const headers = new Headers(options.headers || {});

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const activeToken =
    token || sessionStorage.getItem("dp_token");

  if (activeToken) {
    headers.set("Authorization", `Bearer ${activeToken}`);
  }

  console.log("API authentication check:", {
    path,
    hasAuthorizationHeader: headers.has("Authorization"),
    hasStoredToken: Boolean(sessionStorage.getItem("dp_token")),
  });

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.message || "Something went wrong."
    );
    error.status = response.status;
    throw error;
  }

  return data;
}

function readStoredSeller() {
  try {
    return JSON.parse(sessionStorage.getItem("dp_seller") || "null");
  } catch {
    return null;
  }
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-NP", {
    style: "currency",
    currency: "NPR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-NP", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatStatus(status) {
  return String(status || "pending").replace(/-/g, " ");
}

function getNextStatus(status) {
  const transitions = {
    pending: { label: "Confirm", next: "confirmed" },
    confirmed: { label: "Process", next: "processing" },
    processing: { label: "Ship", next: "shipped" },
    shipped: { label: "Deliver", next: "delivered" },
  };

  return transitions[status] || null;
}

function App() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem("dp_token") || ""
  );
  const [seller, setSeller] = useState(readStoredSeller);

  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [authLoading, setAuthLoading] = useState(false);

  const [activePage, setActivePage] = useState("dashboard");

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);

  const [form, setForm] = useState(initialForm);
  const [orderForm, setOrderForm] = useState(initialOrderForm);

  const [showForm, setShowForm] = useState(false);
  const [showOrderForm, setShowOrderForm] = useState(false);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [orderActionId, setOrderActionId] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const logout = useCallback((message = "") => {
    sessionStorage.removeItem("dp_token");
    sessionStorage.removeItem("dp_seller");

    setToken("");
    setSeller(null);
    setProducts([]);
    setOrders([]);
    setStockMovements([]);
    setShowForm(false);
    setShowOrderForm(false);
    setForm(initialForm);
    setOrderForm(initialOrderForm);
    setActivePage("dashboard");
    setOrderActionId("");
    setError("");
    setNotice(message);
  }, []);

  // Load products belonging to the authenticated seller.
  const loadProducts = useCallback(async () => {
    if (!token) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const data = await apiRequest("/products", {}, token);
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not load products.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  // Load orders belonging to the authenticated seller.
  const loadOrders = useCallback(async () => {
    if (!token) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);

    try {
      const data = await apiRequest("/orders", {}, token);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not load orders.");
      }
    } finally {
      setOrdersLoading(false);
    }
  }, [token, logout]);

  // Load the latest recorded inventory movements.
  const loadStockMovements = useCallback(async () => {
    if (!token) {
      setStockMovements([]);
      setHistoryLoading(false);
      return;
    }

    setHistoryLoading(true);

    try {
      const data = await apiRequest(
        "/orders/stock-movements",
        {},
        token
      );

      setStockMovements(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not load stock history.");
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    if (token) {
      loadProducts();
    } else {
      setProducts([]);
      setOrders([]);
      setStockMovements([]);
      setLoading(false);
    }
  }, [token, loadProducts]);

  // Login or register.
  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthLoading(true);
    setError("");
    setNotice("");

    try {
      const endpoint =
        authMode === "register" ? "/auth/register" : "/auth/login";

      const payload =
        authMode === "register"
          ? {
              name: authForm.name.trim(),
              email: authForm.email.trim(),
              password: authForm.password,
            }
          : {
              email: authForm.email.trim(),
              password: authForm.password,
            };

      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      sessionStorage.setItem("dp_token", data.token);
      sessionStorage.setItem("dp_seller", JSON.stringify(data.seller));

      setToken(data.token);
      setSeller(data.seller);
      setAuthForm({ name: "", email: "", password: "" });
      setProducts([]);
      setOrders([]);
      setStockMovements([]);
      setActivePage("dashboard");

      setNotice(
        authMode === "register"
          ? "Account created successfully. Welcome to DukaanPilot!"
          : "Welcome back!"
      );
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  // Create a product.
  const handleProductSubmit = async (event) => {
    event.preventDefault();

    if (
      form.price.trim() === "" ||
      !Number.isFinite(Number(form.price)) ||
      Number(form.price) < 0 ||
      form.stock.trim() === "" ||
      !Number.isInteger(Number(form.stock)) ||
      Number(form.stock) < 0
    ) {
      setError(
        "Enter a valid price and a non-negative whole-number stock quantity."
      );
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const data = await apiRequest(
        "/products",
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            price: Number(form.price),
            stock: Number(form.stock),
          }),
        },
        token
      );

      setProducts((current) => [
        data,
        ...current.filter((item) => item._id !== data._id),
      ]);

      setForm(initialForm);
      setShowForm(false);
      setNotice("Product added successfully.");
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not save product.");
      }
    } finally {
      setSaving(false);
    }
  };

  const updateOrderItem = (index, changes) => {
    setOrderForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...changes } : item
      ),
    }));
  };

  // Create an order using { productId, quantity } item payloads.
  const handleOrderSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (
      !orderForm.customerName.trim() ||
      !orderForm.customerPhone.trim() ||
      !orderForm.deliveryAddress.trim()
    ) {
      setError(
        "Enter the customer's name, phone number, and delivery address."
      );
      return;
    }

    if (
      orderForm.items.length === 0 ||
      orderForm.items.length > 100 ||
      orderForm.items.some(
        (item) =>
          !item.productId ||
          !Number.isInteger(Number(item.quantity)) ||
          Number(item.quantity) < 1
      )
    ) {
      setError(
        "Choose a product and enter a valid quantity for every item."
      );
      return;
    }

    setOrderSaving(true);

    try {
      const createdOrder = await apiRequest(
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({
            customerName: orderForm.customerName.trim(),
            customerPhone: orderForm.customerPhone.trim(),
            deliveryAddress: orderForm.deliveryAddress.trim(),
            notes: orderForm.notes.trim(),
            items: orderForm.items.map((item) => ({
              productId: item.productId,
              quantity: Number(item.quantity),
            })),
          }),
        },
        token
      );

      setOrders((current) => [
        createdOrder,
        ...current.filter((order) => order._id !== createdOrder._id),
      ]);

      setOrderForm(initialOrderForm);
      setShowOrderForm(false);
      setActivePage("orders");
      setNotice("Order created successfully. Inventory has been updated.");

      await Promise.all([loadProducts(), loadStockMovements()]);
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not create the order.");
      }
    } finally {
      setOrderSaving(false);
    }
  };

  // Create an order from the AI Order Inbox.
  // The inbox converts its draft into the same payload as the regular order form.
  const handleAIOrderConfirm = async (payload) => {
    setError("");
    setNotice("");
    setOrderSaving(true);

    try {
      const createdOrder = await apiRequest(
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({
            customerName: payload.customerName.trim(),
            customerPhone: payload.customerPhone.trim(),
            deliveryAddress: payload.deliveryAddress.trim(),
            notes: (payload.notes || "").trim(),
            items: payload.items.map((item) => ({
              productId: item.productId,
              quantity: Number(item.quantity),
            })),
          }),
        },
        token
      );

      setOrders((current) => [
        createdOrder,
        ...current.filter((order) => order._id !== createdOrder._id),
      ]);

      await Promise.all([
        loadProducts(),
        loadOrders(),
        loadStockMovements(),
      ]);

      setActivePage("orders");
      setNotice(
        "Order created successfully from AI Order Inbox. Inventory has been refreshed."
      );
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not create the order.");
      }

      // Let the inbox know submission failed so it can keep the draft.
      throw err;
    } finally {
      setOrderSaving(false);
    }
  };

  // Move an order to its next permitted status.
  const updateOrderStatus = async (order, status) => {
    if (orderActionId) return;

    setError("");
    setNotice("");
    setOrderActionId(order._id);

    try {
      const data = await apiRequest(
        `/orders/${order._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
        token
      );

      if (data.order) {
        setOrders((current) =>
          current.map((item) =>
            item._id === data.order._id ? data.order : item
          )
        );
      }

      await loadOrders();
      setNotice(`Order status updated to ${status}.`);
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not update order status.");
      }
    } finally {
      setOrderActionId("");
    }
  };

  // Cancel an order only after the user confirms the action.
  const cancelOrder = async (order) => {
    if (orderActionId) return;

    if (
      order.status === "cancelled" ||
      order.status === "delivered"
    ) {
      setError(
        "This order cannot be cancelled because it is already delivered or cancelled."
      );
      return;
    }

    const confirmed = window.confirm(
      `Cancel order #${String(order._id)
        .slice(-6)
        .toUpperCase()}? Its item quantities will be returned to inventory.`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");
    setOrderActionId(order._id);

    try {
      await apiRequest(
        `/orders/${order._id}/cancel`,
        { method: "POST" },
        token
      );

      await Promise.all([
        loadOrders(),
        loadProducts(),
        loadStockMovements(),
      ]);

      setNotice("Order cancelled. Inventory has been refreshed.");
    } catch (err) {
      if (err.status === 401) {
        logout("Your session expired. Please log in again.");
      } else {
        setError(err.message || "Could not cancel the order.");
      }
    } finally {
      setOrderActionId("");
    }
  };

  const openDashboard = () => {
    setActivePage("dashboard");
    setError("");
    setNotice("");
  };

  const openProducts = () => {
    setActivePage("products");
    setError("");
    setNotice("");
  };

  const openOrders = () => {
    setActivePage("orders");
    setError("");
    setNotice("");
    loadOrders();
  };

  const openStockHistory = () => {
    setActivePage("stock-history");
    setError("");
    setNotice("");
    loadStockMovements();
  };

  const openAIOrderInbox = () => {
    setActivePage("ai-inbox");
    setError("");
    setNotice("");
    loadProducts();
  };

  const filteredProducts = products.filter((product) =>
    `${product.name} ${product.sku} ${product.category || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const totalUnits = products.reduce(
    (sum, product) => sum + Number(product.stock || 0),
    0
  );

  const inventoryValue = products.reduce(
    (sum, product) =>
      sum + Number(product.price || 0) * Number(product.stock || 0),
    0
  );

  const lowStock = products.filter(
    (product) => Number(product.stock) <= 5
  ).length;

  const estimatedOrderTotal = orderForm.items.reduce((total, item) => {
    const product = products.find(
      (entry) => entry._id === item.productId
    );
    const quantity = Number(item.quantity);

    if (!product || !Number.isInteger(quantity) || quantity < 1) {
      return total;
    }

    return total + Number(product.price || 0) * quantity;
  }, 0);

  const pageTitle =
    activePage === "orders"
      ? "Orders"
      : activePage === "products"
        ? "Products"
        : activePage === "stock-history"
          ? "Stock History"
          : activePage === "ai-inbox"
            ? "AI Order Inbox"
            : "Dashboard";

  // Authentication screen.
  if (!token) {
    return (
      <div className="auth-page">
        <section className="auth-card">
          <a className="brand auth-brand" href="#">
            <span className="brand-mark">
              <ShoppingBag size={23} />
            </span>
            <span>
              Dukaan<span className="brand-accent">Pilot</span>
              <small>BUSINESS OS</small>
            </span>
          </a>

          <div className="auth-heading">
            <div className="eyebrow">
              <Sparkles size={14} /> YOUR BUSINESS, ORGANIZED
            </div>

            <h1>
              {authMode === "login"
                ? "Welcome back."
                : "Create your account."}
            </h1>

            <p>
              {authMode === "login"
                ? "Log in to manage your store and inventory."
                : "Start organizing your products with DukaanPilot AI."}
            </p>
          </div>

          {error && (
            <div className="alert error-alert" role="alert">
              {error}
            </div>
          )}

          {notice && (
            <div className="alert success-alert" role="status">
              {notice}
            </div>
          )}

          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {authMode === "register" && (
              <label>
                Your name
                <input
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={authForm.name}
                  onChange={(event) =>
                    setAuthForm({
                      ...authForm,
                      name: event.target.value,
                    })
                  }
                  placeholder="e.g. Samir Sharma"
                />
              </label>
            )}

            <label>
              Email address
              <input
                required
                type="email"
                autoComplete="email"
                value={authForm.email}
                onChange={(event) =>
                  setAuthForm({
                    ...authForm,
                    email: event.target.value,
                  })
                }
                placeholder="you@example.com"
              />
            </label>

            <label>
              Password
              <input
                required
                type="password"
                minLength={8}
                maxLength={72}
                autoComplete={
                  authMode === "login"
                    ? "current-password"
                    : "new-password"
                }
                value={authForm.password}
                onChange={(event) =>
                  setAuthForm({
                    ...authForm,
                    password: event.target.value,
                  })
                }
                placeholder="At least 8 characters"
              />
            </label>

            <button
              className="primary-button auth-submit"
              type="submit"
              disabled={authLoading}
            >
              {authMode === "login" ? (
                <LogIn size={18} />
              ) : (
                <UserPlus size={18} />
              )}

              {authLoading
                ? "Please wait..."
                : authMode === "login"
                  ? "Log in"
                  : "Create account"}
            </button>
          </form>

          <div className="auth-switch">
            {authMode === "login"
              ? "Don't have an account?"
              : "Already have an account?"}

            <button
              type="button"
              className="text-button"
              onClick={() => {
                setAuthMode(
                  authMode === "login" ? "register" : "login"
                );
                setError("");
                setNotice("");
              }}
            >
              {authMode === "login" ? "Register" : "Log in"}
            </button>
          </div>

          <p className="auth-footnote">
            DukaanPilot AI · Built for growing businesses
          </p>
        </section>
      </div>
    );
  }

  // Authenticated dashboard.
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            openDashboard();
          }}
        >
          <span className="brand-mark">
            <ShoppingBag size={23} />
          </span>

          <span>
            Dukaan<span className="brand-accent">Pilot</span>
            <small>BUSINESS OS</small>
          </span>
        </a>

        <div className="workspace-label">WORKSPACE</div>

        <button
          type="button"
          className={`nav-item ${
            activePage === "dashboard" ? "active" : ""
          }`}
          onClick={openDashboard}
        >
          <LayoutDashboard size={18} />
          Dashboard
        </button>

        <button
          type="button"
          className={`nav-item ${
            activePage === "products" ? "active" : ""
          }`}
          onClick={openProducts}
        >
          <Package size={18} />
          Products
          <span className="nav-count">{products.length}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${
            activePage === "orders" ? "active" : ""
          }`}
          onClick={openOrders}
        >
          <ShoppingBag size={18} />
          Orders
          <span className="nav-count">{orders.length}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${
            activePage === "stock-history" ? "active" : ""
          }`}
          onClick={openStockHistory}
        >
          <History size={18} />
          Stock History
        </button>

        {/* AI Order Inbox navigation */}
        <button
          type="button"
          className={`nav-item ${
            activePage === "ai-inbox" ? "active" : ""
          }`}
          onClick={openAIOrderInbox}
        >
          <Sparkles size={18} />
          AI Order Inbox
        </button>

        <div className="sidebar-bottom">
          <div className="online-dot" />
          Local development
          <small>More features coming soon</small>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> <strong>{pageTitle}</strong>
          </div>

          <div className="profile">
            <div className="avatar">
              {(seller?.name || "DP").slice(0, 2).toUpperCase()}
            </div>

            <div className="profile-details">
              <strong>{seller?.name || "Store owner"}</strong>
              <small>{seller?.email || "Signed in"}</small>
            </div>

            <button
              type="button"
              className="icon-button logout-button"
              onClick={() =>
                logout("You have logged out successfully.")
              }
              aria-label="Log out"
              title="Log out"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <section className="page-content">
          {error && (
            <div className="alert error-alert" role="alert">
              <span>{error}</span>

              <button
                type="button"
                onClick={() => {
                  if (activePage === "orders") {
                    loadOrders();
                  } else if (activePage === "stock-history") {
                    loadStockMovements();
                  } else {
                    loadProducts();
                  }
                }}
                className="text-button"
                disabled={
                  loading || ordersLoading || historyLoading
                }
              >
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}

          {notice && (
            <div className="alert success-alert" role="status">
              <span>{notice}</span>
              <button
                type="button"
                className="text-button"
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Dashboard page */}
          {activePage === "dashboard" && (
            <>
              <DashboardAnalytics
                products={products}
                orders={orders}
                onNavigate={(page) => {
                  setActivePage(page);
                  setError("");
                  setNotice("");

                  if (page === "orders") {
                    loadOrders();
                  } else if (page === "stock-history") {
                    loadStockMovements();
                  } else if (page === "products") {
                    loadProducts();
                  } else if (page === "ai-inbox") {
                    loadProducts();
                  }
                }}
              />

              <footer className="footer">
                <span>
                  DukaanPilot AI{" "}
                  <span className="footer-dot">•</span> Built for growing
                  businesses
                </span>

                <span>
                  Inventory MVP <span className="footer-dot">•</span> v0.4.0
                </span>
              </footer>
            </>
          )}

          {/* Products page */}
          {activePage === "products" && (
            <>
              <div className="welcome-row">
                <div>
                  <div className="eyebrow">
                    <Package size={14} /> PRODUCT MANAGEMENT
                  </div>

                  <h1>Your products.</h1>

                  <p>Search and monitor your store inventory.</p>
                </div>

                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setShowForm(true);
                  }}
                >
                  <Plus size={18} /> Add product
                </button>
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Product inventory</h2>
                    <p>Manage and monitor your products.</p>
                  </div>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={loadProducts}
                    disabled={loading}
                  >
                    <RefreshCw size={15} /> Refresh
                  </button>
                </div>

                <ProductTable
                  products={filteredProducts}
                  loading={loading}
                  search={search}
                  onSearchChange={setSearch}
                />
              </section>

              <footer className="footer">
                <span>DukaanPilot AI · Product management</span>
                <span>{products.length} products</span>
              </footer>
            </>
          )}

          {/* Orders page */}
          {activePage === "orders" && (
            <>
              <div className="welcome-row">
                <div>
                  <div className="eyebrow">
                    <ClipboardList size={14} /> ORDER MANAGEMENT
                  </div>

                  <h1>Your orders.</h1>

                  <p>
                    Track customer orders and products sold by your store.
                  </p>
                </div>

                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setShowOrderForm(true);
                  }}
                >
                  <Plus size={18} /> Create order
                </button>
              </div>

              <div className="stats-grid order-stats-grid">
                <StatCard
                  title="Total orders"
                  value={orders.length}
                  note="All recorded orders"
                  icon={<ShoppingBag />}
                  trend={<Activity />}
                />

                <StatCard
                  title="Pending orders"
                  value={
                    orders.filter((order) => order.status === "pending")
                      .length
                  }
                  note="Awaiting confirmation"
                  icon={<ClipboardList />}
                  trend={<Activity />}
                />

                <StatCard
                  title="Delivered orders"
                  value={
                    orders.filter((order) => order.status === "delivered")
                      .length
                  }
                  note="Successfully delivered"
                  icon={<ArrowUpRight />}
                  trend={<ArrowUpRight />}
                />

                <StatCard
                  title="Order revenue"
                  value={formatMoney(
                    orders
                      .filter((order) => order.status !== "cancelled")
                      .reduce(
                        (sum, order) => sum + Number(order.total || 0),
                        0
                      )
                  )}
                  note="Non-cancelled order totals"
                  icon={<Activity />}
                  trend={<ArrowUpRight />}
                />
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>All orders</h2>
                    <p>Orders belonging to your account.</p>
                  </div>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={loadOrders}
                    disabled={ordersLoading}
                  >
                    <RefreshCw size={15} /> Refresh
                  </button>
                </div>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>ORDER</th>
                        <th>CUSTOMER</th>
                        <th>ITEMS</th>
                        <th>TOTAL</th>
                        <th>DATE</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>

                    <tbody>
                      {ordersLoading ? (
                        <tr>
                          <td colSpan={7} className="empty-state">
                            Loading orders...
                          </td>
                        </tr>
                      ) : orders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="empty-state">
                            <ShoppingBag size={30} />
                            <strong>No orders yet</strong>
                            <span>
                              Create your first order to see it here.
                            </span>
                          </td>
                        </tr>
                      ) : (
                        orders.map((order) => {
                          const nextStatus = getNextStatus(order.status);
                          const isWorking = orderActionId === order._id;
                          const isFinal =
                            order.status === "delivered" ||
                            order.status === "cancelled";

                          return (
                            <tr key={order._id}>
                              <td className="muted-cell">
                                #
                                {String(order._id || "")
                                  .slice(-6)
                                  .toUpperCase()}
                              </td>

                              <td>
                                <strong>{order.customerName}</strong>
                                <div className="order-subtext">
                                  {order.customerPhone}
                                </div>
                              </td>

                              <td className="order-items-cell">
                                {(order.items || [])
                                  .map(
                                    (item) =>
                                      `${item.name} × ${item.quantity}`
                                  )
                                  .join(", ")}
                              </td>

                              <td className="price-cell">
                                {formatMoney(order.total)}
                              </td>

                              <td>{formatDate(order.createdAt)}</td>

                              <td>
                                <span
                                  className={`order-status status-${order.status || "pending"}`}
                                >
                                  {formatStatus(order.status)}
                                </span>
                              </td>

                              <td>
                                <div className="order-actions">
                                  {!isFinal && nextStatus && (
                                    <button
                                      type="button"
                                      className="small-action-button"
                                      disabled={
                                        Boolean(orderActionId) || isWorking
                                      }
                                      onClick={() =>
                                        updateOrderStatus(
                                          order,
                                          nextStatus.next
                                        )
                                      }
                                    >
                                      {isWorking
                                        ? "Working..."
                                        : nextStatus.label}
                                    </button>
                                  )}

                                  {!isFinal && (
                                    <button
                                      type="button"
                                      className="small-action-button danger-action"
                                      disabled={
                                        Boolean(orderActionId) || isWorking
                                      }
                                      onClick={() => cancelOrder(order)}
                                    >
                                      {isWorking ? "Working..." : "Cancel"}
                                    </button>
                                  )}

                                  {isFinal && (
                                    <span className="muted-cell">
                                      No actions
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className="footer">
                <span>DukaanPilot AI · Order management</span>
                <span>{orders.length} orders</span>
              </footer>
            </>
          )}

          {/* Stock history page */}
          {activePage === "stock-history" && (
            <>
              <div className="welcome-row">
                <div>
                  <div className="eyebrow">
                    <History size={14} /> INVENTORY AUDIT
                  </div>

                  <h1>Stock history.</h1>

                  <p>
                    Review recorded inventory changes and their associated
                    orders.
                  </p>
                </div>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={loadStockMovements}
                  disabled={historyLoading}
                >
                  <RefreshCw size={15} /> Refresh
                </button>
              </div>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Stock movements</h2>
                    <p>
                      The latest 200 recorded stock changes for your store.
                    </p>
                  </div>

                  <span className="result-count">
                    {stockMovements.length} records
                  </span>
                </div>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>DATE</th>
                        <th>PRODUCT</th>
                        <th>SKU</th>
                        <th>TYPE</th>
                        <th>CHANGE</th>
                        <th>BEFORE</th>
                        <th>AFTER</th>
                        <th>REASON</th>
                      </tr>
                    </thead>

                    <tbody>
                      {historyLoading ? (
                        <tr>
                          <td colSpan={8} className="empty-state">
                            Loading stock history...
                          </td>
                        </tr>
                      ) : stockMovements.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="empty-state">
                            <History size={30} />
                            <strong>No stock movements yet</strong>
                            <span>
                              Recorded stock changes will appear here.
                            </span>
                          </td>
                        </tr>
                      ) : (
                        stockMovements.map((movement) => (
                          <tr key={movement._id}>
                            <td>{formatDate(movement.createdAt)}</td>

                            <td>
                              <strong>
                                {movement.product?.name ||
                                  "Product unavailable"}
                              </strong>
                            </td>

                            <td className="muted-cell">
                              {movement.product?.sku || "—"}
                            </td>

                            <td>
                              <span
                                className={`order-status ${
                                  movement.type === "order_cancelled"
                                    ? "status-delivered"
                                    : movement.type === "order_created"
                                      ? "status-processing"
                                      : "status-pending"
                                }`}
                              >
                                {String(movement.type || "unknown").replace(
                                  /_/g,
                                  " "
                                )}
                              </span>
                            </td>

                            <td
                              className={
                                Number(movement.quantityChange) < 0
                                  ? "stock-change-negative"
                                  : "stock-change-positive"
                              }
                            >
                              {Number(movement.quantityChange) > 0
                                ? "+"
                                : ""}
                              {movement.quantityChange}
                            </td>

                            <td>{movement.quantityBefore}</td>
                            <td>{movement.quantityAfter}</td>
                            <td>{movement.reason || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className="footer">
                <span>DukaanPilot AI · Stock audit</span>
                <span>{stockMovements.length} records loaded</span>
              </footer>
            </>
          )}

          {/* AI Order Inbox page */}
          {activePage === "ai-inbox" && (
            <>
              <AIOrderInbox
                products={products}
                onConfirm={handleAIOrderConfirm}
                confirming={orderSaving}
              />

              <footer className="footer">
                <span>DukaanPilot AI · AI Order Inbox</span>
                <span>
                  {products.length} inventory products available
                </span>
              </footer>
            </>
          )}
        </section>
      </main>

      {/* Add product modal */}
      {showForm && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowForm(false);
            }
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="product-form-title">Add a product</h2>
                <p>Enter the details for your inventory.</p>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleProductSubmit}>
              <label>
                Product name
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="e.g. Classic Black Hoodie"
                />
              </label>

              <label>
                SKU
                <input
                  required
                  maxLength={80}
                  value={form.sku}
                  onChange={(event) =>
                    setForm({ ...form, sku: event.target.value })
                  }
                  placeholder="e.g. HD-BLK-001"
                />
              </label>

              <label>
                Category
                <select
                  value={form.category}
                  onChange={(event) =>
                    setForm({ ...form, category: event.target.value })
                  }
                >
                  <option>Clothing</option>
                  <option>Accessories</option>
                  <option>Electronics</option>
                  <option>Beauty</option>
                  <option>Home</option>
                  <option>Other</option>
                </select>
              </label>

              <div className="form-grid">
                <label>
                  Price (NPR)
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(event) =>
                      setForm({ ...form, price: event.target.value })
                    }
                    placeholder="1500"
                  />
                </label>

                <label>
                  Stock quantity
                  <input
                    type="number"
                    required
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={(event) =>
                      setForm({ ...form, stock: event.target.value })
                    }
                    placeholder="20"
                  />
                </label>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  className="primary-button"
                  type="submit"
                  disabled={saving}
                >
                  <Plus size={17} />
                  {saving ? "Saving..." : "Save product"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Create order modal */}
      {showOrderForm && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !orderSaving
            ) {
              setShowOrderForm(false);
            }
          }}
        >
          <section
            className="modal order-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-form-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="order-form-title">Create an order</h2>
                <p>Enter customer details and choose products.</p>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={() => setShowOrderForm(false)}
                disabled={orderSaving}
                aria-label="Close order form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleOrderSubmit}>
              <label>
                Customer name
                <input
                  required
                  maxLength={120}
                  value={orderForm.customerName}
                  onChange={(event) =>
                    setOrderForm({
                      ...orderForm,
                      customerName: event.target.value,
                    })
                  }
                  placeholder="Customer's full name"
                />
              </label>

              <label>
                Phone number
                <input
                  required
                  maxLength={30}
                  value={orderForm.customerPhone}
                  onChange={(event) =>
                    setOrderForm({
                      ...orderForm,
                      customerPhone: event.target.value,
                    })
                  }
                  placeholder="98XXXXXXXX"
                />
              </label>

              <label>
                Delivery address
                <textarea
                  required
                  maxLength={500}
                  rows={2}
                  value={orderForm.deliveryAddress}
                  onChange={(event) =>
                    setOrderForm({
                      ...orderForm,
                      deliveryAddress: event.target.value,
                    })
                  }
                  placeholder="Street, area, city"
                />
              </label>

              <div className="order-line-heading">
                <strong>Order items</strong>

                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    setOrderForm((current) => ({
                      ...current,
                      items: [
                        ...current.items,
                        { productId: "", quantity: "1" },
                      ],
                    }))
                  }
                  disabled={
                    orderSaving || orderForm.items.length >= 100
                  }
                >
                  <PlusCircle size={15} /> Add item
                </button>
              </div>

              {orderForm.items.map((item, index) => {
                const selectedProduct = products.find(
                  (product) => product._id === item.productId
                );

                return (
                  <div className="order-line" key={index}>
                    <label>
                      Product
                      <select
                        required
                        value={item.productId}
                        onChange={(event) =>
                          updateOrderItem(index, {
                            productId: event.target.value,
                          })
                        }
                      >
                        <option value="">Select a product</option>

                        {products.map((product) => (
                          <option
                            key={product._id}
                            value={product._id}
                            disabled={
                              Number(product.stock) <= 0 &&
                              product._id !== item.productId
                            }
                          >
                            {product.name} — {formatMoney(product.price)}{" "}
                            (stock: {product.stock})
                          </option>
                        ))}
                      </select>

                      {selectedProduct && (
                        <span className="order-line-price">
                          Unit price: {formatMoney(selectedProduct.price)}
                        </span>
                      )}
                    </label>

                    <div className="quantity-field">
                      <label>
                        Quantity
                        <input
                          type="number"
                          required
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(event) =>
                            updateOrderItem(index, {
                              quantity: event.target.value,
                            })
                          }
                        />
                      </label>

                      {orderForm.items.length > 1 && (
                        <button
                          type="button"
                          className="icon-button remove-item-button"
                          aria-label={`Remove item ${index + 1}`}
                          disabled={orderSaving}
                          onClick={() =>
                            setOrderForm((current) => ({
                              ...current,
                              items: current.items.filter(
                                (_, itemIndex) => itemIndex !== index
                              ),
                            }))
                          }
                        >
                          <Minus size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <label>
                Notes (optional)
                <textarea
                  maxLength={1000}
                  rows={2}
                  value={orderForm.notes}
                  onChange={(event) =>
                    setOrderForm({
                      ...orderForm,
                      notes: event.target.value,
                    })
                  }
                  placeholder="Delivery instructions or other notes"
                />
              </label>

              <div className="order-total">
                <span>Estimated total</span>
                <strong>{formatMoney(estimatedOrderTotal)}</strong>
              </div>

              <p className="order-disclaimer">
                The server validates product ownership and available stock
                when you submit the order.
              </p>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowOrderForm(false)}
                  disabled={orderSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={orderSaving || products.length === 0}
                >
                  <ShoppingBag size={17} />
                  {orderSaving ? "Creating order..." : "Create order"}
                </button>
              </div>

              {products.length === 0 && (
                <p className="order-disclaimer">
                  Add a product to your inventory before creating an order.
                </p>
              )}
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function ProductTable({
  products,
  loading,
  search,
  onSearchChange,
}) {
  return (
    <>
      <div className="table-toolbar">
        <div className="search-box">
          <Search size={17} />

          <input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search products, SKU, category..."
          />
        </div>

        <span className="result-count">
          {products.length} products
        </span>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th>SKU</th>
              <th>CATEGORY</th>
              <th>PRICE</th>
              <th>STOCK</th>
              <th>STATUS</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  Loading products...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  <Package size={30} />

                  <strong>
                    {search
                      ? "No matching products"
                      : "Your inventory is empty"}
                  </strong>

                  <span>
                    {search
                      ? "Try a different search."
                      : "Add your first product to get started."}
                  </span>
                </td>
              </tr>
            ) : (
              products.map((product) => {
                const stock = Number(product.stock || 0);

                return (
                  <tr key={product._id}>
                    <td>
                      <div className="product-name">
                        <div className="product-icon">
                          <Package size={17} />
                        </div>

                        <strong>{product.name}</strong>
                      </div>
                    </td>

                    <td className="muted-cell">{product.sku}</td>

                    <td>{product.category || "Uncategorized"}</td>

                    <td className="price-cell">
                      {formatMoney(product.price)}
                    </td>

                    <td>{stock}</td>

                    <td>
                      <span
                        className={`status ${
                          stock === 0
                            ? "out"
                            : stock <= 5
                              ? "low"
                              : "in"
                        }`}
                      >
                        {stock === 0
                          ? "Out of stock"
                          : stock <= 5
                            ? "Low stock"
                            : "In stock"}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function StatCard({ title, value, note, icon, trend, warning }) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span>{title}</span>

        <div className={`stat-icon ${warning ? "warning" : ""}`}>
          {icon}
        </div>
      </div>

      <div className="stat-value">{value}</div>

      <div className="stat-note">
        <span className={`stat-trend ${warning ? "warning-text" : ""}`}>
          {trend}
        </span>

        {note}
      </div>
    </article>
  );
}

export default App;
