import assert from "node:assert/strict";
import test from "node:test";
import { LoanStatus } from "@prisma/client";
import {
  canAcceptLoanPayment,
  getReconciledLoanStatus,
} from "./loan-payment-policy";

test("written-off loans reject payments", () => {
  assert.equal(canAcceptLoanPayment(LoanStatus.WRITTEN_OFF), false);
});

test("other loan statuses accept payments", () => {
  assert.equal(canAcceptLoanPayment(LoanStatus.ACTIVE), true);
  assert.equal(canAcceptLoanPayment(LoanStatus.COMPLETED), true);
  assert.equal(canAcceptLoanPayment(LoanStatus.DEFAULTED), true);
});

test("defaulted loans remain defaulted during reconciliation", () => {
  assert.equal(
    getReconciledLoanStatus(LoanStatus.DEFAULTED, true),
    LoanStatus.DEFAULTED
  );
  assert.equal(
    getReconciledLoanStatus(LoanStatus.DEFAULTED, false),
    LoanStatus.DEFAULTED
  );
});

test("written-off loans remain written off during reconciliation", () => {
  assert.equal(
    getReconciledLoanStatus(LoanStatus.WRITTEN_OFF, true),
    LoanStatus.WRITTEN_OFF
  );
});

test("active and completed loans reconcile from their outstanding balance", () => {
  assert.equal(
    getReconciledLoanStatus(LoanStatus.ACTIVE, true),
    LoanStatus.COMPLETED
  );
  assert.equal(
    getReconciledLoanStatus(LoanStatus.COMPLETED, false),
    LoanStatus.ACTIVE
  );
});