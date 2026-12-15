import {Col} from "react-bootstrap";
import {Control, FieldValues, Path, useWatch} from "react-hook-form";
import type {Currency} from "@/apis/models/currency";
import {useGetExchangeRate} from "@/apis/requests/sales-lookup-api";
import {TextField} from "@/components/FormField/FormFields";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDecimal} from "@/views/Inventory/shared/options";

/**
 * A payment / refund through a bank account in another currency than the customer / supplier
 * (e.g. a CNY invoice settled from a MYR account):
 *  - `cross`: the currencies differ, so the bank-currency amount must be entered too;
 *  - `rateFromBank`: the bank is in the home currency, so the document's rate is worked out from
 *    the two amounts (the exchange-rate field is not needed).
 */
export function useBankCrossing<T extends FieldValues>(control: Control<T>, bankCurrency: Currency | undefined, partyCurrency: Currency | undefined, dateField = "trans_date") {
    const cross = !!bankCurrency && !!partyCurrency && bankCurrency.id !== partyCurrency.id;
    const date = useWatch({control, name: dateField as Path<T>}) as string | null | undefined;
    const {data: info} = useGetExchangeRate(cross ? partyCurrency?.id : null, date);

    return {cross, rateFromBank: cross && !!info && info.home_currency_id === bankCurrency?.id};
}

/** A bank account option's label, with its currency when it isn't the customer's / supplier's. */
export function bankLabel(bank: {id: number, account_name?: string | null, currency_id?: number | null}, currencies: Currency[] | undefined, partyCurrencyId: number | null | undefined): string {
    const name = bank.account_name ?? `#${bank.id}`;
    const code = currencies?.find(c => c.id === bank.currency_id)?.code;
    return code && partyCurrencyId && bank.currency_id !== partyCurrencyId ? `${name} (${code})` : name;
}

type BankAmountFieldProps<T extends FieldValues> = {
    control: Control<T>,
    bankCurrency: Currency,
    partyCurrency: Currency,
    // the document's amount in the party's currency
    amount: number,
    rateFromBank: boolean,
    // money into the bank (receipt, supplier refund) or out of it
    direction: "in" | "out",
    readOnly?: boolean,
};

/** The amount in the bank account's currency, with the rate it implies when the bank is in the home currency. */
export function BankAmountField<T extends FieldValues>({control, bankCurrency, partyCurrency, amount, rateFromBank, direction, readOnly}: BankAmountFieldProps<T>) {
    const {t} = useSmartTranslation();
    const bankAmount = Number(useWatch({control, name: "bank_amount" as Path<T>})) || 0;

    let hint: string;
    if (rateFromBank && bankAmount > 0 && amount > 0) {
        hint = t('bankAmountImpliedRate', {code: partyCurrency.code, rate: formatDecimal(bankAmount / amount, 6), home: bankCurrency.code});
    } else if (rateFromBank) {
        hint = t('bankAmountRateHint', {code: bankCurrency.code});
    } else {
        hint = t('bankAmountRegisterHint', {code: bankCurrency.code});
    }

    return (
        <Col sm={6}>
            <TextField control={control} name={"bank_amount" as Path<T>} type="number" numeric required step="0.01" min={0} disabled={readOnly}
                label={t(direction === "in" ? 'bankAmountIn' : 'bankAmountOut', {code: bankCurrency.code})} hint={hint}
                rules={{validate: (v: unknown) => Number(v) > 0 || t('valueMustBePositive')}} />
        </Col>
    );
}
