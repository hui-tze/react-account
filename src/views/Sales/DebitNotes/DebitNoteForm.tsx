import {Col, Row} from "react-bootstrap";
import {useWatch} from "react-hook-form";
import {useRequestForm} from "@/hooks/use-request-handler";
import {CustomerTransDocument, DocumentDeliveryAddress} from "@/apis/models/sales-document";
import {DebitNoteRequest} from "@/apis/requests/sales-billing-api";
import {SalesLineRequest} from "@/apis/requests/sales-order-api";
import {TextAreaField, TextField} from "@/components/FormField/FormFields";
import SettingsFormPage from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors, today} from "@/views/Inventory/shared/document";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {useSmartTranslation} from "@/hooks/use-translation";
import {PartySection, useCustomerChecks} from "../shared/PartySection";
import {EntryChecks, lineChecks, totalDetails, useErrorCheck} from "../shared/EntryLayout";
import {SalesLinesTable} from "../shared/SalesLinesTable";
import {TotalsPanel} from "../shared/TotalsPanel";
import {ExchangeRateField} from "../shared/ExchangeRateField";
import {EinvoiceSection} from "../shared/billing";
import {DocCard, DocPair, DocTotal} from "../shared/DocCard";
import {useDocumentPricing} from "../shared/useDocumentPricing";
import {EMPTY_DELIVERY_ADDRESS, EMPTY_LINE} from "../shared/sales-form";
import {DimensionFields} from "@/views/Dimensions/shared/DimensionFields";
import type {DimensionTag} from "@/apis/models/dimension";

type DebitNoteValues = {
    reference_no: string,
    trans_date: string,
    due_date: string | null,
    // filled by the customer section (only some are sent)
    customer_id: number | null,
    branch_id: number | null,
    sales_type_id: number | null,
    payment_term_id: number | null,
    sales_person_id: number | null,
    inventory_location_id: number | null,
    shipping_company_id: number | null,
    exchange_rate: number | null,
    deliver_to: string | null,
    delivery_address: DocumentDeliveryAddress,
    customer_ref: string | null,
    remarks: string | null,
    einvoice_submission_mode: "S" | "I" | "H" | null,
    dimensions: DimensionTag[],
    lines: SalesLineRequest[],
};

type DebitNoteFormProps = {
    // ?from_invoice=ID: the charge adds to this invoice (its customer, prices and rate)
    invoice?: CustomerTransDocument,
    backTo: string,
    onSubmit: (data: DebitNoteRequest) => Promise<void>,
    onSuccess?: () => Promise<void>,
};

/**
 * An extra charge after the invoice — a price increase, freight or something left off. It is
 * owed like an invoice (payments are applied to it) and goes to MyInvois as a debit note (03).
 * No stock moves: goods sent belong on an invoice.
 */
export function DebitNoteForm({invoice, backTo, onSubmit, onSuccess}: DebitNoteFormProps) {
    const {t} = useSmartTranslation();

    const {control, setValue, getValues, setError, submitting, handleSubmitRequest} = useRequestForm<DebitNoteValues>({
        formOptions: {
            defaultValues: {
                reference_no: "", trans_date: today(), due_date: null,
                customer_id: invoice?.customer_id ?? null, branch_id: invoice?.branch_id ?? null,
                sales_type_id: invoice?.sales_type_id ?? null, payment_term_id: invoice?.payment_term_id ?? null,
                sales_person_id: invoice?.sales_person_id ?? null,
                inventory_location_id: null, shipping_company_id: null,
                exchange_rate: invoice && Number(invoice.exchange_rate) !== 1 ? Number(invoice.exchange_rate) : null,
                deliver_to: null, delivery_address: {...EMPTY_DELIVERY_ADDRESS},
                customer_ref: invoice?.customer_ref ?? "", remarks: "", einvoice_submission_mode: "S",
                dimensions: invoice?.dimensions ?? [],
                lines: [{...EMPTY_LINE}],
            },
        },
    });

    const [date, lines] = useWatch({control, name: ["trans_date", "lines"]});
    const pricing = useDocumentPricing(control, date, lines, invoice ? !!invoice.tax_included : undefined);
    const total = pricing.totals.grand_total;
    const party = useCustomerChecks(control, {creditCheck: "invoice", total});
    const lineCheck = lineChecks(lines, t);
    const errorCheck = useErrorCheck(control);

    const submit = async (values: DebitNoteValues) => {
        try {
            await onSubmit({
                reference_no: values.reference_no.trim(),
                source_trans_id: invoice?.id ?? null,
                trans_date: values.trans_date,
                due_date: values.due_date || null,
                payment_term_id: values.payment_term_id,
                customer_ref: blankToNull(values.customer_ref),
                remarks: blankToNull(values.remarks),
                einvoice_submission_mode: values.einvoice_submission_mode,
                // against an invoice the backend takes these from it
                customer_id: invoice ? null : values.customer_id,
                branch_id: invoice ? null : values.branch_id,
                sales_type_id: invoice ? null : values.sales_type_id,
                exchange_rate: invoice ? null : values.exchange_rate,
                dimensions: values.dimensions,
                lines: values.lines.map(l => ({item_id: l.item_id, description: (l.description ?? "").trim(), quantity: l.quantity, unit_price: l.unit_price, discount_percent: l.discount_percent ?? 0})),
            });
        } catch (e) {
            applyServerErrors(e, setError, ["reference_no", "customer_id", "branch_id", "sales_type_id", "trans_date", "due_date", "payment_term_id", "dimensions", "lines", "accounts", "source_trans_id"]);
            throw e;
        }
    };

    return (
        <SettingsFormPage onSubmit={handleSubmitRequest({request: submit, onSuccess})} submitting={submitting} isEditing={false}
            backTo={backTo} submitLabel={t('saveDebitNote')} stickyActions documentLayout
            actionsSummary={<DocTotal label={t('debitTotal')} amount={total} currencyCode={pricing.currency?.code} details={totalDetails(pricing.totals, lineCheck.filled, t)} />}>
            <EntryChecks issues={[errorCheck, ...party.issues, ...lineCheck.issues]} ready={[...party.ready, t('lineCount', {count: lineCheck.filled})]} />

            <DocPair>
                <DocCard title={t('whoYouAreCharging')} hint={invoice ? t('debitAgainstInvoiceHint', {ref: invoice.reference_no}) : undefined}>
                    <PartySection control={control} setValue={setValue} getValues={getValues} creditCheck="invoice" showSalesPerson={false}
                        readOnly={!!invoice} lockCustomer={!!invoice}
                        saved={invoice ? {sales_type_id: invoice.sales_type_id, payment_term_id: invoice.payment_term_id} : undefined} />
                </DocCard>

                <DocCard title={t('debitNoteDetails')} hint={t('debitNoteHint')}>
                    <Row className="gx-4">
                        <Col sm={6}>
                            <TextField control={control} name="trans_date" label={t('debitNoteDate')} type="date" required />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="due_date" label={t('dueDate')} type="date" hint={t('dueDateFromTermsHint')} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="customer_ref" label={t('customerRef')} maxLength={255} placeholder={t('optional')} />
                        </Col>
                        <Col sm={6}>
                            <TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={255} placeholder={t('autoGenerated')} />
                        </Col>
                        {!invoice && <ExchangeRateField control={control} pricing={pricing} />}
                        <DimensionFields control={control} />
                    </Row>
                </DocCard>
            </DocPair>

            <DocCard title={t('chargesToAdd')} hint={pricing.taxIncluded ? t('pricesIncludeTax') : undefined} flush>
                <SalesLinesTable control={control} setValue={setValue} items={pricing.items} byId={pricing.byId} priceList={pricing.priceList}
                    defaultDiscount={0} taxIncluded={pricing.taxIncluded} lineTotals={pricing.totals.lines}
                    totals={<TotalsPanel totals={pricing.totals} taxIncluded={pricing.taxIncluded} currencyCode={pricing.currency?.code} totalLabel={t('debitTotal')} />} />
            </DocCard>

            <EinvoiceSection control={control} transType="customer_debit_note" />

            <DocCard title={t('reasonForDebit')}>
                <TextAreaField control={control} name="remarks" label={t('printedOnDebitNote')} rows={3} placeholder={t('reasonForDebitPlaceholder')} />
            </DocCard>
        </SettingsFormPage>
    );
}
