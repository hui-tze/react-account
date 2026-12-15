import {useEffect, useMemo} from "react";
import {ExchangeRateField} from "@/views/Sales/shared/ExchangeRateField";
import {BankAmountField, bankLabel, useBankCrossing} from "@/views/Sales/shared/BankAmountField";
import {Button, ButtonGroup, Col, Form, Row, Table} from "react-bootstrap";
import {Controller, useWatch} from "react-hook-form";
import {RotateCcw} from "react-feather";
import {useRequestForm} from "@/hooks/use-request-handler";
import {SupplierOpenItem} from "@/apis/models/purchase-document";
import {BillKind, SupplierRefundRequest, useGetSupplierOpenItems} from "@/apis/requests/purchase-api";
import {useGetSupplierOptions} from "@/apis/requests/supplier-api";
import {useGetBankAccountOptions} from "@/apis/requests/bank-account-api";
import {useGetCurrencyOptions} from "@/apis/requests/currency-api";
import {SelectField, TextAreaField, TextField} from "@/components/FormField/FormFields";
import SettingsFormPage from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors, today} from "@/views/Inventory/shared/document";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {formatDate} from "@/utils/display-format";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {useSmartTranslation} from "@/hooks/use-translation";
import {roundMoney} from "@/views/Sales/shared/tax";
import {appliedTotal} from "@/views/Sales/shared/AllocationTable";
import {DocCard, DocPair, DocTotal} from "@/views/Sales/shared/DocCard";
import {EntryChecks, LinesNote, useErrorCheck} from "@/views/Sales/shared/EntryLayout";
import {SelfBilledEinvoiceSection} from "@/views/Sales/shared/billing";
import {SupplierPicker} from "../shared/SupplierSection";
import {applyDimensionDefaults, DimensionFields} from "@/views/Dimensions/shared/DimensionFields";
import type {DimensionTag} from "@/apis/models/dimension";

type RefundValues = {
    reference_no: string,
    supplier_id: number | null,
    bank_account_id: number | null,
    trans_date: string,
    exchange_rate: number | null,
    bank_amount: number | null,
    payment_ref: string,
    remarks: string,
    dimensions: DimensionTag[],
    // amount refunded per unapplied credit, in the order of the rows shown
    pay: (number | null)[],
};

type SupplierRefundFormProps = {
    kind: BillKind,
    // ?credit=ID — the payment / credit note being refunded (its supplier is picked, its balance filled in)
    forCredit?: {id: number, supplier_id: number} | null,
    backTo: string,
    onSubmit: (data: SupplierRefundRequest) => Promise<void>,
    onSuccess?: () => Promise<void>,
};

/** Which credits a refund of this kind can pay back: payments, plus the matching kind of credit note. */
const CREDIT_TYPES: Record<BillKind, string[]> = {
    bill: ["supplier_payment", "supplier_credit_note"],
    self_billed: ["supplier_payment", "self_billed_credit_note"],
};

/**
 * Money a supplier paid back out of the company's unapplied credit with them: a credit note, or a
 * payment that was more than was owed. Self-billed refund notes go to MyInvois as type 14.
 */
export function SupplierRefundForm({kind, forCredit, backTo, onSubmit, onSuccess}: SupplierRefundFormProps) {
    const {t} = useSmartTranslation();
    const selfBilled = kind === "self_billed";

    const {control, setValue, getValues, setError, submitting, handleSubmitRequest} = useRequestForm<RefundValues>({
        formOptions: {
            defaultValues: {
                reference_no: "", supplier_id: forCredit?.supplier_id ?? null, bank_account_id: null, trans_date: today(), exchange_rate: null, bank_amount: null,
                payment_ref: "", remarks: "", dimensions: [], pay: [],
            },
        },
    });

    const [supplierId, pay, bankAccountId] = useWatch({control, name: ["supplier_id", "pay", "bank_account_id"]});
    const {data: suppliers} = useGetSupplierOptions();
    const {data: banks} = useGetBankAccountOptions();
    const {data: currencies} = useGetCurrencyOptions();
    const {data: openItems} = useGetSupplierOpenItems(supplierId, {revalidateOnFocus: false});

    const supplier = suppliers?.find(s => s.id === supplierId);
    const currency = currencies?.find(c => c.id === supplier?.currency_id);
    // a bank account in another currency: the amount in its currency is entered too
    const bankCurrency = currencies?.find(c => c.id === banks?.find(b => b.id === bankAccountId)?.currency_id);
    const {cross, rateFromBank} = useBankCrossing(control, bankCurrency, currency);
    const rows: SupplierOpenItem[] = useMemo(() => (openItems?.credits ?? []).filter(c => CREDIT_TYPES[kind].includes(c.trans_type)), [openItems, kind]);

    // a new supplier's credits start with nothing refunded (or all of the one we came from)
    useEffect(() => {
        setValue("pay", rows.map(row => (forCredit && row.id === forCredit.id ? row.open : 0)));
    }, [rows, forCredit, setValue]);

    const total = appliedTotal(pay);
    const bankOptions = (banks ?? [])
        .filter(b => b.status === "active")
        .map(b => ({value: b.id, label: bankLabel(b, currencies, supplier?.currency_id)}));
    const errorCheck = useErrorCheck(control);

    const submit = async (values: RefundValues) => {
        if (!(total > 0)) {
            setError("pay", {type: "manual", message: t('supplierRefundPickCredit')});
            throw new Error(t('supplierRefundPickCredit'));
        }
        try {
            await onSubmit({
                reference_no: values.reference_no.trim(),
                supplier_id: values.supplier_id,
                bank_account_id: values.bank_account_id,
                trans_date: values.trans_date,
                payment_ref: blankToNull(values.payment_ref),
                exchange_rate: values.exchange_rate,
                bank_amount: cross ? values.bank_amount : null,
                remarks: blankToNull(values.remarks),
                dimensions: values.dimensions,
                credits: rows.map((row, i) => ({source_id: row.id, amount: Number(values.pay[i]) || 0})).filter(c => c.amount > 0),
            });
        } catch (e) {
            applyServerErrors(e, setError, ["reference_no", "supplier_id", "bank_account_id", "trans_date", "exchange_rate", "bank_amount", "credits", "dimensions", "accounts"]);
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
                    !supplierId && {text: t('pickSupplierFirst'), tone: "info" as const},
                    !!supplierId && rows.length > 0 && !(total > 0) && {text: t('supplierRefundPickCredit'), tone: "info" as const},
                ]}
                ready={[t('refundAmount', {amount: formatDecimal(total)})]}
            />

            <DocPair>
                <DocCard title={t('refundFrom')}>
                    <Row className="gx-4">
                        <Col xs={12}>
                            <SupplierPicker control={control} name="supplier_id" suppliers={suppliers ?? []} label={t('supplier')} disabled={!!forCredit}
                                onPicked={(picked) => { void applyDimensionDefaults(getValues, setValue, [["supplier", picked?.id]]); }} />
                            {openItems && (
                                <div className="doc-field-note">
                                    <span>{t('unappliedCredit')} <span className="fw-semibold text-dark">{formatDecimal(openItems.unallocated)}</span></span>
                                </div>
                            )}
                        </Col>
                    </Row>
                </DocCard>

                <DocCard title={t('refundDetails')}>
                    <Row className="gx-4">
                        <Col sm={6}>
                            <SelectField control={control} name="bank_account_id" label={t('receivedInto')} options={bankOptions} numeric required placeholder="" />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="trans_date" label={t('refundDate')} type="date" required />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="payment_ref" label={t('chequeOrTransferRef')} maxLength={255} placeholder={t('optional')} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={255} placeholder={t('autoGenerated')} />
                        </Col>
                        {cross && bankCurrency && currency && (
                            <BankAmountField control={control} bankCurrency={bankCurrency} partyCurrency={currency} amount={total} rateFromBank={rateFromBank} direction="in" />
                        )}
                        {!rateFromBank && <ExchangeRateField control={control} currency={currency} total={total} />}
                        <DimensionFields control={control} />
                    </Row>
                </DocCard>
            </DocPair>

            <DocCard icon={RotateCcw} title={t('creditsRefunded')} hint={selfBilled ? t('selfBilledCreditsRefundedHint') : t('supplierCreditsRefundedHint')} flush>
                {rows.length === 0 ? <LinesNote>{supplierId ? t('noSupplierCreditsToRefund') : t('pickSupplierFirst')}</LinesNote> : (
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
                                            <div className="small text-muted fw-normal">
                                                {t(`docType_${row.trans_type}`)}{row.supplier_invoice_no && row.supplier_invoice_no !== row.reference_no ? ` · ${row.supplier_invoice_no}` : ""}
                                            </div>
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

            {selfBilled && <SelfBilledEinvoiceSection transType="self_billed_refund_note" supplierId={supplierId} />}

            <DocCard title={t('notes')}>
                <TextAreaField control={control} name="remarks" label={t('reasonForRefund')} rows={3} />
            </DocCard>
        </SettingsFormPage>
    );
}
