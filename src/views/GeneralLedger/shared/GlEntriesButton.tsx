import {MouseEvent, useState} from "react";
import {Button, Modal, Table} from "react-bootstrap";
import {BookOpen} from "react-feather";
import classNames from "classnames";
import {Link} from "@/components/Access/Guarded";
import {ledgerApi} from "@/apis/requests/ledger-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useAccess} from "@/providers/access";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDate} from "@/utils/display-format";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {accountLedgerPath} from "../gl-menu";

const money = (v: number) => (v ? formatDecimal(v) : "");

/** Popup listing every GL posting of one document, debit / credit in home currency. */
export function GlEntriesModal({type, id, onClose}: {type: string, id: number, onClose: () => void}) {
    const {t} = useSmartTranslation();
    const {data, error} = ledgerApi.useDocumentEntries(type, id);
    const live = data?.entries.filter(e => !e.voided) ?? [];
    const voided = data?.entries.filter(e => e.voided) ?? [];
    const currency = data?.home_currency ? ` (${data.home_currency})` : "";

    const rows = (entries: typeof live) => entries.map(e => (
        <tr key={e.id} className={classNames(e.voided && "gl-row-voided")}>
            <td className="text-nowrap">
                <Link to={accountLedgerPath(e.account_id)} onClick={onClose} className="fw-semibold">{e.account_code}</Link>
                <div className="small text-muted">{e.account_name}</div>
            </td>
            <td>
                {e.fx && <span className="badge badge-soft-info me-1">{t('fxRealisedBadge')}</span>}
                {e.memo ?? ""}
                {e.party_name && <div className="small text-muted">{e.party_name}</div>}
            </td>
            <td className="text-end text-nowrap">{money(e.debit)}</td>
            <td className="text-end text-nowrap">{money(e.credit)}</td>
        </tr>
    ));

    return (
        <Modal show onHide={onClose} size="lg" centered scrollable>
            <Modal.Header closeButton>
                <Modal.Title as="h5">
                    <BookOpen size={18} className="me-2" />
                    {t('glEntriesTitle')}{data && <span className="text-muted fw-normal"> — {data.trans_type_label} {data.reference_no ?? `#${id}`}</span>}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-5" /> : !data.entries.length ? (
                    <p className="text-muted text-center my-4">{t('glEntriesNone')}</p>
                ) : (
                    <>
                        {live[0] && <div className="small text-muted mb-2">{t('date')}: {formatDate(live[0].trans_date)}</div>}
                        <Table size="sm" className="mb-0 align-middle">
                            <thead>
                                <tr>
                                    <th>{t('account')}</th>
                                    <th>{t('memo')}</th>
                                    <th className="text-end">{t('debit')}{currency}</th>
                                    <th className="text-end">{t('credit')}{currency}</th>
                                </tr>
                            </thead>
                            <tbody>{rows(live)}</tbody>
                            {live.length > 0 && (
                                <tfoot>
                                    <tr className="fw-semibold">
                                        <td colSpan={2} className="text-end">{t('total')}</td>
                                        <td className="text-end">{formatDecimal(data.total_debit)}</td>
                                        <td className="text-end">{formatDecimal(data.total_credit)}</td>
                                    </tr>
                                </tfoot>
                            )}
                        </Table>
                        {voided.length > 0 && (
                            <>
                                <h6 className="mt-4 mb-2 text-danger">{t('glEntriesVoided')}</h6>
                                <Table size="sm" className="mb-0 align-middle text-muted"><tbody>{rows(voided)}</tbody></Table>
                            </>
                        )}
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="light" onClick={onClose}>{t('close')}</Button>
            </Modal.Footer>
        </Modal>
    );
}

/**
 * Small icon button that opens a document's GL entries. Hidden for roles without General Ledger view.
 * Safe inside clickable list rows: it stops the row's own click.
 */
export function GlEntriesButton({type, id, variant = "icon"}: {type: string | null | undefined, id: number | null | undefined, variant?: "icon" | "button"}) {
    const {t} = useSmartTranslation();
    const {canModule} = useAccess();
    const [open, setOpen] = useState(false);
    if (!type || !id || !canModule("gl")) {
        return null;
    }
    const click = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setOpen(true);
    };

    return (
        <>
            {variant === "icon" ? (
                <Button variant="flush-dark" size="sm" className="btn-icon btn-rounded" title={t('glEntriesView')} aria-label={t('glEntriesView')} onClick={click}>
                    <BookOpen size={16} />
                </Button>
            ) : (
                <Button variant="outline-secondary" onClick={click}><BookOpen size={15} className="me-2" />{t('glEntriesView')}</Button>
            )}
            {open && (
                // keep clicks inside the popup from reaching the row underneath (React bubbles through portals)
                <span onClick={(e) => e.stopPropagation()}>
                    <GlEntriesModal type={type} id={id} onClose={() => setOpen(false)} />
                </span>
            )}
        </>
    );
}
