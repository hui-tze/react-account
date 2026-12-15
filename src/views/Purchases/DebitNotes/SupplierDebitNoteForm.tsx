import {useMemo} from "react";
import {Col, Row} from "react-bootstrap";
import {useWatch} from "react-hook-form";
import {useRequestForm} from "@/hooks/use-request-handler";
import {SupplierTransDocument} from "@/apis/models/purchase-document";
import {BillKind, PurchaseLineRequest, SupplierDebitNoteRequest} from "@/apis/requests/purchase-api";
import {TextAreaField, TextField} from "@/components/FormField/FormFields";
import SettingsFormPage from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors, today} from "@/views/Inventory/shared/document";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {useSmartTranslation} from "@/hooks/use-translation";
import {SalesLinesTable} from "@/views/Sales/shared/SalesLinesTable";
import {TotalsPanel} from "@/views/Sales/shared/TotalsPanel";
import {DocCard, DocPair, DocTotal, FactsGrid} from "@/views/Sales/shared/DocCard";
import {SelfBilledEinvoiceSection} from "@/views/Sales/shared/billing";
import {ExchangeRateField} from "@/views/Sales/shared/ExchangeRateField";
import {EntryChecks, lineChecks, totalDetails, useErrorCheck} from "@/views/Sales/shared/EntryLayout";
import {SupplierSection, useSupplierChecks} from "../shared/SupplierSection";
import {usePurchasePricing} from "../shared/usePurchasePricing";
import {EMPTY_PURCHASE_LINE, linesToPayload} from "../shared/purchase-form";
import {DimensionFields} from "@/views/Dimensions/shared/DimensionFields";
import type {DimensionTag} from "@/apis/models/dimension";

type SupplierDebitNoteFormProps = {
    kind: BillKind,
    // the bill it adds to (?from_bill=ID); none = a debit note on its own
    bill?: SupplierTransDocument,
    backTo: string,
    onSubmit: (data: SupplierDebitNoteRequest) => Promise<void>,
    onSuccess?: () => Promise<void>,
};

type DebitValues = {
    reference_no: string,
    supplier_id: number | null,
    tax_included: boolean | null,
    supplier_invoice_no: string,
    trans_date: string,
    due_date: string,
    exchange_rate: number | null,
    remarks: string,
    dimensions: DimensionTag[],
    lines: PurchaseLineRequest[],
};

/**
 * A supplier (or self-billed) debit note: extra charges after a bill — price increases, freight,
 * charges left off. Owed like a bill; moves no stock. Self-billed ones go to MyInvois as type 13.
 */
export function SupplierDebitNoteForm({kind, bill, backTo, onSubmit, onSuccess}: SupplierDebitNoteFormProps) {
    const {t} = useSmartTranslation();
    const selfBilled = kind === "self_billed";

    const {control, setValue, getValues, setError, submitting, handleSubmitRequest} = useRequestForm<DebitValues>({
        formOptions: {
            defaultValues: {
                reference_no: "",
                supplier_id: bill?.supplier_id ?? null,
                tax_included: bill ? bill.tax_included : null,
                supplier_invoice_no: "",
                trans_date: today(),
                due_date: "",
                exchange_rate: null,
                remarks: "",
                // adding to a bill: start from its values
                dimensions: bill?.dimensions ?? [],
                lines: [{...EMPTY_PURCHASE_LINE}],
            },
        },
    });

    const [transDate, lines, supplierId] = useWatch({control, name: ["trans_date", "lines", "supplier_id"]});
    const pricedLines = useMemo(() => (lines ?? []).map(line => ({item_id: line?.item_id, quantity: line?.quantity, unit_price: line?.unit_price})), [lines]);
    const pricing = usePurchasePricing(control, transDate, pricedLines);

    const submit = async (values: DebitValues) => {
        try {
            await onSubmit({
                reference_no: values.reference_no.trim(),
                supplier_id: values.supplier_id,
                source_bill_id: bill?.id ?? null,
                supplier_invoice_no: selfBilled ? null : values.supplier_invoice_no.trim(),
                trans_date: values.trans_date,
                due_date: values.due_date || null,
                // blank: the bill's rate
                exchange_rate: values.exchange_rate,
                tax_included: values.tax_included ?? pricing.taxIncluded,
                remarks: blankToNull(values.remarks),
                dimensions: values.dimensions,
                lines: linesToPayload(values.lines).map(({item_id, description, quantity, unit_price}) => ({item_id, description, quantity, unit_price})),
            });
        } catch (e) {
            applyServerErrors(e, setError, ["reference_no", "supplier_id", "source_bill_id", "supplier_invoice_no", "trans_date", "due_date", "exchange_rate", "dimensions", "lines", "accounts"]);
            throw e;
        }
    };

    const supplierCheck = useSupplierChecks(control);
    const lineCheck = lineChecks(lines, t);
    const errorCheck = useErrorCheck(control);
    const total = pricing.totals.grand_total;

    return (
        <SettingsFormPage onSubmit={handleSubmitRequest({request: submit, onSuccess})} submitting={submitting} isEditing={false}
            backTo={backTo} submitLabel={t('saveDebitNote')} stickyActions documentLayout
            actionsSummary={<DocTotal label={t('debitTotal')} amount={total} currencyCode={pricing.currency?.code} details={totalDetails(pricing.totals, lineCheck.filled, t)} />}>
            <EntryChecks
                issues={[errorCheck, ...(bill ? [] : supplierCheck.issues), ...lineCheck.issues]}
                ready={[bill ? t('debitingBill', {ref: bill.reference_no}) : supplierCheck.ready[0], t('lineCount', {count: lineCheck.filled})]}
            />

            <DocPair>
                {bill ? (
                    <DocCard title={selfBilled ? t('docType_self_billed_invoice') : t('docType_supplier_bill')} hint={t('debitAgainstBillHint')}>
                        <FactsGrid facts={[
                            {label: t('referenceNo'), value: bill.reference_no},
                            {label: t('supplierInvoiceNo'), value: selfBilled ? undefined : bill.supplier_invoice_no},
                            {label: t('supplier'), value: bill.supplier?.name},
                            {label: t('billDate'), value: bill.trans_date},
                            {label: t('total'), value: `${formatDecimal(bill.grand_total)} ${bill.currency}`},
                            {label: t('owed'), value: formatDecimal(bill.balance ?? 0)},
                        ]} />
                    </DocCard>
                ) : (
                    <DocCard title={t('supplier')} hint={t('supplierDebitNoteHint')}>
                        <SupplierSection control={control} setValue={setValue} getValues={getValues} />
                    </DocCard>
                )}

                <DocCard title={t('debitNoteDetails')}>
                    <Row className="gx-4">
                        {!selfBilled && (
                            <Col sm={6}>
                                <TextField control={control} name="supplier_invoice_no" label={t('supplierDebitNoteNo')} required maxLength={255} />
                            </Col>
                        )}
                        <Col sm={6}>
                            <TextField control={control} name="trans_date" label={t('debitNoteDate')} type="date" required />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="due_date" label={t('dueDate')} type="date" hint={t('dueDateFromSupplierTermsHint')} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="reference_no" label={selfBilled ? t('referenceNo') : t('ourReference')} maxLength={255} placeholder={t('autoGenerated')} />
                        </Col>
                        <ExchangeRateField control={control} pricing={pricing} savedRate={bill?.exchange_rate} locked={!!bill} lockedReason="source" />
                        <DimensionFields control={control} />
                    </Row>
                </DocCard>
            </DocPair>

            <DocCard title={t('chargesToAdd')} hint={pricing.taxIncluded ? t('pricesIncludeTax') : undefined} flush>
                <SalesLinesTable control={control} setValue={setValue} items={pricing.items} byId={pricing.byId}
                    defaultDiscount={0} showDiscount={false} noOptionsKey="noPurchasableItems" taxIncluded={pricing.taxIncluded}
                    lineTotals={pricing.totals.lines}
                    totals={<TotalsPanel totals={pricing.totals} taxIncluded={pricing.taxIncluded} currencyCode={pricing.currency?.code} totalLabel={t('debitTotal')} />} />
            </DocCard>

            {selfBilled && <SelfBilledEinvoiceSection transType="self_billed_debit_note" supplierId={supplierId} />}

            <DocCard title={t('reasonForDebit')}>
                <TextAreaField control={control} name="remarks" label={t('reasonForDebit')} rows={3} placeholder={t('reasonForDebitPlaceholder')} />
            </DocCard>
        </SettingsFormPage>
    );
}
