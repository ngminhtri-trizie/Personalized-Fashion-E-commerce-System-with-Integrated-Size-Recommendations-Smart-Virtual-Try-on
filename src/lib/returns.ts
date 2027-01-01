import { db } from "@/lib/db";

export type ReturnType = "exchange" | "return";

export type ReturnStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "completed";

export type CustomerReturnOrder = {
  orderId: number;
  totalVnd: string;
  requestId: number | null;
  requestType: ReturnType | null;
  reason: string | null;
  status: ReturnStatus | null;
  adminNote: string | null;
};

export type AdminReturnRequest = {
  id: number;
  orderId: number;
  customerName: string;
  requestType: ReturnType;
  reason: string;
  status: ReturnStatus;
  adminNote: string | null;
  createdAt: Date;
};

export function returnStatusLabel(
  status: ReturnStatus,
) {
  const labels: Record<ReturnStatus, string> = {
    pending: "Chờ xử lý",
    approved: "Đã chấp nhận",
    rejected: "Đã từ chối",
    completed: "Đã hoàn tất",
  };

  return labels[status];
}

export async function getCustomerReturnOrders(
  userId: string,
) {
  const { rows } =
    await db.query<CustomerReturnOrder>(
      `
      SELECT
        o.id AS "orderId",
        o.total_vnd AS "totalVnd",
        r.id AS "requestId",
        r.request_type AS "requestType",
        r.reason,
        r.status,
        r.admin_note AS "adminNote"

      FROM public.orders o

      LEFT JOIN public.return_requests r
        ON r.order_id = o.id

      WHERE o.user_id = $1
        AND (
          r.id IS NOT NULL
          OR (
            o.status = 'paid'
            AND o.fulfillment_status = 'delivered'
          )
        )

      ORDER BY o.id DESC
      `,
      [userId],
    );

  return rows;
}

export async function createReturnRequest(
  userId: string,
  orderId: number,
  requestType: ReturnType,
  reason: string,
) {
  const result = await db.query(
    `
    INSERT INTO public.return_requests (
      order_id,
      request_type,
      reason
    )

    SELECT
      id,
      $3,
      $4

    FROM public.orders

    WHERE id = $1
      AND user_id = $2
      AND status = 'paid'
      AND fulfillment_status = 'delivered'

    ON CONFLICT (order_id) DO NOTHING

    RETURNING id
    `,
    [orderId, userId, requestType, reason],
  );

  return result.rowCount === 1;
}

export async function getAdminReturnRequests() {
  const { rows } =
    await db.query<AdminReturnRequest>(
      `
      SELECT
        r.id,
        r.order_id AS "orderId",
        o.customer_name AS "customerName",
        r.request_type AS "requestType",
        r.reason,
        r.status,
        r.admin_note AS "adminNote",
        r.created_at AS "createdAt"

      FROM public.return_requests r

      JOIN public.orders o
        ON o.id = r.order_id

      ORDER BY
        CASE
          WHEN r.status = 'pending' THEN 0
          WHEN r.status = 'approved' THEN 1
          ELSE 2
        END,
        r.created_at DESC
      `,
    );

  return rows;
}

export async function updateReturnRequest(
  requestId: number,
  status: "approved" | "rejected" | "completed",
  adminNote: string,
  adminId: string,
) {
  const result = await db.query(
    `
    UPDATE public.return_requests

    SET
      status = $2,
      admin_note = $3,
      handled_by = $4,
      updated_at = NOW()

    WHERE id = $1

      AND (
        (
          status = 'pending'
          AND $2 IN ('approved', 'rejected')
        )
        OR (
          status = 'approved'
          AND $2 = 'completed'
        )
      )

    RETURNING id
    `,
    [
      requestId,
      status,
      adminNote || null,
      adminId,
    ],
  );

  return result.rowCount === 1;
}