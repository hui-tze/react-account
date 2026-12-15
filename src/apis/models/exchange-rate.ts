import {Currency} from "@/apis/models/currency";

export type ExchangeRate = {
    id: number,
    company_id: number,
    currency_id: number,
    rate_date: string,
    rate: string,
    // manual (typed in), bnm (Bank Negara Malaysia) or frankfurter (ECB reference rates)
    source?: string,
    fetched_at?: string | null,
    status: string,
    currency?: Currency,
}

/** The rate a document form shows before posting (GET /sales/lookups/exchange-rate). */
export type ExchangeRateInfo = {
    // null: a foreign currency with no rate on or before the date
    rate: number | null,
    is_home: boolean,
    rate_date: string | null,
    source: string | null,
    source_label: string | null,
    currency_code: string | null,
    home_currency_id: number | null,
    home_currency_code: string | null,
};

/** A rate fetched with "Get current rate" (already saved to the rate table). */
export type FetchedRate = {
    rate: number,
    rate_date: string,
    source: string,
    source_label: string,
    fetched_at: string,
};
