import {authApiRequest, authFetcher, useConsoleSwr} from "@/lib/request-client/client";
import type {SWRConfiguration, SWRResponse} from "swr";
import {ExchangeRate, FetchedRate} from "@/apis/models/exchange-rate";
import {PaginationResponse} from "@/apis/pagination";

export type ExchangeRateRequest = Omit<ExchangeRate, "id" | "company_id" | "currency" | "source" | "fetched_at">

export function useGetAllExchangeRate(params: URLSearchParams): SWRResponse<PaginationResponse<ExchangeRate>> {
    return useConsoleSwr(`/exchange-rate?${params}`, authFetcher);
}

export function useGetOneExchangeRate(id: number | string, config?: SWRConfiguration): SWRResponse<ExchangeRate> {
    return useConsoleSwr(`/exchange-rate/${id}`, authFetcher, config);
}

export function addExchangeRate(data: ExchangeRateRequest): Promise<ExchangeRate> {
    return authApiRequest("/exchange-rate").add(data).post();
}

export function updateExchangeRate(id: number | string, data: ExchangeRateRequest): Promise<ExchangeRate> {
    return authApiRequest(`/exchange-rate/${id}`).add(data).put();
}

export function deleteExchangeRate(id: number | string): Promise<void> {
    return authApiRequest(`/exchange-rate/${id}`).delete();
}

/** "Get current rate": fetched from the configured source (BNM / ECB) and saved to the rate table. */
export function fetchCurrentRate(currencyId: number, date: string | null | undefined): Promise<FetchedRate> {
    return authApiRequest("/fx-rates/fetch").add({currency_id: currencyId, date: date || null}).post();
}

/** Every foreign currency at once, for the exchange rate settings page. */
export function fetchAllRates(date: string | null): Promise<Array<{currency_id: number, code: string, error?: string} & Partial<FetchedRate>>> {
    return authApiRequest("/exchange-rate/fetch-all").add({date}).post();
}
