// General ledger module (laravel-account /panel/gl). gl_trans amounts are debit positive;
// report amounts are shown in each account class's normal direction.

import type {DimensionTag} from "@/apis/models/dimension";

export type NormalBalance = "debit" | "credit";
export type FinancialStatement = "balance_sheet" | "profit_loss";

/** One posting line of the general ledger. */
export type LedgerEntry = {
    id: number,
    trans_type: string,
    trans_type_label: string,
    trans_id: number,
    reference_no: string,
    trans_date: string,
    account_id: number,
    account_code: string,
    account_name: string,
    account_type: string,
    class_name: string,
    party_type: string,
    party_name: string | null,
    memo: string | null,
    debit: number,
    credit: number,
    // "inactive" = voided posting
    status: string,
    // running balance, only when filtered to one account
    balance?: number,
};

/** Opening / movement / closing of one account over the filtered period. */
export type LedgerSummary = {
    normal_balance: NormalBalance,
    opening: number,
    debit: number,
    credit: number,
    closing: number,
};

/** An account in a report tree; T carries the report's amounts. */
export type LedgerTreeAccount<T> = T & {
    id: number,
    code: string,
    name: string,
    account_type: string,
    allow_transaction: boolean,
    is_control_account: boolean,
    status: string,
};

export type LedgerTreeGroup<T> = {
    id: number,
    code: string,
    name: string,
    sequence: number,
    accounts: LedgerTreeAccount<T>[],
    groups: LedgerTreeGroup<T>[],
    totals: T,
};

export type LedgerTreeClass<T> = {
    id: number,
    code: string,
    name: string,
    normal_balance: NormalBalance,
    financial_statement: FinancialStatement,
    sequence: number,
    groups: LedgerTreeGroup<T>[],
    totals: T,
};

export type ChartAmounts = {balance: number, has_postings?: boolean};
export type ChartOfAccountsReport = {
    as_of: string | null,
    classes: LedgerTreeClass<ChartAmounts>[],
    counts: {classes: number, groups: number, accounts: number},
};

export type TrialBalanceAmounts = {
    opening_debit: number,
    opening_credit: number,
    debit: number,
    credit: number,
    closing_debit: number,
    closing_credit: number,
};
export type TrialBalanceReport = {
    date_from: string | null,
    date_to: string,
    classes: LedgerTreeClass<TrialBalanceAmounts>[],
    totals: TrialBalanceAmounts,
    balanced: boolean,
};

export type StatementAmounts = {amount: number};
export type ProfitLossReport = {
    date_from: string,
    date_to: string,
    classes: LedgerTreeClass<StatementAmounts>[],
    net_profit: number,
};
export type BalanceSheetReport = {
    as_of: string,
    fiscal_year: {begin: string, end: string} | null,
    classes: LedgerTreeClass<StatementAmounts>[],
    earnings: {retained: number, current: number, total: number},
    debit_side: number,
    credit_side: number,
    difference: number,
    balanced: boolean,
};

export type Journal = {
    id: number,
    reference_no: string,
    trans_no: number,
    journal_date: string,
    currency_code: string,
    total_amount: string,
    source: string | null,
    source_reference: string | null,
    remarks: string | null,
    // Posted | Voided
    status: string,
    created_at: string,
};

export type JournalLine = {
    id: number,
    account_id: number,
    account_code: string,
    account_name: string,
    account_type: string,
    memo: string | null,
    debit: number,
    credit: number,
    dimensions?: DimensionTag[],
};

export type JournalDetail = Journal & {lines: JournalLine[], void_reason: string | null};

export type TaxSummaryRow = {
    tax_type_id: number,
    code: string,
    name: string,
    einv_tax_type: string | null,
    output_taxable: number,
    output_tax: number,
    input_taxable: number,
    input_tax: number,
    net_payable: number,
    documents: number,
};
export type TaxSummaryReport = {
    date_from: string,
    date_to: string,
    taxes: TaxSummaryRow[],
    totals: Omit<TaxSummaryRow, "tax_type_id" | "code" | "name" | "einv_tax_type" | "documents">,
    // tax-type GL accounts over the same period; net_credit = liability built up
    accounts: {id: number, code: string, name: string, debit: number, credit: number, net_credit: number}[],
};
export type TaxDetailRow = {
    id: string,
    trans_type: string,
    trans_type_label: string,
    trans_id: number,
    reference_no: string,
    trans_date: string,
    party_name: string,
    direction: "output" | "input",
    tax_code: string,
    tax_name: string,
    rate: number,
    taxable: number,
    tax: number,
};

/** One document's postings — the "GL entries" popup. Amounts in home currency. */
export type DocumentLedgerEntry = {
    id: number,
    trans_date: string,
    account_id: number,
    account_code: string,
    account_name: string,
    class_name: string,
    party_name: string | null,
    memo: string | null,
    debit: number,
    credit: number,
    voided: boolean,
    // realised FX of one of the document's allocations (not the document's own posting)
    fx?: boolean,
};
export type DocumentLedger = {
    trans_type: string,
    trans_type_label: string,
    trans_id: number,
    reference_no: string | null,
    home_currency: string | null,
    entries: DocumentLedgerEntry[],
    total_debit: number,
    total_credit: number,
};

/** One open foreign-currency document in a month-end revaluation (amounts: open in its currency, the rest in home currency). */
export type FxRevaluationRow = {
    party_kind: "customer" | "supplier",
    party_id: number,
    party_name: string,
    trans_type: string,
    trans_id: number,
    reference_no: string,
    trans_date: string,
    currency_id: number | null,
    currency_code: string | null,
    open: number,
    document_rate: number,
    closing_rate: number | null,
    carrying: number,
    revalued: number | null,
    // effect on the receivable / payable account, positive = debit
    adjustment: number | null,
    account_id: number | null,
};
export type FxRevaluationPreview = {
    date: string,
    home_currency: string | null,
    rows: FxRevaluationRow[],
    rates: {currency_id: number, code: string, rate: number | null, rate_date: string | null, source_label: string | null}[],
    missing_rates: string[],
    accounts: {account_id: number, account_code: string | null, account_name: string | null, amount: number}[],
    // net gain (+) / loss (−)
    total: number,
    posted: {id: number, reference_no: string} | null,
};
export type FxRevaluationRun = {
    id: number,
    reference_no: string,
    date: string,
    total_amount: number,
    status: string,
    reversal: {id: number, reference_no: string, date: string, status: string} | null,
};

/** Opening balances brought over from a previous system (GL → Setup → Opening Balances). */
export type OpeningAccountRow = {
    id: number,
    code: string,
    name: string,
    class: string | null,
    normal_balance: "debit" | "credit" | null,
    // where its balance comes from: typed in the grid (ledger), the customer / supplier / bank sections, or the balancing account
    kind: "ledger" | "customers" | "suppliers" | "bank" | "equity",
    debit: number,
    credit: number,
};

export type OpeningPartyItem = {
    id: number,
    kind: "invoice" | "bill" | "credit",
    trans_type: string,
    customer_id?: number,
    customer_name?: string | null,
    branch_id?: number | null,
    branch_name?: string | null,
    supplier_id?: number,
    supplier_name?: string | null,
    reference_no: string,
    trans_date: string,
    due_date: string | null,
    currency: string | null,
    exchange_rate: number,
    amount: number,
    allocated: number,
    home_amount: number,
    remarks: string | null,
};

export type OpeningBankRow = {
    bank_account_id: number,
    account_name: string | null,
    account_number: string | null,
    currency_id: number | null,
    currency: string | null,
    amount: number,
    exchange_rate: number | null,
    home_amount: number,
    reconciled: boolean,
};

export type OpeningBalances = {
    date: string | null,
    account_id: number | null,
    home_currency: string | null,
    journal: {id: number, reference_no: string} | null,
    accounts: OpeningAccountRow[],
    customers: OpeningPartyItem[],
    suppliers: OpeningPartyItem[],
    banks: OpeningBankRow[],
    totals: {debit: number, credit: number, difference: number},
};

export type OpeningPartyRequest = {
    kind: "invoice" | "bill" | "credit",
    customer_id?: number | null,
    branch_id?: number | null,
    supplier_id?: number | null,
    reference_no: string,
    trans_date: string,
    due_date: string | null,
    amount: number | null,
    exchange_rate: number | null,
    remarks: string | null,
};
