import {BarChart2, Calendar, Layers, LogOut, Repeat, Settings} from "react-feather";
import type {ModuleSidebarConfig} from "@/layout/Module/ModuleSidebarMenu";

export const ASSETS_PATH = "/assets";
export const ASSET_REGISTER_PATH = `${ASSETS_PATH}/register`;
export const ASSET_NEW_PATH = `${ASSET_REGISTER_PATH}/create`;
export const DEPRECIATION_PATH = `${ASSETS_PATH}/depreciation`;
export const DISPOSALS_PATH = `${ASSETS_PATH}/disposals`;
export const TRANSFERS_PATH = `${ASSETS_PATH}/transfers`;
export const ASSET_DOCUMENTS_PATH = `${ASSETS_PATH}/documents`;
export const ASSET_CLASSES_PATH = `${ASSETS_PATH}/classes`;

export const assetPath = (id: number) => `${ASSET_REGISTER_PATH}/${id}`;
export const assetDocumentPathOf = (id: number) => `${ASSET_DOCUMENTS_PATH}/${id}`;

const ASSET_DOCUMENT_TYPES = ["asset_acquisition", "asset_depreciation", "asset_disposal", "asset_transfer"];

/** Page of a fixed-asset document, or null for other types. */
export function assetDocumentPath(type: string, id: number): string | null {
    return ASSET_DOCUMENT_TYPES.includes(type) ? assetDocumentPathOf(id) : null;
}

/** Sidebar of the Fixed Assets module. */
export const fixedAssetsModule: ModuleSidebarConfig = {
    createMenu: [
        {name: "New Asset", path: ASSET_NEW_PATH},
        {name: "Run Depreciation", path: DEPRECIATION_PATH},
        {name: "Dispose of Asset", path: `${DISPOSALS_PATH}/create`},
        {name: "Transfer Assets", path: `${TRANSFERS_PATH}/create`},
    ],
    menus: [
        {name: "Asset Register", path: ASSET_REGISTER_PATH, icon: Layers},
        {name: "Depreciation", path: DEPRECIATION_PATH, icon: Calendar},
        {name: "Disposals", path: DISPOSALS_PATH, icon: LogOut},
        {name: "Transfers", path: TRANSFERS_PATH, icon: Repeat},
    ],
    sections: [
        {
            title: "Reports",
            menus: [
                {name: "Fixed Asset Reports", path: `${ASSETS_PATH}/reports`, icon: BarChart2},
            ],
        },
        {
            title: "Setup",
            menus: [
                {name: "Asset Classes", path: ASSET_CLASSES_PATH, icon: Settings},
            ],
        },
    ],
};
