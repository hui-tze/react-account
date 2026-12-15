import {useEffect, useRef, useState} from "react";
import {Button, Col, Form, InputGroup, Spinner} from "react-bootstrap";
import {Lock, RefreshCw} from "react-feather";
import {Control, FieldValues, Path, useController, useWatch} from "react-hook-form";
import {mutate} from "swr";
import type {Currency} from "@/apis/models/currency";
import type {FetchedRate} from "@/apis/models/exchange-rate";
import {fetchCurrentRate} from "@/apis/requests/exchange-rate-api";
import {useGetExchangeRate} from "@/apis/requests/sales-lookup-api";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useAccess} from "@/providers/access";
import {formatDate} from "@/utils/display-format";
import {formatDecimal} from "@/views/Inventory/shared/options";

type ExchangeRateFieldProps<T extends FieldValues> = {
    control: Control<T>,
    // customer / supplier document pricing (its currency and live total) …
    pricing?: {currency?: Currency, totals?: {grand_total: number}},
    // … or the currency and amount directly (payments, refunds)
    currency?: Currency,
    total?: number,
    // a saved document's rate — keeps the field visible when it isn't 1
    savedRate?: string | number,
    // a posted document: its rate can't change any more (void and re-issue instead)
    locked?: boolean,
    // why it is fixed: posted, or taken from the document it was raised from (credit / debit note on a bill)
    lockedReason?: "posted" | "source",
    readOnly?: boolean,
    // form field holding the document date
    dateField?: string,
};

// who may type a rate other than the rate table's (same rule as the backend)
const OVERRIDE_MODULE = "settings_gl";
const same = (a: unknown, b: unknown) => a !== null && a !== undefined && b !== null && b !== undefined && Math.abs(Number(a) - Number(b)) < 0.0000005;

/**
 * Exchange rate of a foreign-currency document (hidden for the home currency):
 *  - filled in with the rate table's rate for the document date (blank if there is none);
 *  - "Get current rate" fetches it from Bank Negara Malaysia / the ECB and saves it to the rate table;
 *  - users who maintain exchange rates may type their own (e.g. the bank's rate);
 *  - before posting it shows the rate's source and date and the home-currency equivalent;
 *  - once posted the rate is locked.
 */
export function ExchangeRateField<T extends FieldValues>({control, pricing, currency: currencyProp, total: totalProp, savedRate, locked, lockedReason = "posted", readOnly, dateField = "trans_date"}: ExchangeRateFieldProps<T>) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {canModule} = useAccess();
    const currency = currencyProp ?? pricing?.currency;
    const total = totalProp ?? pricing?.totals?.grand_total ?? 0;
    const date = useWatch({control, name: dateField as Path<T>}) as string | null | undefined;
    const {data: info} = useGetExchangeRate(currency?.id, date);
    const {field, fieldState} = useController({control, name: "exchange_rate" as Path<T>});
    const [fetched, setFetched] = useState<FetchedRate | null>(null);
    const [fetching, setFetching] = useState(false);
    // the value we filled in ourselves: replaced when the date / currency changes, a typed value is kept
    const autoValue = useRef<number | null>(null);

    const foreign = !!info && !info.is_home;
    const frozen = !!locked || !!readOnly;
    const canOverride = canModule(OVERRIDE_MODULE, "edit");
    const value = field.value as number | null | undefined;

    useEffect(() => {
        if (frozen || !info) {
            return;
        }
        if (info.is_home) {
            if (value !== null && value !== undefined) {
                field.onChange(null);
            }
            return;
        }
        if (value === null || value === undefined || (value as unknown) === "" || same(value, autoValue.current)) {
            autoValue.current = info.rate;
            field.onChange(info.rate);
            setFetched(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [info?.rate, info?.is_home, frozen]);

    const visible = foreign || (savedRate !== undefined && savedRate !== null && Number(savedRate) !== 1);
    if (!visible || !currency) {
        return null;
    }

    const shown = locked ? Number(savedRate ?? value) : value;
    const getRate = async () => {
        setFetching(true);
        try {
            const rate = await fetchCurrentRate(currency.id, date);
            autoValue.current = rate.rate;
            field.onChange(rate.rate);
            setFetched(rate);
            // the rate table changed: other open forms / lookups pick it up
            await mutate((key) => typeof key === "string" && key.includes("/sales/lookups/exchange-rate"));
        } catch (e) {
            notify.error(e);
        } finally {
            setFetching(false);
        }
    };

    // where the rate on screen comes from
    let source: string;
    if (locked) {
        source = lockedReason === "source" ? t('fxRateOfSource') : t('fxRateLocked');
    } else if (fetched && same(shown, fetched.rate)) {
        source = t('fxRateSourceOn', {source: fetched.source_label, date: formatDate(fetched.rate_date)});
    } else if (info?.rate !== null && info?.rate !== undefined && same(shown, info.rate)) {
        source = t('fxRateSourceOn', {source: info.source_label ?? t('fxSourceManual'), date: formatDate(info.rate_date)});
    } else if (shown) {
        source = t('fxRateEnteredManually');
    } else {
        source = t('fxNoRateOnFile');
    }
    const home = info?.home_currency_code ?? "";
    const equivalent = shown ? total * Number(shown) : null;

    return (
        <Col sm={6}>
            <Form.Group className="mb-3">
                <Form.Label className={!frozen && foreign ? "require-label" : ""}>
                    {t('fxRateLabel', {code: currency.code, home})}
                </Form.Label>
                <InputGroup hasValidation>
                    {locked && <InputGroup.Text><Lock size={14} /></InputGroup.Text>}
                    <Form.Control
                        type="number"
                        step="0.000001"
                        min={0}
                        name={field.name}
                        ref={field.ref}
                        value={shown ?? ""}
                        onBlur={field.onBlur}
                        onChange={(e) => field.onChange(e.target.value === "" ? null : Number(e.target.value))}
                        disabled={frozen || !canOverride}
                        isInvalid={!!fieldState.error}
                        title={!frozen && !canOverride ? t('fxOverrideNotAllowed') : undefined}
                    />
                    {!frozen && (
                        <Button variant="outline-secondary" onClick={() => void getRate()} disabled={fetching} title={t('fxGetCurrentRateHint')}>
                            {fetching ? <Spinner size="sm" /> : <RefreshCw size={14} />}<span className="ms-1 d-none d-md-inline">{t('fxGetCurrentRate')}</span>
                        </Button>
                    )}
                    <Form.Control.Feedback type="invalid">{fieldState.error?.message}</Form.Control.Feedback>
                </InputGroup>
                <Form.Text className="text-muted d-block">
                    {source}
                    {equivalent !== null && total > 0 && (
                        <> · {t('fxEquivalent', {amount: `${home} ${formatDecimal(equivalent)}`.trim(), code: currency.code, total: formatDecimal(total)})}</>
                    )}
                </Form.Text>
            </Form.Group>
        </Col>
    );
}
