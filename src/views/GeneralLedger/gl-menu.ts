import {BarChart2, BookOpen, Columns, FileText, Grid, Layers, List, Percent, TrendingUp} from "react-feather";
import type {ModuleSidebarConfig} from "@/layout/Module/ModuleSidebarMenu";
import {moduleSetupSection} from "@/views/Settings/settings-menu";
import {salesDocumentPath} from "@/views/Sales/sales-menu";
import {purchaseDocumentPath} from "@/views/Purchases/purchases-menu";
import {bankDocumentPath} from "@/views/Banking/banking-menu";
import {assetDocumentPath} from "@/views/FixedAssets/assets-menu";

export const GL_PATH = "/gl";
export const GL_ENTRIES_PATH = `${GL_PATH}/entries`;
export const GL_JOURNALS_PATH = `${GL_PATH}/journals`;
export const GL_TAXES_PATH = `${GL_PATH}/taxes`;
export const GL_CHART_PATH = `${GL_PATH}/chart-of-accounts`;
export const GL_PROFIT_LOSS_PATH = `${GL_PATH}/profit-loss`;
export const GL_BALANCE_SHEET_PATH = `${GL_PATH}/balance-sheet`;
export const GL_TRIAL_BALANCE_PATH = `${GL_PATH}/trial-balance`;
export const GL_FX_REVALUATION_PATH = `${GL_PATH}/fx-revaluation`;
// where the chart itself is maintained
export const GL_CHART_SETTINGS_PATH = "/gl/setup/chart-of-accounts";
export const GL_OPENING_BALANCES_PATH = "/gl/setup/opening-balances";
const OPENING_TYPES = ["customer_opening_invoice", "customer_opening_credit", "supplier_opening_bill", "supplier_opening_credit", "bank_opening_balance"];

/** Page of the document behind a ledger posting, or null when it has no screen. */
export function ledgerDocumentPath(type: string, id: number): string | null {
    if (type === "journal_entry") {
        return `${GL_JOURNALS_PATH}/${id}`;
    }
    // opening invoices / bills / credits and bank opening balances are kept on one page
    if (OPENING_TYPES.includes(type)) {
        return GL_OPENING_BALANCES_PATH;
    }
    return salesDocumentPath(type, id) ?? purchaseDocumentPath(type, id) ?? bankDocumentPath(type, id) ?? assetDocumentPath(type, id);
}

/** An account's ledger: all its postings with a running balance. */
export const accountLedgerPath = (accountId: number) => `${GL_ENTRIES_PATH}?account_id=${accountId}`;

/** Sidebar of the General Ledger module. */
export const glModule: ModuleSidebarConfig = {
    createMenu: [
        {name: "Journal Entry", path: `${GL_JOURNALS_PATH}/create`},
    ],
    menus: [
        {name: "All General Ledger", path: GL_ENTRIES_PATH, icon: List},
        {name: "All Journals", path: GL_JOURNALS_PATH, icon: BookOpen},
        {name: "All Taxes", path: GL_TAXES_PATH, icon: Percent},
        {name: "Chart Of Account", path: GL_CHART_PATH, icon: Layers},
        // month-end: open foreign receivables / payables at the closing rate
        {name: "FX Revaluation", path: GL_FX_REVALUATION_PATH, icon: TrendingUp},
    ],
    sections: [
        {
            title: "Financial Reports",
            menus: [
                {name: "Profit & Loss", path: GL_PROFIT_LOSS_PATH, icon: BarChart2},
                {name: "Balance Sheet", path: GL_BALANCE_SHEET_PATH, icon: FileText},
                {name: "Trial Balance", path: GL_TRIAL_BALANCE_PATH, icon: Columns},
                {name: "More Reports", path: `${GL_PATH}/reports`, icon: Grid},
            ],
        },
        // the chart is maintained here; "Chart Of Account" above is its read-only view
        moduleSetupSection("settings_gl", {"Chart of Accounts": "Chart of Accounts"}),
    ],
};
