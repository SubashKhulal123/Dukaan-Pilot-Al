import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  MessageSquareText,
  Package,
  Plus,
  Sparkles,
  Trash2,
  WandSparkles,
} from "lucide-react";
import "./AIOrderInbox.css";

const EMPTY_CUSTOMER = {
  customerName: "",
  customerPhone: "",
  deliveryAddress: "",
  notes: "",
};

function normalize(value = "") {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularize(value = "") {
  const word = normalize(value);
  if (word.endsWith("ies") && word.length > 3) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ses") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 2) {
    return word.slice(0, -1);
  }
  return word;
}

function nameVariants(name = "") {
  const normalized = normalize(name);
  const singular = singularize(normalized);
  const plural = singular.endsWith("y")
    ? `${singular.slice(0, -1)}ies`
    : `${singular}s`;
  return [...new Set([normalized, singular, plural].filter(Boolean))];
}

function matchProduct(name, products) {
  const target = normalize(name);
  if (!target) return null;
  const targetSingular = singularize(target);
  const exact = products.filter((product) => {
    const productName = normalize(product.name);
    return productName === target || singularize(productName) === targetSingular;
  });
  if (exact.length === 1) return { product: exact[0], confidence: "exact" };
  if (exact.length > 1) return null;

  const partial = products.filter((product) => {
    const productName = normalize(product.name);
    return (
      productName.includes(target) ||
      target.includes(productName) ||
      singularize(productName).includes(targetSingular) ||
      targetSingular.includes(singularize(productName))
    );
  });
  return partial.length === 1 ? { product: partial[0], confidence: "partial" } : null;
}

const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

function readQuantity(value) {
  const token = String(value || "").toLowerCase().trim();
  if (/^\d+$/.test(token)) return Number(token);
  return NUMBER_WORDS[token] || null;
}

function parseMessage(message, products) {
  const text = String(message || "").trim();
  if (!text) return [];

  const results = [];
  const usedSpans = [];
  const addResult = (requestedName, quantity, matchResult, sourceIndex = 0) => {
    if (!requestedName || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000) return;
    const normalizedName = normalize(requestedName);
    if (!normalizedName) return;
    const existing = results.find(
      (item) => normalize(item.requestedName) === normalizedName && item.productId === (matchResult?.product?._id || "")
    );
    if (existing) {
      existing.quantity = String(Number(existing.quantity) + quantity);
      return;
    }
    results.push({
      id: `${Date.now()}-${sourceIndex}-${results.length}`,
      requestedName: requestedName.trim(),
      productId: matchResult?.product?._id || "",
      quantity: String(quantity),
      confidence: matchResult?.confidence || "unmatched",
    });
  };

  // First, look for inventory product names directly in the message. This is
  // more reliable than trying to guess where a product name ends in free text.
  const sortedProducts = [...products].sort(
    (a, b) => normalize(b.name).length - normalize(a.name).length
  );

  sortedProducts.forEach((product, productIndex) => {
    const variants = nameVariants(product.name)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
    const productName = normalize(product.name);
    const escapedVariants = [...new Set([productName, ...variants])]
      .sort((a, b) => b.length - a.length)
      .map((variant) => variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!escapedVariants.length) return;

    const nameRegex = new RegExp(`\\b(?:${escapedVariants.join("|")})\\b`, "gi");
    let match;
    while ((match = nameRegex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (usedSpans.some(([s, e]) => start < e && end > s)) continue;

      const before = text.slice(Math.max(0, start - 45), start);
      const after = text.slice(end, Math.min(text.length, end + 45));
      const beforeMatch = before.match(/(?:^|[\s,;.!?])(?:x\s*)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an)\s*(?:x|×)?\s*$/i);
      const afterMatch = after.match(/^\s*(?:x|×|:)?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an)(?=$|[\s,;.!?])/i);
      const quantity = readQuantity(beforeMatch?.[1] || afterMatch?.[1] || "");
      if (!quantity) continue;

      const matchedProduct = matchProduct(product.name, products);
      addResult(match[0], quantity, matchedProduct || { product, confidence: "exact" }, productIndex);
      usedSpans.push([start, end]);
    }
  });

  // Fallback for items not named exactly like an inventory item. These rows
  // remain unmatched for the user to map manually rather than being guessed.
  const cleaned = text
    .replace(/\b(?:hi|hello|hey|please|thanks?|thank you|could you|can you|i need|i want|i would like|please add|please send|deliver(?:y)?|tomorrow|today|asap|to my address)\b/gi, " ")
    .replace(/\s+/g, " ");
  const genericPatterns = [
    /(?:^|[\s,;.!?])(?:i need|i want|please add|please send|get me|send me|add|order|need|want)?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:x|×)?\s+([a-z][a-z0-9 -]{0,45}?)(?=\s*(?:,|;|\.|!|\?|\band\b|$))/gi,
    /(?:^|[\s,;.!?])([a-z][a-z0-9 -]{0,45}?)\s*(?:x|×|:)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=\s*(?:,|;|\.|!|\?|\band\b|$))/gi,
  ];

  genericPatterns.forEach((pattern, patternIndex) => {
    let match;
    while ((match = pattern.exec(cleaned)) !== null) {
      const quantity = readQuantity(patternIndex === 0 ? match[1] : match[2]);
      const requestedName = (patternIndex === 0 ? match[2] : match[1])
        .replace(/\b(?:and|please|thanks?|thank you|for me)\b/gi, " ")
        .trim();
      if (!requestedName || !quantity) continue;
      const normalizedName = normalize(requestedName);
      if (!normalizedName || /^(hi|hello|hey|tomorrow|today|please)$/.test(normalizedName)) continue;
      if (results.some((item) => normalize(item.requestedName) === normalizedName)) continue;
      const matched = matchProduct(requestedName, products);
      addResult(requestedName, quantity, matched, 1000 + patternIndex);
    }
  });

  return results;
}

export default function AIOrderInbox({ products = [], onConfirm, confirming = false }) {
  const [message, setMessage] = useState("");
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [draftItems, setDraftItems] = useState([]);
  const [hasParsed, setHasParsed] = useState(false);
  const [localError, setLocalError] = useState("");
  const [localNotice, setLocalNotice] = useState("");

  const productById = useMemo(
    () => new Map(products.map((product) => [product._id, product])),
    [products]
  );

  const updateCustomer = (field, value) => {
    setCustomer((current) => ({ ...current, [field]: value }));
  };

  const parseCustomerMessage = () => {
    setLocalError("");
    setLocalNotice("");
    if (!message.trim()) {
      setLocalError("Paste a customer message first.");
      return;
    }

    const parsed = parseMessage(message, products);
    if (parsed.length === 0) {
      setDraftItems([]);
      setHasParsed(true);
      setLocalError(
        "I couldn't identify quantities and products. Try “I need 3 notebooks and 2 pens”, “notebooks x 3”, or add items manually."
      );
      return;
    }

    setDraftItems(parsed);
    setHasParsed(true);
    const matchedCount = parsed.filter((item) => item.productId).length;
    setLocalNotice(
      `Found ${parsed.length} item line${parsed.length === 1 ? "" : "s"}; ${matchedCount} matched to your inventory. Please review every item.`
    );
  };

  const updateItem = (id, changes) => {
    setDraftItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
    setLocalError("");
  };

  const addManualItem = () => {
    setDraftItems((current) => [
      ...current,
      {
        id: `${Date.now()}-${Math.random()}`,
        requestedName: "",
        productId: "",
        quantity: "1",
        confidence: "manual",
      },
    ]);
    setHasParsed(true);
    setLocalError("");
  };

  const removeItem = (id) => setDraftItems((current) => current.filter((item) => item.id !== id));

  const reviewedItems = useMemo(
    () =>
      draftItems.map((item) => {
        const product = productById.get(item.productId);
        const quantity = Number(item.quantity);
        const validQuantity = Number.isInteger(quantity) && quantity >= 1;
        const enoughStock = product && validQuantity && Number(product.stock) >= quantity;
        return {
          ...item,
          product,
          quantityNumber: quantity,
          validQuantity,
          enoughStock: Boolean(enoughStock),
          lineTotal: product && validQuantity ? Number(product.price || 0) * quantity : 0,
        };
      }),
    [draftItems, productById]
  );

  const total = reviewedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const unmatchedCount = reviewedItems.filter((item) => !item.product).length;
  const invalidQuantityCount = reviewedItems.filter((item) => !item.validQuantity).length;
  const insufficientStockCount = reviewedItems.filter((item) => item.product && !item.enoughStock).length;
  const canConfirm =
    hasParsed && reviewedItems.length > 0 && unmatchedCount === 0 && invalidQuantityCount === 0 &&
    insufficientStockCount === 0 && Boolean(customer.customerName.trim()) &&
    Boolean(customer.customerPhone.trim()) && Boolean(customer.deliveryAddress.trim()) && !confirming;

  const handleConfirm = async (event) => {
    event.preventDefault();
    setLocalError("");
    setLocalNotice("");
    if (!customer.customerName.trim()) return setLocalError("Enter the customer's name before confirming.");
    if (!customer.customerPhone.trim()) return setLocalError("Enter the customer's phone number before confirming.");
    if (!customer.deliveryAddress.trim()) return setLocalError("Enter the delivery address before confirming.");
    if (!reviewedItems.length) return setLocalError("Add at least one item to the draft.");
    if (unmatchedCount) return setLocalError("Match every item to a product in your inventory.");
    if (invalidQuantityCount) return setLocalError("Every item needs a whole-number quantity of at least 1.");
    if (insufficientStockCount) return setLocalError("One or more items exceed available stock. Correct the quantities before confirming.");

    try {
      await onConfirm({
        ...customer,
        notes: [customer.notes.trim(), `Created from AI Order Inbox. Original message: ${message.trim()}`]
          .filter(Boolean)
          .join("\n\n"),
        items: reviewedItems.map((item) => ({ productId: item.productId, quantity: item.quantityNumber })),
      });
      setMessage("");
      setCustomer(EMPTY_CUSTOMER);
      setDraftItems([]);
      setHasParsed(false);
      setLocalNotice("");
    } catch {
      // Preserve the draft so the user can correct it or retry.
    }
  };

  return (
    <div className="ai-inbox-page">
      <div className="welcome-row ai-inbox-welcome">
        <div>
          <div className="eyebrow"><Sparkles size={14} /> AI ORDER INBOX</div>
          <h1>Turn messages into orders.</h1>
          <p>Paste a customer request, match it to your inventory, and review everything before creating the order.</p>
        </div>
        <div className="ai-inbox-pill"><WandSparkles size={15} /> Assisted order drafting</div>
      </div>

      {localError && <div className="ai-inbox-alert ai-inbox-alert-error" role="alert"><AlertTriangle size={17} /><span>{localError}</span></div>}
      {localNotice && <div className="ai-inbox-alert ai-inbox-alert-success" role="status"><CheckCircle2 size={17} /><span>{localNotice}</span></div>}

      <div className="ai-inbox-layout">
        <section className="panel ai-message-panel">
          <div className="panel-heading"><div><h2><MessageSquareText size={18} /> Customer message</h2><p>Paste the message as you received it.</p></div></div>
          <div className="ai-inbox-section-body">
            <label className="ai-inbox-label" htmlFor="customer-message">Message</label>
            <textarea
              id="customer-message"
              className="ai-message-input"
              rows={7}
              maxLength={5000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Hi, I need 3 notebooks and 2 blue pens. Please deliver tomorrow."
            />
            <div className="ai-message-footer">
              <span>{message.length}/5000 characters</span>
              <button type="button" className="primary-button" onClick={parseCustomerMessage} disabled={!products.length}>
                <WandSparkles size={16} /> Extract items
              </button>
            </div>
            {!products.length && <p className="ai-inbox-help">Add products to your inventory before using the inbox.</p>}
            <div className="ai-example">
              <strong>Try an example</strong>
              <button type="button" onClick={() => setMessage("Hi, I need 3 notebooks and 2 pens. Please deliver to my address.")}>
                <ClipboardPaste size={14} /> Use sample message
              </button>
            </div>
          </div>
        </section>

        <section className="panel ai-customer-panel">
          <div className="panel-heading"><div><h2>Customer details</h2><p>Enter these before confirming the order.</p></div></div>
          <form className="ai-customer-form" onSubmit={(event) => event.preventDefault()}>
            <label>Customer name<input required maxLength={120} value={customer.customerName} onChange={(event) => updateCustomer("customerName", event.target.value)} placeholder="Customer's full name" /></label>
            <label>Phone number<input required maxLength={30} value={customer.customerPhone} onChange={(event) => updateCustomer("customerPhone", event.target.value)} placeholder="98XXXXXXXX" /></label>
            <label>Delivery address<textarea required maxLength={500} rows={3} value={customer.deliveryAddress} onChange={(event) => updateCustomer("deliveryAddress", event.target.value)} placeholder="Street, area, city" /></label>
            <label>Additional notes (optional)<textarea maxLength={1000} rows={2} value={customer.notes} onChange={(event) => updateCustomer("notes", event.target.value)} placeholder="Delivery instructions or other notes" /></label>
          </form>
        </section>
      </div>

      <section className="panel ai-draft-panel">
        <div className="panel-heading ai-draft-heading">
          <div><h2><Package size={18} /> Review order draft</h2><p>Verify every match and quantity. Stock is checked again by the server when you confirm.</p></div>
          <button type="button" className="secondary-button" onClick={addManualItem}><Plus size={15} /> Add item manually</button>
        </div>

        {!hasParsed || reviewedItems.length === 0 ? (
          <div className="ai-draft-empty">
            <div className="ai-draft-empty-icon"><MessageSquareText size={25} /></div>
            <strong>Your draft will appear here</strong>
            <span>Paste a message and select “Extract items” to get started, or add an item manually.</span>
            <button type="button" className="secondary-button" onClick={addManualItem}><Plus size={15} /> Add first item</button>
          </div>
        ) : (
          <>
            <div className="ai-draft-summary">
              <span>{reviewedItems.length} item line(s)</span>
              {unmatchedCount > 0 && <span className="ai-warning-text">{unmatchedCount} unmatched</span>}
              {insufficientStockCount > 0 && <span className="ai-warning-text">{insufficientStockCount} stock issue(s)</span>}
              {unmatchedCount === 0 && insufficientStockCount === 0 && invalidQuantityCount === 0 && <span className="ai-good-text"><CheckCircle2 size={14} /> Items look ready</span>}
            </div>
            <div className="ai-draft-table-wrap">
              <table className="ai-draft-table">
                <thead><tr><th>REQUESTED ITEM</th><th>INVENTORY MATCH</th><th>QTY</th><th>AVAILABLE</th><th>UNIT PRICE</th><th>SUBTOTAL</th><th /></tr></thead>
                <tbody>
                  {reviewedItems.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <input className="ai-requested-name" value={item.requestedName} onChange={(event) => updateItem(item.id, { requestedName: event.target.value })} aria-label="Requested item name" placeholder="Requested item" />
                        {item.confidence === "partial" && item.product && <span className="ai-inline-warning">Please verify this suggested match</span>}
                        {item.confidence === "unmatched" && <span className="ai-inline-warning">Choose a matching product</span>}
                      </td>
                      <td>
                        <select value={item.productId} onChange={(event) => updateItem(item.id, { productId: event.target.value, confidence: "manual" })} aria-label="Match inventory product">
                          <option value="">Select product</option>
                          {products.map((product) => <option key={product._id} value={product._id}>{product.name} ({product.sku})</option>)}
                        </select>
                      </td>
                      <td><input className="ai-quantity-input" type="number" min="1" max="10000" step="1" value={item.quantity} onChange={(event) => updateItem(item.id, { quantity: event.target.value })} aria-label="Item quantity" /></td>
                      <td>
                        {item.product ? <span className={item.enoughStock ? "ai-stock-ok" : "ai-stock-bad"}>{item.product.stock}{!item.enoughStock && <span className="ai-stock-warning-label">{Number(item.product.stock) === 0 ? " Out of stock" : " Not enough"}</span>}</span> : <span className="ai-muted">—</span>}
                      </td>
                      <td>{item.product ? `NPR ${Number(item.product.price || 0).toLocaleString("en-NP")}` : "—"}</td>
                      <td className="ai-subtotal">{item.product && item.validQuantity ? `NPR ${item.lineTotal.toLocaleString("en-NP")}` : "—"}</td>
                      <td><button type="button" className="ai-remove-button" aria-label="Remove item" onClick={() => removeItem(item.id)}><Trash2 size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ai-draft-bottom">
              <div className="ai-draft-total"><span>Estimated total</span><strong>NPR {total.toLocaleString("en-NP", { maximumFractionDigits: 2 })}</strong></div>
              <button type="button" className="primary-button ai-confirm-button" disabled={!canConfirm} onClick={handleConfirm}>
                <CheckCircle2 size={17} /> {confirming ? "Creating order..." : "Review and create order"}
              </button>
            </div>
          </>
        )}

        <div className="ai-safety-note"><AlertTriangle size={15} /><span>This parser is a first version and can miss or misread wording. Review product matches, quantities, customer details, and the final total before creating an order. The server remains the final authority on stock availability.</span></div>
      </section>
    </div>
  );
}
