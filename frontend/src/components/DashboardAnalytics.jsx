import { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  History,
  CircleDollarSign,
  Trophy,
} from "lucide-react";
import "./DashboardAnalytics.css";
import "./DashboardAnalytics.extra.css";

const CURRENCY = "Rs.";

function money(value) {
  const amount = Number(value) || 0;
  return `${CURRENCY} ${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function normalizeStatus(status) {
  const value = String(status || "pending")
    .toLowerCase()
    .trim()
    .replaceAll("_", " ")
    .replaceAll("-", " ");
  return value === "canceled" ? "cancelled" : value;
}

function statusLabel(status) {
  const normalized = normalizeStatus(status);
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function getOrderTotal(order) {
  return Number(order?.total) || 0;
}

function isCancelled(order) {
  return normalizeStatus(order?.status) === "cancelled";
}

function isDelivered(order) {
  return normalizeStatus(order?.status) === "delivered";
}

function isValidDate(value) {
  if (!value) return false;
  return !Number.isNaN(new Date(value).getTime());
}

function MetricCard({ title, value, description, icon: Icon, tone = "green" }) {
  return (
    <article className={`analytics-metric metric-${tone}`}>
      <div className="metric-top">
        <span className="metric-title">{title}</span>
        <span className="metric-icon"><Icon size={20} /></span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-bottom"><span>{description}</span></div>
    </article>
  );
}

function SalesChart({ orders }) {
  const salesData = useMemo(() => {
    const today = new Date();

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setHours(0, 0, 0, 0);
      date.setDate(today.getDate() - (6 - index));

      const nextDate = new Date(date);
      nextDate.setDate(date.getDate() + 1);

      // The Order schema has no payment field. Show delivered order value,
      // not verified/collected revenue.
      const deliveredOrderValue = orders.reduce((sum, order) => {
        if (!isDelivered(order) || !isValidDate(order.createdAt)) return sum;
        const orderDate = new Date(order.createdAt);
        return orderDate >= date && orderDate < nextDate
          ? sum + getOrderTotal(order)
          : sum;
      }, 0);

      return {
        date,
        label: date.toLocaleDateString("en-IN", { weekday: "short" }),
        sales: deliveredOrderValue,
      };
    });
  }, [orders]);

  const maxSales = Math.max(...salesData.map((day) => day.sales), 0);
  const chartMax = maxSales > 0 ? maxSales * 1.15 : 100;
  const points = salesData
    .map((day, index) => `${24 + index * 52},${126 - (day.sales / chartMax) * 96}`)
    .join(" ");
  const areaPoints = `24,126 ${points} 336,126`;
  const totalSales = salesData.reduce((sum, day) => sum + day.sales, 0);

  return (
    <section className="analytics-panel sales-panel">
      <div className="panel-heading">
        <div>
          <h3>Delivered order value</h3>
          <p>Value of orders marked delivered over the last 7 days</p>
        </div>
        <span className="panel-heading-icon"><TrendingUp size={19} /></span>
      </div>

      <div className="sales-total">
        <strong>{money(totalSales)}</strong>
        <span>Delivered order value · not payment-verified revenue</span>
      </div>

      <div className="sales-chart">
        <div className="chart-y-labels" aria-hidden="true">
          <span>{money(chartMax)}</span>
          <span>{money(chartMax / 2)}</span>
          <span>{money(0)}</span>
        </div>
        <svg
          className="sales-chart-svg"
          viewBox="0 0 360 145"
          role="img"
          aria-label="Daily value of delivered orders for the last seven days"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="sales-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[30, 78, 126].map((y) => (
            <line
              key={y}
              x1="24"
              y1={y}
              x2="336"
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.12"
              strokeDasharray="4 5"
            />
          ))}
          <polygon points={areaPoints} fill="url(#sales-gradient)" />
          <polyline
            points={points}
            fill="none"
            stroke="#16a34a"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {salesData.map((day, index) => (
            <circle
              key={day.date.toISOString()}
              cx={24 + index * 52}
              cy={126 - (day.sales / chartMax) * 96}
              r="4"
              fill="#16a34a"
              stroke="white"
              strokeWidth="2"
            />
          ))}
        </svg>
      </div>
      <div className="chart-x-labels">
        {salesData.map((day) => <span key={day.date.toISOString()}>{day.label}</span>)}
      </div>
    </section>
  );
}

function OrderStatusPanel({ orders }) {
  const statuses = [
    { key: "pending", label: "Pending", color: "#d97706" },
    { key: "confirmed", label: "Confirmed", color: "#2563eb" },
    { key: "processing", label: "Processing", color: "#7c3aed" },
    { key: "shipped", label: "Shipped", color: "#0891b2" },
    { key: "delivered", label: "Delivered", color: "#16a34a" },
    { key: "cancelled", label: "Cancelled", color: "#dc2626" },
  ];
  const counts = statuses.map((status) => ({
    ...status,
    count: orders.filter((order) => normalizeStatus(order.status) === status.key).length,
  }));

  return (
    <section className="analytics-panel status-panel">
      <div className="panel-heading">
        <div><h3>Order status</h3><p>Track your order pipeline</p></div>
        <ClipboardList size={20} />
      </div>
      <div className="status-summary">
        <strong>{orders.length}</strong><span>Total orders</span>
      </div>
      <div className="status-list">
        {counts.map((status) => {
          const percentage = orders.length ? (status.count / orders.length) * 100 : 0;
          return (
            <div className="status-item" key={status.key}>
              <div className="status-item-top">
                <span className="status-name">
                  <span className="status-dot" style={{ backgroundColor: status.color }} />
                  {status.label}
                </span>
                <strong>{status.count}</strong>
              </div>
              <div className="status-progress">
                <span style={{ width: `${percentage}%`, backgroundColor: status.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function InventoryAlerts({ products, onNavigate }) {
  const lowStockProducts = products.filter((product) => {
    const stock = Number(product.stock) || 0;
    return stock > 0 && stock <= 5;
  });
  const outOfStockProducts = products.filter((product) => (Number(product.stock) || 0) <= 0);

  return (
    <section className="analytics-panel inventory-alerts-panel">
      <div className="panel-heading">
        <div><h3>Inventory alerts</h3><p>Products that may need your attention</p></div>
        <AlertTriangle size={20} />
      </div>
      {outOfStockProducts.length === 0 && lowStockProducts.length === 0 ? (
        <div className="empty-state">
          <Boxes size={30} /><strong>Inventory looks good</strong>
          <p>No low-stock or out-of-stock products right now.</p>
        </div>
      ) : (
        <div className="inventory-alert-list">
          {outOfStockProducts.length > 0 && (
            <div className="inventory-alert-row alert-danger">
              <span className="alert-icon"><AlertTriangle size={18} /></span>
              <div className="alert-copy">
                <strong>Out of stock</strong>
                <span>{outOfStockProducts.length} product{outOfStockProducts.length === 1 ? "" : "s"} need restocking</span>
              </div>
              <span className="alert-count">{outOfStockProducts.length}</span>
            </div>
          )}
          {lowStockProducts.length > 0 && (
            <div className="inventory-alert-row alert-warning">
              <span className="alert-icon"><Package size={18} /></span>
              <div className="alert-copy">
                <strong>Low stock</strong>
                <span>{lowStockProducts.length} product{lowStockProducts.length === 1 ? "" : "s"} have 5 or fewer units</span>
              </div>
              <span className="alert-count">{lowStockProducts.length}</span>
            </div>
          )}
          <div className="alert-product-list">
            {[...outOfStockProducts, ...lowStockProducts].slice(0, 4).map((product) => (
              <div className="alert-product" key={product._id || product.name}>
                <span>{product.name || "Unnamed product"}</span>
                <strong>{Number(product.stock) || 0} units</strong>
              </div>
            ))}
          </div>
        </div>
      )}
      <button type="button" className="analytics-text-button" onClick={() => onNavigate("products")}>
        Manage inventory <span aria-hidden="true">→</span>
      </button>
    </section>
  );
}

function RecentOrders({ orders, onNavigate }) {
  const recentOrders = [...orders]
    .sort((a, b) => {
      const dateA = isValidDate(a.createdAt) ? new Date(a.createdAt).getTime() : 0;
      const dateB = isValidDate(b.createdAt) ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 5);

  return (
    <section className="analytics-panel recent-orders-panel">
      <div className="panel-heading">
        <div><h3>Recent orders</h3><p>Your latest customer orders</p></div>
        <button className="analytics-text-button" type="button" onClick={() => onNavigate("orders")}>
          View all <span aria-hidden="true">→</span>
        </button>
      </div>
      {recentOrders.length === 0 ? (
        <div className="empty-state">
          <ShoppingBag size={30} /><strong>No orders yet</strong>
          <p>Your latest orders will appear here.</p>
        </div>
      ) : (
        <div className="recent-orders-table-wrap">
          <table className="recent-orders-table">
            <thead><tr><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {recentOrders.map((order, index) => {
                const status = normalizeStatus(order.status);
                return (
                  <tr key={order._id || `${order.customerName || "customer"}-${index}`}>
                    <td>
                      <div className="recent-customer">
                        <span className="customer-avatar">
                          {(order.customerName || "C").trim().charAt(0).toUpperCase()}
                        </span>
                        <span>{order.customerName || "Customer"}</span>
                      </div>
                    </td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td className="order-amount">{money(getOrderTotal(order))}</td>
                    <td><span className={`order-status-badge status-${status.replace(/\s+/g, "-")}`}>{statusLabel(status)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TopProducts({ orders }) {
  const topProducts = useMemo(() => {
    const productMap = new Map();

    orders.forEach((order) => {
      // Cancelled orders should not count toward best-selling products.
      if (isCancelled(order) || !Array.isArray(order.items)) return;
      order.items.forEach((item) => {
        const key = String(item.sku || item.product || item.name || "unknown");
        const existing = productMap.get(key) || {
          key,
          name: item.name || "Unnamed product",
          sku: item.sku || "—",
          quantity: 0,
          orderValue: 0,
        };
        const quantity = Math.max(0, Number(item.quantity) || 0);
        existing.quantity += quantity;
        existing.orderValue += quantity * (Number(item.unitPrice) || 0);
        productMap.set(key, existing);
      });
    });

    return [...productMap.values()]
      .sort((a, b) => b.quantity - a.quantity || b.orderValue - a.orderValue)
      .slice(0, 5);
  }, [orders]);

  return (
    <section className="analytics-panel top-products-panel">
      <div className="panel-heading">
        <div><h3>Top products</h3><p>Most units on non-cancelled orders</p></div>
        <Trophy size={20} />
      </div>
      {topProducts.length === 0 ? (
        <div className="empty-state">
          <Package size={30} /><strong>No product sales data yet</strong>
          <p>Product rankings will appear when orders contain item details.</p>
        </div>
      ) : (
        <div className="top-products-list">
          {topProducts.map((product, index) => (
            <div className="top-product-row" key={product.key}>
              <span className="top-product-rank">{index + 1}</span>
              <div className="top-product-copy">
                <strong>{product.name}</strong>
                <span>SKU: {product.sku}</span>
              </div>
              <div className="top-product-stats">
                <strong>{product.quantity} units</strong>
                <span>{money(product.orderValue)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="analytics-footnote">
        Based on order items, excluding cancelled orders; not a payment report.
      </p>
    </section>
  );
}

export default function DashboardAnalytics({
  products = [],
  orders = [],
  onNavigate = () => {},
}) {
  const safeProducts = Array.isArray(products) ? products : [];
  const safeOrders = Array.isArray(orders) ? orders : [];

  const metrics = useMemo(() => {
    const totalProducts = safeProducts.length;
    const totalUnits = safeProducts.reduce((sum, product) => sum + (Number(product.stock) || 0), 0);
    const inventoryValue = safeProducts.reduce(
      (sum, product) => sum + (Number(product.price) || 0) * (Number(product.stock) || 0),
      0
    );
    const nonCancelledOrders = safeOrders.filter((order) => !isCancelled(order));
    const nonCancelledOrderValue = nonCancelledOrders.reduce((sum, order) => sum + getOrderTotal(order), 0);
    const deliveredOrders = safeOrders.filter(isDelivered);
    const deliveredOrderValue = deliveredOrders.reduce((sum, order) => sum + getOrderTotal(order), 0);
    const activeOrders = safeOrders.filter((order) =>
      ["pending", "confirmed", "processing"].includes(normalizeStatus(order.status))
    ).length;
    const lowStockCount = safeProducts.filter((product) => {
      const stock = Number(product.stock) || 0;
      return stock > 0 && stock <= 5;
    }).length;
    const outOfStockCount = safeProducts.filter((product) => (Number(product.stock) || 0) <= 0).length;

    const today = new Date();
    const todayStart = new Date(today);
    todayStart.setHours(0, 0, 0, 0);
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const todayDeliveredValue = deliveredOrders.reduce((sum, order) => {
      if (!isValidDate(order.createdAt)) return sum;
      const date = new Date(order.createdAt);
      return date >= todayStart && date < tomorrow ? sum + getOrderTotal(order) : sum;
    }, 0);

    return {
      totalProducts,
      totalUnits,
      inventoryValue,
      nonCancelledOrderValue,
      deliveredOrderValue,
      deliveredOrderCount: deliveredOrders.length,
      activeOrders,
      totalOrders: safeOrders.length,
      lowStockCount,
      outOfStockCount,
      todayDeliveredValue,
    };
  }, [safeProducts, safeOrders]);

  return (
    <div className="dashboard-analytics">
      <section className="analytics-welcome">
        <div className="analytics-welcome-copy">
          <span className="analytics-eyebrow"><Activity size={15} /> BUSINESS OVERVIEW</span>
          <h2>Your business at a glance</h2>
          <p>Monitor order activity, manage inventory, and keep track of your business from one place.</p>
        </div>
        <div className="analytics-welcome-actions">
          <button type="button" className="analytics-secondary-button" onClick={() => onNavigate("products")}>
            <Plus size={17} /> Add product
          </button>
          <button type="button" className="analytics-primary-button" onClick={() => onNavigate("orders")}>
            <ClipboardList size={17} /> View orders
          </button>
        </div>
      </section>

      <section className="analytics-metrics-grid">
        <MetricCard title="Total products" value={metrics.totalProducts.toLocaleString("en-IN")} description="Products in your catalog" icon={Package} tone="green" />
        <MetricCard title="Stock units" value={metrics.totalUnits.toLocaleString("en-IN")} description="Units currently recorded" icon={Boxes} tone="blue" />
        <MetricCard title="Non-cancelled order value" value={money(metrics.nonCancelledOrderValue)} description="Excludes cancelled orders; not verified revenue" icon={CircleDollarSign} tone="purple" />
        <MetricCard title="Active orders" value={metrics.activeOrders.toLocaleString("en-IN")} description="Pending, confirmed, or processing" icon={ShoppingBag} tone="orange" />
      </section>

      <section className="analytics-main-grid">
        <SalesChart orders={safeOrders} />
        <OrderStatusPanel orders={safeOrders} />
      </section>

      <section className="analytics-secondary-grid">
        <InventoryAlerts products={safeProducts} onNavigate={onNavigate} />
        <section className="analytics-panel quick-actions-panel">
          <div className="panel-heading">
            <div><h3>Quick actions</h3><p>Shortcuts to common tasks</p></div>
            <Activity size={20} />
          </div>
          <button type="button" className="quick-action" onClick={() => onNavigate("products")}>
            <span className="quick-action-icon action-green"><Plus size={20} /></span>
            <span className="quick-action-copy"><strong>Add a product</strong><span>Add new items to your inventory</span></span>
            <span className="quick-action-arrow">→</span>
          </button>
          <button type="button" className="quick-action" onClick={() => onNavigate("orders")}>
            <span className="quick-action-icon action-blue"><ShoppingBag size={20} /></span>
            <span className="quick-action-copy"><strong>Manage orders</strong><span>Review orders and update their status</span></span>
            <span className="quick-action-arrow">→</span>
          </button>
          <button type="button" className="quick-action" onClick={() => onNavigate("stock-history")}>
            <span className="quick-action-icon action-purple"><History size={20} /></span>
            <span className="quick-action-copy"><strong>Stock history</strong><span>Review inventory movements</span></span>
            <span className="quick-action-arrow">→</span>
          </button>
          <div className="inventory-value-summary">
            <span>Estimated inventory value</span>
            <strong>{money(metrics.inventoryValue)}</strong>
          </div>
        </section>
      </section>

      <section className="analytics-secondary-grid">
        <TopProducts orders={safeOrders} />
        <section className="analytics-panel delivered-summary-panel">
          <div className="panel-heading">
            <div><h3>Delivery summary</h3><p>Order fulfillment snapshot</p></div>
            <ArrowUpRight size={20} />
          </div>
          <div className="delivery-stat">
            <span>Delivered orders</span><strong>{metrics.deliveredOrderCount.toLocaleString("en-IN")}</strong>
          </div>
          <div className="delivery-stat">
            <span>Delivered order value · all dates</span><strong>{money(metrics.deliveredOrderValue)}</strong>
          </div>
          <div className="delivery-stat">
            <span>Today's delivered order value</span><strong>{money(metrics.todayDeliveredValue)}</strong>
          </div>
          <p className="analytics-footnote">
            These figures use the order's creation date and delivered status. The model does not record payment confirmation.
          </p>
        </section>
      </section>

      <RecentOrders orders={safeOrders} onNavigate={onNavigate} />
    </div>
  );
}
