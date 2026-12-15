import {useRef} from "react";
import {ActionButton} from "@/components/Access/Guarded";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {XCircle} from "react-feather";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {SupplierTransDocument} from "@/apis/models/purchase-document";
import {BillKind, supplierCreditNoteApis, supplierPaymentApi, supplierRefundApis, SupplierRefundRequest} from "@/apis/requests/purchase-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {useSmartTranslation} from "@/hooks/use-translation";
import {DocumentBanner} from "@/views/Sales/shared/DocumentBanner";
import {useEinvoiceVoidCheck} from "@/views/Einvoice/shared/einvoice-ui";
import {DocumentSummary} from "@/views/Sales/shared/DocumentSummary";
import {SalesListPage} from "@/views/Sales/shared/SalesListPage";
import {SalesStateBadge} from "@/views/Sales/shared/SalesStateBadge";
import {purchaseDocumentPath, SELF_BILLED_REFUND_NOTES_PATH, SUPPLIER_REFUNDS_PATH} from "../purchases-menu";
import {Loading, refreshPurchaseLists, useDocumentAction, useSupplierFilter} from "../shared/page-helpers";
import {SupplierRefundForm} from "./SupplierRefundForm";

const PATHS: Record<BillKind, string> = {bill: SUPPLIER_REFUNDS_PATH, self_billed: SELF_BILLED_REFUND_NOTES_PATH};

function RefundList({kind}: {kind: BillKind}) {
    const {t} = useSmartTranslation();

    return (
        <SalesListPage<SupplierTransDocument>
            useGetAll={supplierRefundApis[kind].useGetAll}
            editPath={(row) => `${PATHS[kind]}/${row.id}`}
            states={["refunded", "voided"]}
            searchPlaceholder={t('searchPurchaseDocuments')}
            partyFilter={useSupplierFilter()}
            columns={[
                {accessor: "trans_date", title: t('date')},
                {accessor: "reference_no", title: t('referenceNo'), render: (row) => <DocRef type={row.trans_type} id={row.id} reference={row.reference_no} />},
                {accessor: "supplier_id", title: t('supplier'), render: (row) => row.supplier?.name ?? "-"},
                {accessor: "bank_account_id", title: t('receivedInto'), render: (row) => row.bank_account?.account_name ?? "-"},
                {accessor: "grand_total", title: t('amountRefunded'), tdClasses: "text-end", render: (row) => <span>{formatDecimal(row.grand_total)} <span className="text-muted small">{row.currency}</span></span>},
                {accessor: "state", title: t('status'), render: (row) => <SalesStateBadge state={row.state} />},
            ]}
        />
    );
}

/** New refund; ?credit=ID&from=payment|credit_note starts from that payment or credit note. */
function CreateRefund({kind}: {kind: BillKind}) {
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const createdId = useRef<number>();
    const creditId = search.get("credit");
    const from = search.get("from") === "payment" ? "payment" : "credit_note";
    const {data: note, error: noteError} = supplierCreditNoteApis[kind].useGetOne(creditId && from === "credit_note" ? creditId : null, {revalidateOnFocus: false});
    const {data: payment, error: paymentError} = supplierPaymentApi.useGetOne(creditId && from === "payment" ? creditId : null, {revalidateOnFocus: false});
    const credit = note ?? payment;
    const error = noteError ?? paymentError;

    if (creditId && error) {
        return <ConditionalError error={error} />;
    }
    if (creditId && !credit) {
        return <Loading />;
    }

    return (
        <SupplierRefundForm
            kind={kind}
            forCredit={credit ? {id: credit.id, supplier_id: credit.supplier_id} : null}
            backTo={PATHS[kind]}
            onSubmit={async (data: SupplierRefundRequest) => {
                createdId.current = (await supplierRefundApis[kind].add(data)).id;
                await refreshPurchaseLists();
            }}
            onSuccess={async () => navigate(`${PATHS[kind]}/${createdId.current}`)}
        />
    );
}

function ViewRefund({kind}: {kind: BillKind}) {
    const {t} = useSmartTranslation();
    const {id = ""} = useParams();
    const api = supplierRefundApis[kind];
    const {data: refund, mutate, error} = api.useGetOne(id, {revalidateOnFocus: false});
    const run = useDocumentAction(() => mutate());
    const einvoice = useEinvoiceVoidCheck(kind === "self_billed" ? "self_billed_refund_note" : null, id);

    if (error) {
        return <ConditionalError error={error} />;
    }
    if (!refund) {
        return <Loading />;
    }

    const live = refund.status === "active";

    return (
        <DocumentSummary
            document={refund}
            currencyCode={refund.currency}
            pathOf={purchaseDocumentPath}
            party="supplier"
            allocations={refund.allocations}
            facts={[
                {label: t('referenceNo'), value: refund.reference_no},
                {label: t('refundDate'), value: refund.trans_date},
                {label: t('supplier'), value: refund.supplier?.name},
                {label: t('receivedInto'), value: refund.bank_account?.account_name},
                {label: t('chequeOrTransferRef'), value: refund.supplier_invoice_no || null},
                {label: t('reasonForRefund'), value: refund.remarks},
            ]}
            banner={(
                <DocumentBanner
                    state={refund.state}
                    pathOf={purchaseDocumentPath}
                    einvoice={kind === "self_billed" ? {transType: "self_billed_refund_note", transId: refund.id, live} : undefined}
                    actions={live ? (
                        <ActionButton variant="outline-danger" size="sm" onClick={() => einvoice.guard(() => run(async () => {
                            await api.void(refund.id, null);
                            await einvoice.refresh();
                        }, einvoice.confirmText(t('voidSupplierRefundText', {ref: refund.reference_no})), t('refundVoided')))}>
                            <XCircle size={14} className="me-1" />{t('void')}
                        </ActionButton>
                    ) : undefined}
                />
            )}
        />
    );
}

export const SupplierRefunds = () => <RefundList kind="bill" />;
export const CreateSupplierRefund = () => <CreateRefund kind="bill" />;
export const ViewSupplierRefund = () => <ViewRefund kind="bill" />;
export const SelfBilledRefundNotes = () => <RefundList kind="self_billed" />;
export const CreateSelfBilledRefundNote = () => <CreateRefund kind="self_billed" />;
export const ViewSelfBilledRefundNote = () => <ViewRefund kind="self_billed" />;
