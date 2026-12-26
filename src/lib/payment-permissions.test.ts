import assert from "node:assert/strict";
import test from "node:test";
import { canPerformPaymentAction } from "./payment-permissions";

test("historical roles never grant payment access", () => {
  for (const role of ["ADMINISTRATOR", "MANAGEMENT", "CASHIER", "LOAN_OFFICER", undefined]) {
    for (const action of ["record", "edit", "reverse"] as const) {
      assert.equal(canPerformPaymentAction(role, action), false);
    }
  }
});
