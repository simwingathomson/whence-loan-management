export type PaymentAction = "record" | "edit" | "reverse";

/** Historical roles never grant payment authorization. */
export function canPerformPaymentAction(_role: unknown, _action: PaymentAction) {
  return false;
}
