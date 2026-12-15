import {Badge} from "react-bootstrap";
import moment from "moment";
import {useSmartTranslation} from "@/hooks/use-translation";
import type {AssetDocumentType, AssetState, DepreciationMethod} from "@/apis/requests/fixed-asset-api";

/** "2026-03" → "Mar 2026". */
export const monthLabel = (month: string | null | undefined) => month ? moment(month, "YYYY-MM").format("MMM YYYY") : "-";

const STATE_TINTS: Record<AssetState, string> = {
    in_use: "badge-soft-success",
    fully_depreciated: "badge-soft-info",
    disposed: "badge-soft-secondary",
    voided: "badge-soft-danger",
};

export function AssetStateBadge({state}: {state: AssetState}) {
    const {t} = useSmartTranslation();
    return <Badge bg="light" className={STATE_TINTS[state] ?? "badge-soft-secondary"}>{t(`fa_state_${state}`)}</Badge>;
}

const DOC_TINTS: Record<AssetDocumentType, string> = {
    asset_acquisition: "badge-soft-primary",
    asset_depreciation: "badge-soft-info",
    asset_disposal: "badge-soft-warning",
    asset_transfer: "badge-soft-secondary",
};

export function AssetDocBadge({type}: {type: AssetDocumentType}) {
    const {t} = useSmartTranslation();
    return <Badge bg="light" className={DOC_TINTS[type]}>{t(`docType_${type}`)}</Badge>;
}

export function PostedBadge({status}: {status: string}) {
    const {t} = useSmartTranslation();
    return status === "voided"
        ? <Badge bg="light" className="badge-soft-danger">{t('salesState_voided')}</Badge>
        : <Badge bg="light" className="badge-soft-success">{t('journalPosted')}</Badge>;
}

/** "Straight line over 60 months", "Declining balance 20% a year", "Not depreciated". */
export function useMethodText() {
    const {t} = useSmartTranslation();
    return (method: DepreciationMethod, life?: number | null, rate?: number | null) => {
        if (method === "straight_line") {
            return t('fa_methodStraightLineOver', {months: life ?? 0});
        }
        if (method === "declining_balance") {
            return t('fa_methodDecliningAt', {rate: rate ?? 0});
        }
        return t('fa_method_none');
    };
}

export const METHODS: DepreciationMethod[] = ["straight_line", "declining_balance", "none"];
