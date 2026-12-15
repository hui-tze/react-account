import {useEffect, useMemo, useRef} from "react";
import {ExchangeRateField} from "@/views/Sales/shared/ExchangeRateField";
import {BankAmountField, bankLabel, useBankCrossing} from "@/views/Sales/shared/BankAmountField";
import {Button, ButtonGroup, Col, Form, Row, Table} from "react-bootstrap";
import {Controller, useWatch} from "react-hook-form";
import {RotateCcw} from "react-feather";
import {useRequestForm} from "@/hooks/use-request-handler";
import {OpenItem} from "@/apis/models/sales-document";
import {RefundNoteRequest, useGetCustomerOpenItems} from "@/apis/requests/sales-billing-api";
import {useGetCustomerOptions} from "@/apis/requests/customer-api";
import {useGetCustomerBranches} from "@/apis/requests/customer-branch-api";
import {useGetBankAccountOptions} from "@/apis/requests/bank-account-api";
import {useGetCurrencyOptions} from "@/apis/requests/currency-api";
import {SelectField, TextAreaField, TextField} from "@/components/FormField/FormFields";
import SettingsFormPage from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors, today} from "@/views/Inventory/shared/document";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {formatDate} from "@/utils/display-format";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {useSmartTranslation} from "@/hooks/use-translation";
import {CustomerPicker} from "../shared/CustomerPicker";
import {roundMoney} from "../shared/tax";
import {appliedTotal} from "../shared/AllocationTable";
import {DocCard, DocPair, DocTotal} from "../shared/DocCard";
import {EntryChecks, LinesNote, useErrorCheck} from "../shared/EntryLayout";
import {EinvoiceSection} from "../shared/billing";
import {applyDimensionDefaults, DimensionFields} from "@/views/Dimensions/shared/DimensionFields";
import type {DimensionTag} from "@/apis/models/dimension";

type RefundValues = {
    reference_no: string,
    customer_id: number | null,
    branch_id: number | null,
    bank_account_id: number | null,
    trans_date: string,
    exchange_rate: number | null,
    bank_amount: number | null,
    payment_method: string | null,
    customer_ref: string | null,
    remarks: string | null,
    einvoice_submission_mode: "S" | "I" | "H" | null,
    dimensions: DimensionTag[],
    // amount refunded per unapplied credit, in the order of the rows shown
    pay: (number | null)[],
};

type RefundFormProps = {
    // ?credit=ID — refund this payment / credit note (its customer is picked, its balance filled in)
    forCredit?: {id: number, customer_id: number, branch_id: number} | null,
    backTo: string,
    onSubmit: (data: RefundNoteRequest) => Promise<void>,
    onSuccess?: () => Promise<void>,
};

const METHODS = ["transfer", "cheque", "cash", "card", "ewallet", "other"];

/**
 * Money paid back to a customer out of their unapplied credit: a credit note, or a payment that
 * was more than they owed. Goes to MyInvois as a refund note (04).
 */
export function RefundForm({forCredit, backTo, onSubmit, onSuccess}: RefundFormProps) {
    const {t} = useSmartTranslation();

    const {control, setValue, getValues, setError, submitting, handleSubmitRequest} = useRequestForm<RefundValues>({
        formOptions: {
            defaultValues: {
                reference_no: "", customer_id: forCredit?.customer_id ?? null, branch_id: forCredit?.branch_id ?? null, bank_account_id: null,
                trans_date: today(), exchange_rate: null, bank_amount: null, payment_method: "transfer", customer_ref: "", remarks: "", einvoice_submission_mode: "S",
                dimensions: [], pay: [],
            },
        },
    });

    const [customerId, branchId, pay, bankAccountId] = useWatch({control, name: ["customer_id", "branch_id", "pay", "bank_account_id"]});
    const {data: customers} = useGetCustomerOptions();
    const {data: branches} = useGetCustomerBranches(customerId);
    const {data: banks} = useGetBankAccountOptions();
    const {data: currencies} = useGetCurrencyOptions();
    const {data: openItems} = useGetCustomerOpenItems(customerId, {revalidateOnFocus: false});

    const customer = customers?.find(c => c.id === customerId);
    const currency = currencies?.find(c => c.id === customer?.currency_id);
    // a bank account in another currency: the amount in its currency is entered too
    const bankCurrency = currencies?.find(c => c.id === banks?.find(b => b.id === bankAccountId)?.currency_id);
    const {cross, rateFromBank} = useBankCrossing(control, bankCurrency, currency);
    const rows: OpenItem[] = useMemo(() => openItems?.credits ?? [], [openItems]);

    // a new customer's credits start with nothing refunded (or all of the one we came from)
    useEffect(() => {
        setValue("pay", rows.map(row => (forCredit && row.id === forCredit.id ? row.open : 0)));
    }, [rows, forCredit, setValue]);

    // a picked customer lands on its first active branch
    useEffect(() => {
        if (!branches || getValues("branch_id")) return;
        const first = branches.find(b => b.status === "active");
        if (first) setValue("branch_id", first.id);
    }, [branches, getValues, setValue]);

    const defaults = useRef<Promise<void>>(Promise.resolve());
    const initialBranch = useRef(branchId);
    useEffect(() => {
        if (!branchId || branchId === initialBranch.current) return;
        initialBranch.current = null;
        defaults.current = defaults.current.then(() => applyDimensionDefaults(getValues, setValue, [["customer", getValues("customer_id")], ["customer_branch", branchId]]));
    }, [branchId, getValues, setValue]);

    const total = appliedTotal(pay);
    const bankOptions = (banks ?? [])
        .filter(b => b.status === "active")
        .map(b => ({value: b.id, label: bankLabel(b, currencies, customer?.currency_id)}));
    const errorCheck = useErrorCheck(control);

    const submit = async (values: RefundValues) => {
        if (!(total > 0)) {
            setError("pay", {type: "manual", message: t('refundPickCredit')});
            throw new Error(t('refundPickCredit'));
        }
        try {
            await onSubmit({
                reference_no: values.reference_no.trim(),
                customer_id: values.customer_id,
                branch_id: values.branch_id,
                bank_account_id: values.bank_account_id,
                trans_date: values.trans_date,
                exchange_rate: values.exchange_rate,
                bank_amount: cross ? values.bank_amount : null,
                payment_method: values.payment_method,
                customer_ref: blankToNull(values.customer_ref),
                remarks: blankToNull(values.remarks),
                einvoice_submission_mode: values.einvoice_submission_mode,
                credits: rows.map((row, i) => ({source_id: row.id, amount: Number(values.pay[i]) || 0})).filter(c => c.amount > 0),
                dimensions: values.dimensions,
            });
        } catch (e) {
            applyServerErrors(e, setError, ["reference_no", "customer_id", "branch_id", "bank_account_id", "trans_date", "exchange_rate", "bank_amount", "credits", "dimensions", "accounts"]);
            throw e;
        }
    };

    return (
        <SettingsFormPage onSubmit={handleSubmitRequest({request: submit, onSuccess})} submitting={submitting} isEditing={false}
            backTo={backTo} submitLabel={t('saveRefund')} stickyActions documentLayout
            actionsSummary={<DocTotal label={t('amountRefunded')} amount={total} currencyCode={currency?.code} />}>
            <EntryChecks
                issues={[
                    errorCheck,
                    !customerId && {text: t('checkPickCustomer'), tone: "info" as const},
                    !!customerId && rows.length > 0 && !(total > 0) && {text: t('refundPickCredit'), tone: "info" as const},
                ]}
                ready={[t('refundAmount', {amount: formatDecimal(total)})]}
            />

            <DocPair>
                <DocCard title={t('refundTo')}>
                    <Row className="gx-4">
                        <Col xs={12}>
                            <CustomerPicker control={control} name="customer_id" customers={customers ?? []} label={t('customer')} disabled={!!forCredit}
                                onPicked={(picked) => {
                                    setValue("branch_id", null);
                                    initialBranch.current = null;
                                    defaults.current = defaults.current.then(() => applyDimensionDefaults(getValues, setValue, [["customer", picked?.id]]));
                                }} />
                            {openItems && (
                                <div className="doc-field-note">
                                    <span>{t('unappliedCredit')} <span className="fw-semibold text-dark">{formatDecimal(openItems.unallocated)}</span></span>
                                </div>
                            )}
                        </Col>
                        {(branches?.length ?? 0) > 1 && (
                            <Col md={6}>
                                <SelectField control={control} name="branch_id" label={t('branch')} numeric required placeholder=""
                                    options={(branches ?? []).map(b => ({value: b.id, label: b.name}))} />
                            </Col>
                        )}
                    </Row>
                </DocCard>

                <DocCard title={t('refundDetails')}>
                    <Row className="gx-4">
                        <Col sm={6}>
                            <SelectField control={control} name="bank_account_id" label={t('payFrom')} options={bankOptions} numeric required placeholder="" />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="trans_date" label={t('refundDate')} type="date" required />
                        </Col>
                        <Col sm={6}>
                            <SelectField control={control} name="payment_method" label={t('refundMethod')} placeholder=""
                                options={METHODS.map(m => ({value: m, label: t(`refundMethod_${m}`)}))} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="customer_ref" label={t('chequeOrTransferRef')} maxLength={255} placeholder={t('optional')} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={255} placeholder={t('autoGenerated')} />
                        </Col>
                        {cross && bankCurrency && currency && (
                            <BankAmountField control={control} bankCurrency={bankCurrency} partyCurrency={currency} amount={total} rateFromBank={rateFromBank} direction="out" />
                        )}
                        {!rateFromBank && <ExchangeRateField control={control} currency={currency} total={total} />}
                        <DimensionFields control={control} />
                    </Row>
                </DocCard>
            </DocPair>

            <DocCard icon={RotateCcw} title={t('creditsToRefund')} hint={t('creditsToRefundHint')} flush>
                {rows.length === 0 ? <LinesNote>{customerId ? t('noCreditsToRefund') : t('pickCustomerFirst')}</LinesNote> : (
                    <div className="table-responsive">
                        <Table className="mb-0 sales-lines">
                            <thead className="table-light">
                                <tr>
                                    <th>{t('document')}</th>
                                    <th>{t('date')}</th>
                                    <th className="text-end">{t('total')}</th>
                                    <th className="text-end">{t('unapplied')}</th>
                                    <th className="text-end" style={{width: 160}}>{t('refund')}</th>
                                    <th style={{width: 110}} />
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => (
                                    <tr key={row.id}>
                                        <td className="sales-line-amount">
                                            {row.reference_no}
                                            <div className="small text-muted fw-normal">{t(`docType_${row.trans_type}`)}</div>
                                        </td>
                                        <td className="sales-line-amount fw-normal">{formatDate(row.trans_date)}</td>
                                        <td className="text-end sales-line-amount fw-normal">{formatDecimal(row.grand_total)}</td>
                                        <td className="text-end sales-line-amount">{formatDecimal(row.open)}</td>
                                        <td>
                                            <Controller
                                                control={control}
                                                name={`pay.${index}`}
                                                rules={{validate: (v) => (Number(v) || 0) <= row.open + 0.005 || t('maxAvailable', {qty: formatDecimal(row.open)})}}
                                                render={({field, fieldState}) => (
                                                    <>
                                                        <Form.Control size="sm" type="number" step="0.01" min={0} className="text-end" value={field.value ?? ""}
                                                            onChange={(e) => field.onChange(e.target.value === "" ? null : Number(e.target.value))}
                                                            onBlur={field.onBlur} isInvalid={!!fieldState.error} />
                                                        <Form.Control.Feedback type="invalid">{fieldState.error?.message}</Form.Control.Feedback>
                                                    </>
                                                )}
                                            />
                                        </td>
                                        <td className="text-end">
                                            <ButtonGroup size="sm">
                                                <Button variant="flush-primary" onClick={() => setValue(`pay.${index}`, row.open, {shouldValidate: true})}>{t('all')}</Button>
                                                <Button variant="flush-secondary" onClick={() => setValue(`pay.${index}`, 0, {shouldValidate: true})}>{t('none')}</Button>
                                            </ButtonGroup>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <td colSpan={4} className="text-end fw-semibold">{t('amountRefunded')}</td>
                                    <td className="text-end fw-semibold pe-3">{formatDecimal(roundMoney(total))}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </Table>
                    </div>
                )}
            </DocCard>

            <EinvoiceSection control={control} transType="customer_refund_note" />

            <DocCard title={t('notes')}>
                <TextAreaField control={control} name="remarks" label={t('reasonForRefund')} rows={3} />
            </DocCard>
        </SettingsFormPage>
    );
}
