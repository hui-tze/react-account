import type {SWRConfiguration, SWRResponse} from "swr";
import {authApiRequest, authFetcher, useConsoleSwr} from "@/lib/request-client/client";
import type {PaginationResponse} from "@/apis/pagination";
import type {DimensionTag} from "@/apis/models/dimension";

/*
 * Fixed assets (laravel-account App\Domain\Services\Assets). Amounts are in the home currency.
 * Months are "YYYY-MM".
 */

export type DepreciationMethod = "straight_line" | "declining_balance" | "none";
export type AssetState = "in_use" | "fully_depreciated" | "disposed" | "voided";
export type AssetDocumentType = "asset_acquisition" | "asset_depreciation" | "asset_disposal" | "asset_transfer";
export type AcquisitionSource = "manual" | "opening" | "bill";

export type AssetClass = {
    id: number,
    code: string,
    name: string,
    depreciation_method: DepreciationMethod,
    useful_life_months: number | null,
    depreciation_rate: number | null,
    residual_percent: number,
    description: string | null,
    status: string,
    asset_account_id: number,
    asset_account_label: string | null,
    accumulated_depreciation_account_id: number,
    accumulated_depreciation_account_label: string | null,
    depreciation_expense_account_id: number,
    depreciation_expense_account_label: string | null,
    disposal_account_id: number,
    disposal_account_label: string | null,
    asset_count?: number,
    used?: boolean,
};

export type AssetClassRequest = Pick<AssetClass, "code" | "name" | "depreciation_method" | "useful_life_months" | "depreciation_rate" | "residual_percent"
    | "description" | "status" | "asset_account_id" | "accumulated_depreciation_account_id" | "depreciation_expense_account_id" | "disposal_account_id">;

export type AssetRow = {
    id: number,
    code: string,
    name: string,
    serial_no: string | null,
    asset_class_id: number,
    class_code: string,
    class_name: string,
    location_id: number | null,
    location_name: string | null,
    custodian: string | null,
    acquisition_date: string,
    depreciation_start_date: string,
    depreciation_method: DepreciationMethod,
    cost: number,
    accumulated: number,
    book_value: number,
    last_depreciated: string | null,
    disposal_date: string | null,
    status: "active" | "disposed" | "voided",
    state: AssetState,
};

export type AssetHistoryEntry = {
    id: number,
    trans_type: AssetDocumentType,
    type_label: string,
    reference_no: string,
    trans_date: string,
    status: string,
    amount: number,
    gain_loss: number | null,
    months: string | null,
    from_location: string | null,
    to_location: string | null,
    from_custodian: string | null,
    to_custodian: string | null,
};

export type AssetDetail = AssetRow & {
    description: string | null,
    supplier_id: number | null,
    supplier_name: string | null,
    residual_value: number,
    useful_life_months: number | null,
    depreciation_rate: number | null,
    opening_accumulated_depreciation: number,
    source: AcquisitionSource | null,
    source_document: {type: string, id: number, reference_no: string, supplier_invoice_no?: string | null} | null,
    history: AssetHistoryEntry[],
    schedule: {
        past: {months: string | null, opening: boolean, amount: number, accumulated: number, book_value: number, reference_no: string | null, document_id: number | null}[],
        future: {month: string, amount: number, accumulated: number, book_value: number}[],
        ends: string | null,
        future_count: number,
    },
};

export type AssetList = PaginationResponse<AssetRow> & {totals: {cost: number, accumulated: number, book_value: number}};

export type AssetOptions = {
    classes: AssetClass[],
    locations: {id: number, code: string, name: string, fixed_asset: boolean}[],
    bank_accounts: {id: number, name: string, number: string | null, currency: string | null}[],
    next_depreciation: {month: string | null, last_run: string | null, due: boolean, current: string},
};

export type BillLine = {
    id: number,
    bill_id: number,
    bill_type: string,
    reference_no: string,
    supplier_invoice_no: string | null,
    trans_date: string,
    supplier_id: number,
    supplier_name: string | null,
    item_code: string | null,
    description: string | null,
    quantity: number,
    account_id: number,
    account: string | null,
    amount: number,
};

export type AssetDocumentRow = {
    id: number,
    trans_type: AssetDocumentType,
    reference_no: string,
    trans_date: string,
    period: string | null,
    source: AcquisitionSource | null,
    amount: number,
    memo: string | null,
    status: string,
    asset_count: number,
    assets: string,
};

export type AssetDocument = {
    id: number,
    trans_type: AssetDocumentType,
    type_label: string,
    reference_no: string,
    trans_date: string,
    period: string | null,
    source: AcquisitionSource | null,
    source_document: {type: string, id: number, reference_no: string} | null,
    account_id: number | null,
    account_label: string | null,
    bank_account_id: number | null,
    bank_account_name: string | null,
    amount: number,
    memo: string | null,
    status: string,
    void_reason: string | null,
    voided_on: string | null,
    dimensions: DimensionTag[],
    can_void: boolean,
    void_blocker: string | null,
    lines: {
        asset_id: number, code: string, name: string, class_name: string | null, cost: number, amount: number, accumulated_before: number,
        book_value: number | null, gain_loss: number | null, months: string | null,
        from_location: string | null, to_location: string | null, from_custodian: string | null, to_custodian: string | null, memo: string | null,
    }[],
};

export type DepreciationPreview = {
    month: string | null,
    month_label: string | null,
    last_run: string | null,
    can_run: boolean,
    reason: string | null,
    total: number,
    lines: {asset_id: number, asset_class_id: number, code: string, name: string, class_name: string, from: string, to: string, months: number,
        amount: number, accumulated_before: number, book_after: number}[],
};

export type AcquisitionRequest = {
    source: AcquisitionSource,
    reference_no?: string | null,
    trans_date: string,
    code?: string | null,
    name: string,
    description?: string | null,
    serial_no?: string | null,
    asset_class_id: number | null,
    location_id?: number | null,
    custodian?: string | null,
    supplier_id?: number | null,
    depreciation_start_date?: string | null,
    cost?: number | null,
    residual_value?: number | null,
    depreciation_method?: DepreciationMethod | null,
    useful_life_months?: number | null,
    depreciation_rate?: number | null,
    opening_accumulated_depreciation?: number | null,
    account_id?: number | null,
    bank_account_id?: number | null,
    source_line_id?: number | null,
    memo?: string | null,
    dimensions?: DimensionTag[],
};

export type DisposalRequest = {asset_id: number | null, trans_date: string, reference_no?: string | null, amount?: number | null, bank_account_id?: number | null,
    memo?: string | null, dimensions?: DimensionTag[]};
export type TransferRequest = {trans_date: string, reference_no?: string | null, memo?: string | null,
    lines: {asset_id: number | null, to_location_id: number | null, to_custodian: string | null, memo?: string | null}[]};

const BASE = "/fixed-asset";

export const fixedAssetApi = {
    useClasses(): SWRResponse<AssetClass[]> {
        return useConsoleSwr(`${BASE}/classes`, authFetcher);
    },
    useClass(id: number | string | null | undefined): SWRResponse<AssetClass> {
        return useConsoleSwr(id ? `${BASE}/classes/${id}` : null, authFetcher, {revalidateOnFocus: false});
    },
    addClass: (data: AssetClassRequest): Promise<AssetClass> => authApiRequest(`${BASE}/classes`).add(data).post(),
    editClass: (id: number, data: AssetClassRequest): Promise<AssetClass> => authApiRequest(`${BASE}/classes/${id}`).add(data).put(),
    deleteClass: (id: number): Promise<void> => authApiRequest(`${BASE}/classes/${id}`).delete(),

    useOptions(config?: SWRConfiguration): SWRResponse<AssetOptions> {
        return useConsoleSwr(`${BASE}/options`, authFetcher, {revalidateOnFocus: false, ...config});
    },
    useAssets(params: URLSearchParams): SWRResponse<AssetList> {
        return useConsoleSwr(`${BASE}/assets?${params}`, authFetcher);
    },
    useAsset(id: number | string | null | undefined): SWRResponse<AssetDetail> {
        return useConsoleSwr(id ? `${BASE}/assets/${id}` : null, authFetcher, {revalidateOnFocus: false});
    },
    useBillLines(q: string, enabled: boolean): SWRResponse<BillLine[]> {
        return useConsoleSwr(enabled ? `${BASE}/bill-lines?${new URLSearchParams({q})}` : null, authFetcher, {revalidateOnFocus: false, keepPreviousData: true});
    },

    useDocuments(type: AssetDocumentType, params: URLSearchParams): SWRResponse<PaginationResponse<AssetDocumentRow>> {
        return useConsoleSwr(`${BASE}/list/${type}?${params}`, authFetcher);
    },
    useDocument(id: number | string | null | undefined): SWRResponse<AssetDocument> {
        return useConsoleSwr(id ? `${BASE}/documents/${id}` : null, authFetcher, {revalidateOnFocus: false});
    },
    void: (id: number, reason: string | null): Promise<void> => authApiRequest(`${BASE}/documents/${id}/void`).add({reason}).post(),

    acquire: (data: AcquisitionRequest): Promise<AssetDetail> => authApiRequest(`${BASE}/acquisitions`).add(data).post(),
    usePreview(month: string | null): SWRResponse<DepreciationPreview> {
        return useConsoleSwr(`${BASE}/depreciation/preview${month ? `?month=${month}` : ""}`, authFetcher, {revalidateOnFocus: false});
    },
    depreciate: (data: {month: string, trans_date?: string | null, memo?: string | null}): Promise<AssetDocument> =>
        authApiRequest(`${BASE}/depreciation`).add(data).post(),
    dispose: (data: DisposalRequest): Promise<AssetDocument> => authApiRequest(`${BASE}/disposals`).add(data).post(),
    transfer: (data: TransferRequest): Promise<AssetDocument> => authApiRequest(`${BASE}/transfers`).add(data).post(),
};
