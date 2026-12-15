import {useRef} from "react";
import {ActionButton} from "@/components/Access/Guarded";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {XCircle} from "react-feather";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {CustomerTransDocument} from "@/apis/models/sales-document";
import {creditNoteApi, paymentApi, refundNoteApi, RefundNoteRequest} from "@/apis/requests/sales-billing-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {useSmartTranslation} from "@/hooks/use-translation";
import {REFUNDS_PATH} from "../sales-menu";
import {DocumentBanner} from "../shared/DocumentBanner";
import {useEinvoiceVoidCheck} from "@/views/Einvoice/shared/einvoice-ui";
import {DocumentSummary} from "../shared/DocumentSummary";
import {SalesListPage} from "../shared/SalesListPage";
import {SalesStateBadge} from "../shared/SalesStateBadge";
import {RefundForm} from "./RefundForm";

const Loading = () => <div className="loader-pendulums mt-10" />;

export function Refunds() {
    const {t} = useSmartTranslation();

    return (
        <SalesListPage<CustomerTransDocument>
            useGetAll={refundNoteApi.useGetAll}
            editPath={(row) => `${REFUNDS_PATH}/${row.id}`}
            states={["refunded", "voided"]}
            searchPlaceholder={t('searchSalesDocuments')}
            columns={[
                {accessor: "trans_date", title: t('date')},
                {accessor: "reference_no", title: t('referenceNo'), render: (row) => <DocRef type={row.trans_type} id={row.id} reference={row.reference_no} />},
                {accessor: "customer_id", title: t('customer'), render: (row) => row.customer?.name ?? "-"},
                {accessor: "bank_account_id", title: t('payFrom'), render: (row) => row.bank_account?.account_name ?? "-"},
                {accessor: "grand_total", title: t('amountRefunded'), tdClasses: "text-end", render: (row) => <span>{formatDecimal(row.grand_total)} <span className="text-muted small">{row.currency?.code}</span></span>},
                {accessor: "state", title: t('status'), render: (row) => <SalesStateBadge state={row.state} />},
            ]}
        />
    );
}

/** /sales/refunds/create — ?credit=ID starts from that payment or credit note. */
export function CreateRefund() {
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const createdId = useRef<number>();
    const creditId = search.get("credit");
    const kind = search.get("kind") === "payment" ? "payment" : "credit_note";
    const {data: note, error: noteError} = creditNoteApi.useGetOne(creditId && kind === "credit_note" ? creditId : null, {revalidateOnFocus: false});
    const {data: payment, error: paymentError} = paymentApi.useGetOne(creditId && kind === "payment" ? creditId : null, {revalidateOnFocus: false});
    const credit = note ?? payment;
    const error = noteError ?? paymentError;

    if (creditId && error) {
        return <ConditionalError error={error} />;
    }
    if (creditId && !credit) {
        return <Loading />;
    }

    return (
        <RefundForm
            forCredit={credit ? {id: credit.id, customer_id: credit.customer_id, branch_id: credit.branch_id} : null}
            backTo={REFUNDS_PATH}
            onSubmit={async (data: RefundNoteRequest) => {
                createdId.current = (await refundNoteApi.add(data)).id;
            }}
            onSuccess={async () => navigate(`${REFUNDS_PATH}/${createdId.current}`)}
        />
    );
}

export function ViewRefund() {
    const {t} = useSmartTranslation();
    const {id = ""} = useParams();
    const {confirmAndExecute} = useConfirmAction();
    const notify = useNotification();
    const {data: note, mutate, error} = refundNoteApi.useGetOne(id, {revalidateOnFocus: false});
    const einvoice = useEinvoiceVoidCheck("customer_refund_note", id);

    if (error) {
        return <ConditionalError error={error} />;
    }
    if (!note) {
        return <Loading />;
    }

    return (
        <DocumentSummary
            document={note}
            currencyCode={note.currency?.code}
            allocations={note.allocations}
            facts={[
                {label: t('referenceNo'), value: note.reference_no},
                {label: t('refundDate'), value: note.trans_date},
                {label: t('customer'), value: note.customer?.name},
                {label: t('payFrom'), value: note.bank_account?.account_name},
                {label: t('refundMethod'), value: note.payment_method ? t(`refundMethod_${note.payment_method}`) : null},
                {label: t('chequeOrTransferRef'), value: note.customer_ref},
                {label: t('reasonForRefund'), value: note.remarks},
            ]}
            banner={(
                <DocumentBanner
                    state={note.state}
                    einvoice={{transType: "customer_refund_note", transId: note.id, live: note.status === "active"}}
                    actions={note.status === "active" ? (
                        <ActionButton variant="outline-danger" size="sm" onClick={() => einvoice.guard(() => confirmAndExecute(async () => {
                            try {
                                await refundNoteApi.void(note.id, null);
                                notify.success(t('refundVoided'));
                                await mutate();
                                await einvoice.refresh();
                            } catch (err) {
                                notify.error(err);
                            }
                        }, {text: einvoice.confirmText(t('voidRefundText', {ref: note.reference_no}))}))}>
                            <XCircle size={14} className="me-1" />{t('void')}
                        </ActionButton>
                    ) : undefined}
                />
            )}
        />
    );
}
