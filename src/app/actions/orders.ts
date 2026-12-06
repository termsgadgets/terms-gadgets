'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { getAppUrl } from "@/lib/app-url";
import { verifyUser } from "@/lib/auth";
import { ORDER_STATUS_FLOW, PICKUP_METHOD_NAME } from "@/lib/constants";
import { customerPrice, isFreeDelivery } from "@/lib/utils";
import { getStoreSettings } from "@/lib/settings";
import { notifyLowStock, notifyNewOrder } from "@/lib/notifications";
import { getAdminNotificationEmail, sendEmail } from "@/lib/email";
import { adminNewOrderEmail, orderConfirmationEmail, orderStatusEmail } from "@/lib/email/templates";
import { connectDB } from "@/lib/mongodb";
import { toOrder } from "@/lib/order";
import type { DBOrder, DBProduct, Order as OrderType, OrderItem, OrderStatus } from "@/lib/types";
import { parseBody, placeOrderSchema, type PlaceOrderInput } from "@/lib/validation";
import Order from "@/models/Order";
import Product from "@/models/Product";
import { jwtVerify, SignJWT } from "jose";
import { isValidObjectId } from "mongoose";
import { randomBytes } from "node:crypto";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

const roundMoney = (n: number) => Math.round(n * 100) / 100;

function generateOrderNumber() {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, ""); // YYMMDD
  return `TG-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

const reservationKey = new TextEncoder().encode(process.env.JWT_SECRET);
const RESERVATION_AUDIENCE = "order-number";

/**
 * Checkout, payment step: picks the order ID up front so the customer sees it next to
 * the bank details and can use it as the transfer reference. Returns a signed token that
 * `placeOrderAction` accepts (only from the same customer, for 2 days).
 */
export async function reserveOrderNumberAction(): Promise<{ orderNumber: string; token: string } | ActionError> {
  const session = await verifyUser(true);
  if (!session) return sendError("Please sign in to place your order.", "auth");

  const orderNumber = generateOrderNumber();
  const token = await new SignJWT({ n: orderNumber, u: session.userId })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(RESERVATION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("2d")
    .sign(reservationKey);
  return { orderNumber, token };
}

/** The order ID from a valid reservation for this customer, or null (a new one is made). */
async function reservedOrderNumber(token: string | undefined, userId: string) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, reservationKey, { audience: RESERVATION_AUDIENCE });
    return payload.u === userId && typeof payload.n === "string" && /^TG-\d{6}-[0-9A-F]{6}$/.test(payload.n) ? payload.n : null;
  } catch {
    return null;
  }
}

/**
 * Checkout (replaces `api.placeOrder`).
 *
 * The client sends only product/variant ids and quantities. Prices and
 * shipping are recomputed here from the database, so a tampered cart can't
 * change what is charged. Items are charged at the storefront price (admin
 * price + half the VAT, see `customerPrice`); no VAT is added on top. The
 * included half-VAT is stored in `tax` for the books but not shown anywhere.
 *
 * Payment is by bank transfer to the account set in Admin → Settings (orders
 * are refused until one is set). The order is created as `pending` / `unpaid`;
 * the admin marks it paid once the transfer arrives, which is when stock is
 * taken. A confirmation email with the transfer details goes to the customer,
 * and a notification to ADMIN_NOTIFICATION_EMAIL if set.
 */
export async function placeOrderAction(
  payload: PlaceOrderInput,
): Promise<{ orderId: string; total: number } | ActionError> {
  const input = parseBody(placeOrderSchema, payload);
  if ("error" in input) return input;

  try {
    // Checkout is gated on sign-in in the UI too, but the action must enforce it itself.
    const session = await verifyUser(true);
    if (!session) return sendError("Please sign in to place your order.", "auth");

    await connectDB();

    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const products = await Product.find({ _id: { $in: productIds }, status: "active" }).lean<DBProduct[]>();
    const byId = new Map(products.map((p) => [p._id.toString(), p]));

    const items: (Omit<OrderItem, "productId" | "variantId"> & { product: string; variant?: string })[] = [];
    const requestedPerProduct = new Map<string, number>();
    // Half-VAT included in the customer prices (recorded on the order, never added on top).
    let includedVat = 0;

    for (const line of input.items) {
      const product = byId.get(line.productId);
      if (!product) return sendError("An item in your cart is no longer available", "items");

      const variant = line.variantId
        ? product.variants.find((v) => v._id.toString() === line.variantId)
        : undefined;
      if (line.variantId && !variant) {
        return sendError(`The selected option for "${product.title}" is no longer available`, "items");
      }

      requestedPerProduct.set(line.productId, (requestedPerProduct.get(line.productId) ?? 0) + line.quantity);

      // The same price the storefront shows: the admin's price plus half the VAT.
      const basePrice = variant?.price ?? product.price;
      // Active products always have a price; this only guards against bad data.
      if (basePrice == null) return sendError(`"${product.title}" is not available right now`, "items");
      const unitPrice = customerPrice(basePrice);
      includedVat += (unitPrice - basePrice) * line.quantity;

      items.push({
        product: line.productId,
        variant: variant?._id.toString(),
        title: product.title,
        variantLabel: variant?.label,
        mediaUrl: variant?.mediaUrl ?? product.images?.[0] ?? product.variants[0]?.mediaUrl,
        unitPrice,
        quantity: line.quantity,
      });
    }

    for (const [productId, quantity] of requestedPerProduct) {
      const product = byId.get(productId)!;
      const inStock = product.inventory ?? 0;
      if (inStock < quantity) {
        return sendError(
          inStock > 0
            ? `Only ${inStock} of "${product.title}" left in stock`
            : `"${product.title}" is out of stock`,
          "items",
        );
      }
    }

    // Prices, timelines and the transfer account are set by the admin (Admin → Settings).
    const { delivery, bank, freeShippingThreshold, pickup } = await getStoreSettings();
    if (!bank) {
      return sendError("Payment details aren't available yet, so orders can't be placed right now. Please try again later.");
    }
    if (input.fulfillment === "pickup" && !pickup) {
      return sendError("Store pickup isn't available right now. Please choose delivery instead.", "fulfillment");
    }

    const subtotal = roundMoney(items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0));
    // Pickup is always free; delivery uses the admin's price for the chosen method.
    const fulfillment =
      input.fulfillment === "pickup"
        ? {
            fulfillment: "pickup" as const,
            shippingAddress: { name: input.contact.name, phone: input.contact.phone, address: "", city: "", region: "" },
            shippingMethod: { id: "pickup" as const, name: PICKUP_METHOD_NAME, price: 0 },
            pickupLocation: pickup!,
          }
        : (() => {
            const method = delivery.find((m) => m.id === input.shippingMethod) ?? delivery[0];
            const fee = isFreeDelivery(method.id, subtotal, freeShippingThreshold) ? 0 : method.price;
            return {
              fulfillment: "delivery" as const,
              shippingAddress: input.shippingAddress,
              shippingMethod: { id: method.id, name: method.name, price: fee },
            };
          })();
    const shippingFee = fulfillment.shippingMethod.price;
    // VAT is already in the item prices, so the total is just items + delivery.
    const tax = roundMoney(includedVat);
    const total = roundMoney(subtotal + shippingFee);

    // The ID shown at the payment step (the customer may already have used it as a reference).
    const reservedNumber = await reservedOrderNumber(input.reservation, session.userId);
    if (reservedNumber && (await Order.exists({ orderNumber: reservedNumber }))) {
      return sendError("This order has already been placed. You can find it under Account → Orders.");
    }

    const order = await Order.create({
      orderNumber: reservedNumber ?? generateOrderNumber(),
      user: session.userId,
      email: input.email,
      items,
      ...fulfillment,
      subtotal,
      shippingFee,
      tax,
      total,
    });

    updateTag("orders");

    const placed = toOrder(order.toObject() as DBOrder);
    const appUrl = await getAppUrl();
    after(async () => {
      // Bell notification + push to admins' devices.
      await notifyNewOrder(placed);
      await sendEmail({ to: placed.email, ...orderConfirmationEmail(placed, appUrl, bank) });
      const adminInbox = getAdminNotificationEmail();
      if (adminInbox) await sendEmail({ to: adminInbox, ...adminNewOrderEmail(placed, appUrl) });
    });

    return { orderId: placed.orderNumber, total };
  } catch (error) {
    console.error("placeOrderAction failed:", error);
    return sendError("We couldn't place your order. You have not been charged.");
  }
}

/* ─────────────────────────────── Admin ─────────────────────────────── */

const updateStatusSchema = z.object({
  orderId: z.string().refine((v) => isValidObjectId(v), "Invalid order"),
  status: z.enum(["pending", "paid", "processing", "shipped", "delivered", "cancelled"]),
});

type StockLine = { product: string; quantity: number };

/** Atomically takes stock for every line, or none: already-taken lines are returned on failure. */
async function takeStock(lines: StockLine[]): Promise<string | null> {
  const done: StockLine[] = [];
  for (const line of lines) {
    const res = await Product.updateOne(
      { _id: line.product, inventory: { $gte: line.quantity } },
      { $inc: { inventory: -line.quantity } },
    );
    if (res.modifiedCount === 0) {
      await returnStock(done);
      const product = await Product.findById(line.product).select("title inventory").lean<DBProduct>();
      return product
        ? `Not enough stock for "${product.title}" (${product.inventory} left).`
        : "A product in this order no longer exists.";
    }
    done.push(line);
  }
  return null;
}

async function returnStock(lines: StockLine[]) {
  if (!lines.length) return;
  await Product.bulkWrite(
    lines.map((line) => ({ updateOne: { filter: { _id: line.product }, update: { $inc: { inventory: line.quantity } } } })),
  );
}

/** One line per product (an order can hold several variants of the same product). */
function stockLines(order: DBOrder): StockLine[] {
  const totals = new Map<string, number>();
  for (const item of order.items) {
    const id = item.product.toString();
    totals.set(id, (totals.get(id) ?? 0) + item.quantity);
  }
  return [...totals].map(([product, quantity]) => ({ product, quantity }));
}

/**
 * Admin: move an order to its next status (see ORDER_STATUS_FLOW).
 * - → paid: takes stock and marks the payment paid.
 * - paid/processing → cancelled: returns the stock.
 * - paid, shipped, delivered, cancelled: emails the customer.
 */
export async function updateOrderStatusAction(
  orderId: string,
  status: OrderStatus,
): Promise<{ success: true; order: OrderType } | ActionError> {
  const session = await verifyUser(true);
  if (!session || session.role !== "admin") return sendError("You don't have permission to update orders.");

  const input = parseBody(updateStatusSchema, { orderId, status });
  if ("error" in input) return input;

  try {
    await connectDB();

    const current = await Order.findById(input.orderId).lean<DBOrder>();
    if (!current) return sendError("Order not found.");

    const allowed: readonly OrderStatus[] = ORDER_STATUS_FLOW[current.status];
    if (!allowed.includes(input.status)) {
      return sendError(`A ${current.status} order can't be marked ${input.status}.`);
    }

    const takingStock = input.status === "paid" && !current.inventoryDeducted;
    const returningStock = input.status === "cancelled" && !!current.inventoryDeducted;

    // Claim the transition first (only if nobody else changed the status meanwhile).
    const claimed = await Order.findOneAndUpdate(
      { _id: current._id, status: current.status },
      {
        $set: {
          status: input.status,
          ...(input.status === "paid" && { paymentStatus: "paid" }),
          ...(takingStock && { inventoryDeducted: true }),
          ...(returningStock && { inventoryDeducted: false }),
        },
      },
      { new: true },
    ).lean<DBOrder>();
    if (!claimed) return sendError("This order was just updated by someone else. Refresh and try again.");

    if (takingStock) {
      const problem = await takeStock(stockLines(current));
      if (problem) {
        // Roll the status back; nothing else was changed.
        await Order.updateOne(
          { _id: current._id },
          { $set: { status: current.status, paymentStatus: current.paymentStatus, inventoryDeducted: false } },
        );
        return sendError(problem);
      }
    }
    if (returningStock) await returnStock(stockLines(current));

    updateTag("orders");
    if (takingStock || returningStock) updateTag("products");

    const order = toOrder(claimed);
    const appUrl = await getAppUrl();
    const email = orderStatusEmail(order, appUrl);
    if (email) after(() => sendEmail({ to: order.email, ...email }));
    // Stock just went down: tell admins about anything now low or sold out.
    if (takingStock) after(() => notifyLowStock(stockLines(current).map((l) => l.product)));

    return { success: true, order };
  } catch (error) {
    console.error("updateOrderStatusAction failed:", error);
    return sendError("The order couldn't be updated. Please try again.");
  }
}
