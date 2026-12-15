import {Activity, Shield, Users} from "react-feather";
import type {ModuleSidebarConfig} from "@/layout/Module/ModuleSidebarMenu";

/* User & Access: its own module (it used to sit under Settings → User Management). */

export const ACCESS_PATH = "/access";
export const USERS_PATH = `${ACCESS_PATH}/users`;
export const ROLES_PATH = `${ACCESS_PATH}/roles`;
export const AUDIT_PATH = `${ACCESS_PATH}/audit-trail`;

/** Sidebar of the User & Access module. */
export const accessModule: ModuleSidebarConfig = {
    createMenu: [
        {name: "Role", path: `${ROLES_PATH}/create`},
    ],
    menus: [
        {name: "Users", path: USERS_PATH, icon: Users},
        {name: "Roles & Access", path: ROLES_PATH, icon: Shield},
        {name: "Audit Trail", path: AUDIT_PATH, icon: Activity},
    ],
};
